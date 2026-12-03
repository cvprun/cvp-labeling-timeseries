import {describe, expect, it} from 'vitest';

import {formatValue} from '@/lib/format';

describe('formatValue', () => {
  it('keeps four significant digits', () => {
    expect(formatValue(21.23456)).toBe('21.23');
    expect(formatValue(0)).toBe('0');
  });

  it('uses exponents for very large and small values', () => {
    expect(formatValue(123456)).toBe('1.23e+5');
    expect(formatValue(0.0001234)).toBe('1.23e-4');
  });

  it('shows missing values as a dash', () => {
    expect(formatValue(NaN)).toBe('—');
  });
});
