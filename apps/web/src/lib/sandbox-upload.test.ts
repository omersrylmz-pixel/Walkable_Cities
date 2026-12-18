import { describe, expect, it } from 'vitest';

import { SANDBOX_MAX_UPLOAD_BYTES, validateSandboxImage } from './sandbox-upload';

describe('AI Deneme yükleme doğrulaması', () => {
  it('desteklenen türleri kabul eder', () => {
    expect(validateSandboxImage({ type: 'image/jpeg', size: 1024 })).toBeNull();
    expect(validateSandboxImage({ type: 'image/png', size: SANDBOX_MAX_UPLOAD_BYTES })).toBeNull();
    expect(validateSandboxImage({ type: 'image/webp', size: 1 })).toBeNull();
  });

  it('desteklenmeyen türü reddeder', () => {
    expect(validateSandboxImage({ type: 'image/gif', size: 1024 })).toContain('JPEG');
    expect(validateSandboxImage({ type: 'application/pdf', size: 1024 })).toContain('JPEG');
    expect(validateSandboxImage({ type: '', size: 1024 })).toContain('JPEG');
  });

  it('12 MB üstünü ve boş dosyayı reddeder', () => {
    expect(validateSandboxImage({ type: 'image/jpeg', size: SANDBOX_MAX_UPLOAD_BYTES + 1 })).toContain(
      '12 MB',
    );
    expect(validateSandboxImage({ type: 'image/jpeg', size: 0 })).toContain('boş');
  });
});
