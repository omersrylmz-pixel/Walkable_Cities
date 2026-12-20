'use client';

import { ImageOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/**
 * İhbar görselini gösterir; dosya saklama süresi dolduğu için yoksa
 * kırık görsel yerine sade bir yer tutucuya düşer.
 */
export function ReportImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  // Görsel SSR sırasında yüklenip hata verdiyse onError kaçabilir; bağlanınca kontrol et.
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);

  if (failed) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 rounded-[3px] border border-dashed border-border bg-muted/40 px-6 text-center">
        <ImageOff aria-hidden="true" className="h-6 w-6 text-muted-foreground" />
        <p className="text-[13px] font-medium">Görsel bulunamadı</p>
        <p className="max-w-sm text-[12px] leading-relaxed text-muted-foreground">
          Saklama süresi dolmuş veya görsel anonimleştirmede kaldırılmış olabilir.
        </p>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="max-h-[560px] w-full rounded-[3px] border border-border bg-[#0f141d] object-contain"
    />
  );
}
