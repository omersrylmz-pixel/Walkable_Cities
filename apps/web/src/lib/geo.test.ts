import { describe, expect, it } from 'vitest';
import { isValidCoordinate } from './geo';

describe('coordinate validity', () => {
  it('accepts geographic boundaries and zero', () => {
    expect(isValidCoordinate(0, 0)).toBe(true);
    expect(isValidCoordinate(-90, -180)).toBe(true);
    expect(isValidCoordinate(90, 180)).toBe(true);
  });
  it('rejects malformed, non-finite and out-of-range values', () => {
    expect(isValidCoordinate('41' as never, 29)).toBe(false);
    expect(isValidCoordinate(Number.NaN, 29)).toBe(false);
    expect(isValidCoordinate(Infinity, 29)).toBe(false);
    expect(isValidCoordinate(91, 29)).toBe(false);
    expect(isValidCoordinate(41, -181)).toBe(false);
  });
});
