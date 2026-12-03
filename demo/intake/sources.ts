/**
 * Readers for the three upload formats (CSV, Parquet, JSON Lines). Each one
 * gives a small row-major preview for profiling and a column-batch scan for
 * normalization, so the normalizer never cares which format it came from.
 * Design: docs/plans/time-series-dataset-roadmap.md §4.3.
 */
import {parquetMetadata, parquetRead} from 'hyparquet';
import Papa from 'papaparse';

export type TsSourceFormat = 'csv' | 'parquet' | 'jsonl';

/** Rows in header order, column-major. */
export interface TsBatch {
  length: number;
  columns: ArrayLike<unknown>[];
}

export interface TsPreview {
  header: string[];
  rows: unknown[][];
}

export interface TsSource {
  format: TsSourceFormat;
  name: string;
  size: number;
  preview(rows: number): Promise<TsPreview>;
  /** Streams every row; resolves with the header. */
  scan(onBatch: (batch: TsBatch) => void, signal?: AbortSignal): Promise<string[]>;
}

const JSONL_CHUNK_BYTES = 4 * 1024 * 1024;
const JSONL_HEADER_LINES = 1000;
const PARQUET_BATCH_ROWS = 65_536;

export class TsSourceError extends Error {
  constructor(
    readonly code: 'unsupported' | 'empty' | 'parse' | 'aborted',
    message: string
  ) {
    super(message);
    this.name = 'TsSourceError';
  }
}

/** Trimmed, non-empty, unique column names (`name`, `name_2`, …). */
export function uniqueHeader(raw: readonly unknown[]): string[] {
  const seen = new Map<string, number>();
  return raw.map((value, i) => {
    let name = String(value ?? '')
      .replace(/^\ufeff/, '')
      .trim();
    if (name === '') name = `column_${i + 1}`;
    const count = seen.get(name) ?? 0;
    seen.set(name, count + 1);
    return count === 0 ? name : `${name}_${count + 1}`;
  });
}

export function sourceFormatOf(fileName: string): TsSourceFormat | null {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') return 'csv';
  if (ext === 'parquet' || ext === 'pq') return 'parquet';
  if (ext === 'jsonl' || ext === 'ndjson') return 'jsonl';
  return null;
}

/** Picks the reader for a file by extension. */
export function sourceFor(file: File): TsSource {
  const format = sourceFormatOf(file.name);
  if (format === 'csv') return csvSource(file);
  if (format === 'parquet') return parquetSource(file);
  if (format === 'jsonl') return jsonlSource(file);
  throw new TsSourceError('unsupported', `Unsupported file: ${file.name}`);
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new TsSourceError('aborted', 'aborted');
}

function blobBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

function transpose(rows: unknown[][], width: number): TsBatch {
  const columns: unknown[][] = Array.from(
    {length: width},
    () => new Array(rows.length)
  );
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < width; c++) columns[c][r] = row[c];
  }
  return {length: rows.length, columns};
}

// ── CSV ──────────────────────────────────────────────────────────────────

export function csvSource(file: File): TsSource {
  return {
    format: 'csv',
    name: file.name,
    size: file.size,
    preview(rows) {
      return new Promise((resolve, reject) => {
        Papa.parse<string[]>(file, {
          preview: rows + 1,
          skipEmptyLines: 'greedy',
          complete: result => {
            const [head, ...body] = result.data;
            if (!head) {
              reject(new TsSourceError('empty', 'empty file'));
              return;
            }
            resolve({header: uniqueHeader(head), rows: body});
          },
          error: (err: Error) => reject(new TsSourceError('parse', err.message)),
        });
      });
    },
    scan(onBatch, signal) {
      return new Promise((resolve, reject) => {
        let header: string[] | null = null;
        let failure: unknown = null;
        Papa.parse<string[]>(file, {
          skipEmptyLines: 'greedy',
          chunk: (result, parser) => {
            try {
              throwIfAborted(signal);
              let rows = result.data;
              if (!header) {
                const [head, ...rest] = rows;
                if (!head) return;
                header = uniqueHeader(head);
                rows = rest;
              }
              if (rows.length > 0) onBatch(transpose(rows, header.length));
            } catch (err) {
              failure = err;
              parser.abort();
            }
          },
          complete: () => {
            if (failure) reject(failure);
            else if (!header) reject(new TsSourceError('empty', 'empty file'));
            else resolve(header);
          },
          error: (err: Error) => reject(new TsSourceError('parse', err.message)),
        });
      });
    },
  };
}

// ── JSON Lines ───────────────────────────────────────────────────────────

function jsonValue(value: unknown): unknown {
  if (value !== null && typeof value === 'object') return JSON.stringify(value);
  return value;
}

