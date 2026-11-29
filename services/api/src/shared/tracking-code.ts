import { randomInt } from 'node:crypto';

/**
 * Crockford Base32 alfabesi: karışan `0/O` ve `1/I/L` yoktur.
 * Vatandaş kodu telefonla okurken/elle yazarken hata payını azaltır.
 */
const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const CODE_LENGTH = 6;

/**
 * Vatandaş takip kodu üretir: `YY-` + 6 karakter Crockford Base32.
 * Tahmin edilebilir sıralı kod kullanılmaz; sunucu üretir.
 */
export function generateTrackingCode(): string {
  let body = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    body += CROCKFORD_ALPHABET[randomInt(CROCKFORD_ALPHABET.length)];
  }
  return `YY-${body}`;
}

/**
 * Kullanıcı girişini normalize eder: boşlukları atar, büyük harfe çevirir,
 * Crockford eşlemelerini uygular (`O`→`0`, `I`/`L`→`1`) ve `YY-` önekini ekler.
 * Geçersiz uzunlukta `null` döner.
 */
export function normalizeTrackingCode(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');

  const body = cleaned.startsWith('YY') ? cleaned.slice(2) : cleaned;

  if (body.length !== CODE_LENGTH) {
    return null;
  }

  for (const char of body) {
    if (!CROCKFORD_ALPHABET.includes(char)) {
      return null;
    }
  }

  return `YY-${body}`;
}
