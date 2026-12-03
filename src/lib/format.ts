/**
 * Channel value formatting shared by the time-series editor (cursor readout,
 * stack extents, table cells) and the Parquet viewer: four significant digits,
 * exponent notation outside [1e-3, 1e5), and an em dash for missing values.
 */
export function formatValue(v: number): string {
  if (!Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs !== 0 && (abs >= 1e5 || abs < 1e-3)) return v.toExponential(2);
  return Number(v.toPrecision(4)).toString();
}
