/** AI Deneme sayfası yükleme doğrulaması. */

export const SANDBOX_ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const SANDBOX_MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
export const SANDBOX_ACCEPT_ATTR = SANDBOX_ACCEPTED_TYPES.join(',');

export interface UploadCandidate {
  type: string;
  size: number;
}

/**
 * Yükleme öncesi istemci tarafı doğrulama. Uygun değilse Türkçe hata mesajı,
 * uygunsa `null` döndürür. Sunucu tarafı doğrulama yine de tek doğruluk
 * kaynağıdır; bu yalnızca gereksiz istekleri engeller.
 */
export function validateSandboxImage(file: UploadCandidate): string | null {
  if (!(SANDBOX_ACCEPTED_TYPES as readonly string[]).includes(file.type)) {
    return 'Lütfen JPEG, PNG veya WebP bir görsel seçin.';
  }
  if (file.size <= 0) {
    return 'Görsel dosyası boş görünüyor.';
  }
  if (file.size > SANDBOX_MAX_UPLOAD_BYTES) {
    return 'Görsel en fazla 12 MB olabilir.';
  }
  return null;
}
