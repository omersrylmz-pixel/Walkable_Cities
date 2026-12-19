'use client';

import { Loader2, RotateCcw, ScanSearch, ShieldCheck, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SANDBOX_ACCEPT_ATTR, validateSandboxImage } from '@/lib/sandbox-upload';

interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Detection {
  label: string;
  classId: number;
  confidence: number;
  box: BoundingBox;
  overlapRatio: number;
  crosswalkOverlapRatio?: number;
  severity: number;
  violationType: string;
}

interface AnalyzeResponse {
  backend: string;
  modelVersion: string;
  image: { width: number; height: number; originalWidth: number; originalHeight: number };
  detections: Detection[];
  segmentation: {
    walkableAreaRatio: number;
    sidewalkRatio: number;
    crosswalkRatio: number;
    obstacleRatio: number;
  };
  metrics: { overlapRatio: number; obstructionRatio: number; topConfidence: number; detectionCount: number };
  score: { raw: number; calibrated: number; temperature: number };
  decision: { outcome: string; status: string; reason: string };
  latency: { totalMs: number; detectorMs: number; segmenterMs: number };
}

interface ModelsResponse {
  backend: string;
  ready: boolean;
  models: Array<{ role: string; version: string; loaded: boolean; inputSize: number; error: string | null }>;
  classSchema: string[];
}

const TRAINING = [
  { label: 'Doğrulama mAP50', value: '0,670' },
  { label: 'mAP50-95', value: '0,422' },
  { label: 'Kesinlik (precision)', value: '0,668' },
  { label: 'Duyarlılık (recall)', value: '0,639' },
  { label: 'Eğitim görseli', value: '16.976' },
  { label: 'Etiketli kutu', value: '59.946' },
];

const CROSSWALK_TRAINING = [
  { label: 'Doğrulama mAP50', value: '0,993' },
  { label: 'mAP50-95', value: '0,782' },
  { label: 'Kesinlik (precision)', value: '0,970' },
  { label: 'Duyarlılık (recall)', value: '0,965' },
  { label: 'Pozitif yakalama', value: '%87,3' },
  { label: 'Yanlış alarm', value: '%0,8' },
];

const VIOLATION_LABELS: Record<string, string> = {
  kaldirim_isgali: 'Kaldırım işgali',
  yaya_gecidi_ihlali: 'Yaya geçidi ihlali',
  sabit_engel: 'Sabit engel',
  gecici_engel: 'Geçici engel',
  yuzey_bozulmasi: 'Yüzey bozulması',
};

const CLASS_LABELS: Record<string, string> = {
  vehicle_on_walkway: 'Kaldırımda araç',
  vehicle_on_crosswalk: 'Yaya geçidinde araç',
  street_furniture: 'Mobilya / sabit engel',
  construction_material: 'İnşaat / geçici engel',
  surface_defect: 'Yüzey bozulması',
};

const REPORT_CATEGORIES = [
  { type: 'Kaldırım işgali', detail: 'Araç/motosiklet + masa-sandalye', cls: 'vehicle_on_walkway · street_furniture' },
  { type: 'Yaya geçidi ihlali', detail: 'Araç + yaya geçidi dedektörü (CDSet-3434)', cls: 'vehicle_on_crosswalk' },
  { type: 'Sabit engel', detail: 'Bank, çöp kutusu, direk', cls: 'street_furniture' },
  { type: 'Geçici engel', detail: 'Bariyer, inşaat malzemesi', cls: 'construction_material' },
  { type: 'Yüzey bozulması', detail: 'Çatlak, çukur, bozuk kaldırım', cls: 'surface_defect' },
];

