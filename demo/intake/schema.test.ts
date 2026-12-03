import {describe, expect, it} from 'vitest';

import {
  detectTimestampFormat,
  inferMapping,
  parseTimestamp,
  profileColumns,
  unitFromName,
  validateMapping,
} from '~/intake/schema';

const HEADER = [
  'timestamp',
  'machine_id',
  'temp (°C)',
  'vibration_rms',
  'shift',
  'note',
];
const ROWS = [
  ['2026-09-01T00:00:00+09:00', 'press-01', '61.8', '2.1', 'A', ''],
  ['2026-09-01T00:01:00+09:00', 'press-01', '62.0', '2.2', 'A', ''],
  ['2026-09-01T00:00:00+09:00', 'press-02', '58.1', 'NA', 'B', ''],
];

describe('timestamps', () => {
  it('detects formats', () => {
    expect(detectTimestampFormat('2026-09-01T00:00:00Z')).toBe('iso8601');
    expect(detectTimestampFormat('2026-09-01 12:30:00')).toBe('ymd_hms');
    expect(detectTimestampFormat('2026/09/01')).toBe('ymd');
    expect(detectTimestampFormat(1756684800000)).toBe('epoch_ms');
    expect(detectTimestampFormat('1756684800')).toBe('epoch_s');
    expect(detectTimestampFormat('hello')).toBeNull();
  });

  it('parses each format to UTC ms', () => {
    const utc = Date.UTC(2026, 8, 1, 0, 0, 0);
    expect(parseTimestamp('2026-09-01T09:00:00+09:00', 'iso8601', 'UTC')).toBe(utc);
    expect(parseTimestamp('2026-09-01 09:00:00', 'ymd_hms', 'Asia/Seoul')).toBe(utc);
    expect(parseTimestamp('2026-09-01', 'ymd', 'UTC')).toBe(utc);
    expect(parseTimestamp('1756684800', 'epoch_s', 'UTC')).toBe(1756684800000);
    expect(parseTimestamp(1756684800123, 'epoch_ms', 'UTC')).toBe(1756684800123);
    expect(parseTimestamp('2026-09-01 09:00:00.5', 'ymd_hms', 'UTC')).toBe(
      Date.UTC(2026, 8, 1, 9, 0, 0, 500)
    );
  });

  it('returns null for missing or garbage values', () => {
    expect(parseTimestamp('', 'iso8601', 'UTC')).toBeNull();
    expect(parseTimestamp('NA', 'ymd', 'UTC')).toBeNull();
    expect(parseTimestamp('nope', 'ymd_hms', 'UTC')).toBeNull();
  });

  it('accepts reader-decoded numbers and dates under text formats', () => {
    expect(parseTimestamp(1756684800000, 'iso8601', 'UTC')).toBe(1756684800000);
    expect(parseTimestamp(new Date(5), 'ymd', 'UTC')).toBe(5);
  });
});

describe('profile and infer', () => {
  const profiles = profileColumns(HEADER, ROWS);

  it('profiles dtypes and nulls', () => {
    const by = Object.fromEntries(profiles.map(p => [p.name, p]));
    expect(by.timestamp.timestampFormat).toBe('iso8601');
    expect(by.machine_id.dtype).toBe('str');
    expect(by['temp (°C)'].dtype).toBe('f64');
    expect(by.vibration_rms.nullRatio).toBeCloseTo(1 / 3);
    expect(by.note.dtype).toBe('empty');
  });

  it('infers roles', () => {
    const mapping = inferMapping(profiles, 'Asia/Seoul');
    expect(mapping.roles).toEqual({
      timestamp: 'timestamp',
      machine_id: 'series_id',
      'temp (°C)': 'target',
      vibration_rms: 'target',
      shift: 'covariate_known',
      note: 'ignore',
    });
    expect(mapping.units['temp (°C)']).toBe('°C');
    expect(mapping.timestampFormat).toBe('iso8601');
    expect(validateMapping(mapping, profiles)).toEqual([]);
  });

  it('does not treat plain numbers as timestamps without a name hint', () => {
    const p = profileColumns(
      ['count', 'epoch'],
      [
        ['1756684800000', '1756684800000'],
        ['1756684860000', '1756684860000'],
      ]
    );
    expect(p[0].timestampFormat).toBeUndefined();
    expect(inferMapping(p, 'UTC').roles).toEqual({count: 'target', epoch: 'target'});
    const q = profileColumns(['time', 'v'], [['1756684800000', '1']]);
    expect(inferMapping(q, 'UTC').roles.time).toBe('timestamp');
  });

  it('reports mapping issues', () => {
    const mapping = inferMapping(profiles, 'UTC');
    expect(
      validateMapping(
        {...mapping, roles: {...mapping.roles, timestamp: 'ignore'}},
        profiles
      )
    ).toContainEqual({code: 'no_timestamp'});
    expect(
      validateMapping(
        {
          ...mapping,
          roles: {
            ...mapping.roles,
            'temp (°C)': 'ignore',
            vibration_rms: 'covariate_past',
          },
        },
        profiles
      )
    ).toContainEqual({code: 'no_target'});
    expect(
      validateMapping(
        {...mapping, roles: {...mapping.roles, shift: 'series_id'}},
        profiles
      )
    ).toContainEqual({code: 'multiple_series_id', column: 'shift'});
    expect(
      validateMapping({...mapping, timestampFormat: 'epoch_s'}, profiles)
    ).toContainEqual({code: 'timestamp_unparsable', column: 'timestamp'});
  });

  it('parses units from names', () => {
    expect(unitFromName('pressure [bar]')).toBe('bar');
    expect(unitFromName('temp_c')).toBeUndefined();
  });
});
