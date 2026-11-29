import { describe, expect, it } from 'vitest';

import { generateTrackingCode, normalizeTrackingCode } from '../src/shared/tracking-code.js';

describe('vatandaş takip kodu', () => {
  it('YY- önekli 6 karakterlik Crockford kodu üretir', () => {
    for (let i = 0; i < 50; i += 1) {
      const code = generateTrackingCode();
      expect(code).toMatch(/^YY-[0-9A-HJKMNP-TV-Z]{6}$/);
      // Karışan karakterler kullanılmaz.
      expect(code.slice(3)).not.toMatch(/[OILU]/);
    }
  });

  it('kodları tahmin edilemez biçimde üretir', () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateTrackingCode()));
    expect(codes.size).toBeGreaterThan(190);
  });

  it('kullanıcı girişini normalize eder', () => {
    expect(normalizeTrackingCode('yy-7k3m9q')).toBe('YY-7K3M9Q');
    expect(normalizeTrackingCode(' 7k3m9q ')).toBe('YY-7K3M9Q');
    // Crockford eşlemeleri: O->0, I/L->1
    expect(normalizeTrackingCode('YY-OI1L23')).toBe('YY-011123');
  });

  it('geçersiz uzunluk veya karakterde null döner', () => {
    expect(normalizeTrackingCode('YY-ABC')).toBeNull();
    expect(normalizeTrackingCode('YY-ABC$12')).toBeNull();
    expect(normalizeTrackingCode('')).toBeNull();
  });
});