async function eachJsonLine(
  file: Blob,
  onRecord: (record: Record<string, unknown>) => boolean | void,
  signal?: AbortSignal
): Promise<void> {
  const decoder = new TextDecoder();
  let carry = '';
  let lineNo = 0;
  const handle = (line: string): boolean => {
    lineNo++;
    const text = line.trim();
    if (text === '') return true;
    let record: unknown;
    try {
      record = JSON.parse(text);
    } catch {
      throw new TsSourceError('parse', `line ${lineNo}: invalid JSON`);
    }
    if (record === null || typeof record !== 'object' || Array.isArray(record)) {
      throw new TsSourceError('parse', `line ${lineNo}: expected an object`);
    }
    return onRecord(record as Record<string, unknown>) !== false;
  };
  for (let offset = 0; offset < file.size; offset += JSONL_CHUNK_BYTES) {
    throwIfAborted(signal);
    const buf = await blobBuffer(file.slice(offset, offset + JSONL_CHUNK_BYTES));
    const text =
      carry + decoder.decode(buf, {stream: offset + JSONL_CHUNK_BYTES < file.size});
    const lines = text.split('\n');
    carry = lines.pop() ?? '';
    for (const line of lines) if (!handle(line)) return;
  }
  if (carry) handle(carry);
}

export function jsonlSource(file: File): TsSource {
  let headerCache: string[] | null = null;
  const readHeader = async (): Promise<string[]> => {
    if (headerCache) return headerCache;
    const keys = new Set<string>();
    let seen = 0;
    await eachJsonLine(file, record => {
      for (const key of Object.keys(record)) keys.add(key);
      return ++seen < JSONL_HEADER_LINES;
    });
    if (keys.size === 0) throw new TsSourceError('empty', 'empty file');
    headerCache = [...keys];
    return headerCache;
  };
  return {
    format: 'jsonl',
    name: file.name,
    size: file.size,
    async preview(rows) {
      const header = await readHeader();
      const out: unknown[][] = [];
      await eachJsonLine(file, record => {
        out.push(header.map(k => jsonValue(record[k])));
        return out.length < rows;
      });
      return {header, rows: out};
    },
    async scan(onBatch, signal) {
      const header = await readHeader();
      let pending: unknown[][] = [];
      await eachJsonLine(
        file,
        record => {
          pending.push(header.map(k => jsonValue(record[k])));
          if (pending.length >= PARQUET_BATCH_ROWS) {
            onBatch(transpose(pending, header.length));
            pending = [];
          }
        },
        signal
      );
      if (pending.length > 0) onBatch(transpose(pending, header.length));
      return header;
    },
  };
}

// ── Parquet ──────────────────────────────────────────────────────────────

function parquetHeader(buf: ArrayBuffer): string[] {
  const meta = parquetMetadata(buf);
  // Top-level leaf columns only; nested groups are not time-series channels.
  const names: string[] = [];
  const schema = meta.schema;
  let i = 1;
  const rootChildren = schema[0]?.num_children ?? 0;
  for (let c = 0; c < rootChildren && i < schema.length; c++) {
    const el = schema[i];
    if (!el.num_children) {
      names.push(el.name);
      i++;
    } else {
      // Skip the whole subtree.
      let remaining = el.num_children;
      i++;
      while (remaining > 0 && i < schema.length) {
        remaining += (schema[i].num_children ?? 0) - 1;
        i++;
      }
    }
  }
  return names;
}

export function parquetSource(file: File): TsSource {
  let bufCache: Promise<ArrayBuffer> | null = null;
  const buffer = () => (bufCache ??= blobBuffer(file));
  return {
    format: 'parquet',
    name: file.name,
    size: file.size,
    async preview(rows) {
      const buf = await buffer();
      const header = parquetHeader(buf);
      if (header.length === 0) throw new TsSourceError('empty', 'no columns');
      const out = await new Promise<unknown[][]>((resolve, reject) => {
        parquetRead({
          file: buf,
          columns: header,
          rowEnd: rows,
          onComplete: data => resolve(data as unknown[][]),
        }).catch(reject);
      });
      return {header: uniqueHeader(header), rows: out.slice(0, rows)};
    },
    async scan(onBatch, signal) {
      const buf = await buffer();
      const raw = parquetHeader(buf);
      const header = uniqueHeader(raw);
      const columns = new Map<string, unknown[]>();
      let rowCount = 0;
      await parquetRead({
        file: buf,
        columns: raw,
        // Timestamps arrive as UTC ms numbers; parseTimestamp accepts them.
        parsers: {
          timestampFromMilliseconds: v => Number(v),
          timestampFromMicroseconds: v => Number(v / 1000n),
          timestampFromNanoseconds: v => Number(v / 1000000n),
        },
        onChunk: chunk => {
          throwIfAborted(signal);
          let col = columns.get(chunk.columnName);
          if (!col) {
            col = [];
            columns.set(chunk.columnName, col);
          }
          const data = chunk.columnData;
          for (let i = 0; i < data.length; i++) col[chunk.rowStart + i] = data[i];
          rowCount = Math.max(rowCount, chunk.rowEnd);
        },
      });
      const ordered = raw.map(name => columns.get(name) ?? []);
      for (let start = 0; start < rowCount; start += PARQUET_BATCH_ROWS) {
        throwIfAborted(signal);
        const end = Math.min(rowCount, start + PARQUET_BATCH_ROWS);
        onBatch({length: end - start, columns: ordered.map(c => c.slice(start, end))});
      }
      return header;
    },
  };
}