function decisionMeta(outcome: string) {
  switch (outcome) {
    case 'auto_accept':
      return { label: 'Otomatik kabul', variant: 'success' as const, hint: 'İhbar geçerli sayıldı, belediyeye düştü.' };
    case 'manual_review':
      return { label: 'Manuel inceleme', variant: 'warning' as const, hint: 'İnsan onayı bekliyor (inceleme kuyruğu).' };
    default:
      return { label: 'Otomatik ret', variant: 'danger' as const, hint: 'İhlal kanıtı yeterli bulunmadı.' };
  }
}

function percent(value: number): string {
  return `%${Math.round(value * 100)}`;
}

export function SandboxClient() {
  const inputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [models, setModels] = useState<ModelsResponse | null>(null);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const loadModels = useCallback(async () => {
    try {
      const response = await fetch('/api/ai/models', { cache: 'no-store' });
      const data = (await response.json()) as ModelsResponse & { error?: string };
      if (!response.ok) throw new Error(data.error ?? 'Model bilgisi alınamadı');
      setModels(data);
      setModelsError(null);
    } catch (caught) {
      setModelsError(caught instanceof Error ? caught.message : 'Model bilgisi alınamadı');
    }
  }, []);

  useEffect(() => {
    void loadModels();
  }, [loadModels]);

  // Önizleme blob URL'lerini serbest bırak (bellek sızıntısını önler).
  const replacePreview = useCallback((file: File | null) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = file ? URL.createObjectURL(file) : null;
    setPreview(previewUrlRef.current);
  }, []);

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  const runAnalysis = useCallback(
    async (file: File) => {
      setError(null);
      setResult(null);
      replacePreview(file);
      setFileName(file.name);
      setLoading(true);
      try {
        const body = new FormData();
        body.append('image', file);
        const response = await fetch('/api/ai/analyze', { method: 'POST', body });
        const data = (await response.json()) as AnalyzeResponse & { error?: string; detail?: string };
        if (!response.ok) {
          throw new Error(data.error ?? data.detail ?? `Analiz başarısız (HTTP ${response.status})`);
        }
        setResult(data);
        void loadModels();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Analiz başarısız');
      } finally {
        setLoading(false);
      }
    },
    [loadModels, replacePreview],
  );

  const clearAnalysis = useCallback(() => {
    replacePreview(null);
    setFileName(null);
    setResult(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  }, [replacePreview]);

  const onFiles = useCallback(
    (files: FileList | null) => {
      const file = files?.[0];
      if (!file) return;
      const validationError = validateSandboxImage(file);
      if (validationError) {
        setError(validationError);
        return;
      }
      void runAnalysis(file);
    },
    [runAnalysis],
  );

  const decision = result ? decisionMeta(result.decision.outcome) : null;

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-border/60 bg-muted/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-accent">
                <ShieldCheck aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <CardTitle>Eğitilmiş model — YOLO11s (4 sınıf)</CardTitle>
                <CardDescription>
                  Kaggle illegal-parking, COCO mobilya, Genova yol hasarı, çukur (pothole-seg) ve RDD2022 yol hasarı veri setleriyle eğitildi; v3 ince ayarında yüzey bozulması mAP50-95 0,183 → 0,336.
                </CardDescription>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={models?.ready ? 'success' : modelsError ? 'danger' : 'outline'}>
                {models ? `backend: ${models.backend}` : modelsError ? 'AI servisi kapalı' : 'kontrol ediliyor…'}
              </Badge>
              {models?.models.map((model) => (
                <Badge key={model.role} variant={model.loaded ? 'info' : 'danger'}>
                  {model.role}: {model.loaded ? model.version : 'yüklenmedi'}
                </Badge>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-5">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {TRAINING.map((item) => (
              <div key={item.label} className="rounded-xl border border-border/70 bg-background px-3 py-2.5">
                <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {item.label}
                </dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums">{item.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Metrikler, eğitilen modelin doğrulama (validation) kümesindeki gerçek ölçümleridir.
            Görselin altındaki sonuç, bu modelin <strong>canlı</strong> çıktısıdır.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b border-border/60 bg-muted/40">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-accent">
              <ShieldCheck aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <CardTitle>Yaya geçidi dedektörü — YOLO11n (CDSet-3434)</CardTitle>
              <CardDescription>
                Yaya geçidini ayrı bir modelle bulur; aracın geçitle kaldırımdan daha çok örtüşmesi durumunda ihlali
                &quot;yaya geçidi ihlali&quot; olarak yükseltir. Dosya yoksa bu adım sessizce atlanır.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-5">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {CROSSWALK_TRAINING.map((item) => (
              <div key={item.label} className="rounded-xl border border-border/70 bg-background px-3 py-2.5">
                <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {item.label}
                </dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums">{item.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Doğrulama: 308 görsel / 283 kutu. İkili saha testi (binary_testset_1770: 354 geçitli, 1.416 geçitsiz görsel)
            eşik 0,35 ile ölçüldü; yanlış alarm hedefi %1&apos;in altındadır.
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Fotoğraf yükle</CardTitle>
            <CardDescription>
              Kaldırımda park etmiş araç veya kaldırımı kapatan bir engelin fotoğrafını seç.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                onFiles(event.dataTransfer.files);
              }}
              className={`flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                dragging
                  ? 'border-accent bg-accent/10'
                  : 'border-border bg-muted/30 hover:border-accent/70 hover:bg-accent/5'
              }`}
            >
              {loading ? (
                <Loader2 aria-hidden="true" className="h-8 w-8 animate-spin text-muted-foreground" />
              ) : (
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-background shadow-card">
                  <Upload aria-hidden="true" className="h-5 w-5" />
                </span>
              )}
              <span className="text-sm font-medium">
                {loading ? 'Model analiz ediyor…' : 'Fotoğrafı buraya bırak veya tıkla'}
              </span>
              <span className="text-xs text-muted-foreground">
                JPEG · PNG · WebP · en fazla 12 MB · görsel sunucuda saklanmaz
              </span>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept={SANDBOX_ACCEPT_ATTR}
              className="sr-only"
              onChange={(event) => {
                onFiles(event.target.files);
                event.target.value = '';
              }}
            />

            {error ? (
              <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                {error}
              </p>
            ) : null}

            {preview ? (
              <div className="relative overflow-hidden rounded-2xl border border-border bg-ink/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="Yüklenen fotoğraf" className="block h-auto w-full" />
                {result?.detections.map((detection, index) => {
                  const left = (detection.box.x / result.image.width) * 100;
                  const top = (detection.box.y / result.image.height) * 100;
                  const width = (detection.box.width / result.image.width) * 100;
                  const height = (detection.box.height / result.image.height) * 100;
                  return (
                    <div
                      key={`${detection.label}-${index}`}
                      className="absolute rounded-md border-2 border-accent shadow-[0_0_0_2px_rgba(11,18,32,0.35)]"
                      style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
                    >
                      <span className="absolute -top-6 left-0 whitespace-nowrap rounded bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                        {CLASS_LABELS[detection.label] ?? detection.label} {percent(detection.confidence)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : null}
            {fileName ? (
              <div className="flex items-center justify-between gap-3">
                <p className="truncate text-xs text-muted-foreground">Dosya: {fileName}</p>
                <button
                  type="button"
                  onClick={clearAnalysis}
                  disabled={loading}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-accent/70 hover:text-foreground disabled:opacity-50"
                >
                  <RotateCcw aria-hidden="true" className="h-3 w-3" />
                  Temizle
                </button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <div className="space-y-6">
          {decision && result ? (
            <Card>
              <CardHeader className="border-b border-border/60">
                <div className="flex items-center justify-between gap-3">
                  <CardTitle>Sonuç</CardTitle>
                  <Badge variant={decision.variant}>{decision.label}</Badge>
                </div>
                <CardDescription>{decision.hint}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-5">
                <div>
                  <div className="flex items-end justify-between">
                    <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      İhlal skoru
                    </span>
                    <span className="text-2xl font-bold tabular-nums">
                      {result.score.calibrated.toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${
                        decision.variant === 'success'
                          ? 'bg-emerald-500'
                          : decision.variant === 'warning'
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                      }`}
                      style={{ width: `${Math.min(100, result.score.calibrated * 100)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Eşikler: {percent(0.85)} otomatik kabul · {percent(0.6)} manuel inceleme
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl border border-border/70 px-3 py-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Tespit</dt>
                    <dd className="font-semibold tabular-nums">{result.metrics.detectionCount}</dd>
                  </div>
                  <div className="rounded-xl border border-border/70 px-3 py-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">En yüksek güven</dt>
                    <dd className="font-semibold tabular-nums">{percent(result.metrics.topConfidence)}</dd>
                  </div>
                  <div className="rounded-xl border border-border/70 px-3 py-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Kaldırım örtüşmesi</dt>
                    <dd className="font-semibold tabular-nums">{percent(result.metrics.overlapRatio)}</dd>
                  </div>
                  <div className="rounded-xl border border-border/70 px-3 py-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Yürünebilir alan</dt>
                    <dd className="font-semibold tabular-nums">{percent(result.segmentation.walkableAreaRatio)}</dd>
                  </div>
                </dl>

                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Tespitler</p>
                  {result.detections.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Model bu görselde ihlal oluşturan bir nesne tespit etmedi. Kaldırımdaki araç,
                      masa-sandalye, bariyer veya yüzey bozulması varsa daha yakın ve net bir kare
                      dene.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {result.detections.map((detection, index) => (
                        <li
                          key={`${detection.label}-${index}`}
                          className="rounded-lg border border-border/70 px-3 py-2 text-sm"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">
                              {CLASS_LABELS[detection.label] ?? detection.label}
                            </span>
                            <Badge variant="outline">
                              {VIOLATION_LABELS[detection.violationType] ?? detection.violationType}
                            </Badge>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                            <span className="tabular-nums">güven {percent(detection.confidence)}</span>
                            <span className="tabular-nums">kaldırım {percent(detection.overlapRatio)}</span>
                            {(detection.crosswalkOverlapRatio ?? 0) > 0 ? (
                              <span className="tabular-nums">
                                yaya geçidi {percent(detection.crosswalkOverlapRatio ?? 0)}
                              </span>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-muted-foreground">
                  <ScanSearch aria-hidden="true" className="mr-1 inline h-3.5 w-3.5" />
                  {result.modelVersion} · {result.latency.totalMs.toFixed(0)} ms
                </p>
                <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                  Karar gerekçesi: {result.decision.reason}
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Nasıl çalışır?</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm leading-relaxed text-muted-foreground">
                <p>1. Dedektör araç, masa-sandalye, bariyer ve yüzey bozulmalarını kutular.</p>
                <p>2. Segmenter kaldırım/yaya geçidi maskesini üretir; kutunun hangi alanla örtüştüğü hesaplanır.</p>
                <p>3. Araç yaya geçidiyle örtüşüyorsa ihlal “yaya geçidi ihlali”ne yükseltilir.</p>
                <p>4. Skor eşikleri karar bandını belirler: ≥ 0,85 otomatik kabul, ≥ 0,60 manuel inceleme.</p>
                <p className="pt-1 text-xs">
                  Bu sayfa yalnızca model testi içindir; yüklenen görseller kaydedilmez ve ihbar
                  oluşturmaz.
                </p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Rapor kapsamı</CardTitle>
              <CardDescription>
                Raporda tanımlanan ihlal türleri ve bu modeldeki karşılıkları.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {REPORT_CATEGORIES.map((item) => (
                <div
                  key={item.type}
                  className="rounded-xl border border-border/70 px-3 py-2 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{item.type}</span>
                    <Badge variant="success">destekli</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{item.detail}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-muted-foreground/80">{item.cls}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
