'use client';

import { Loader2, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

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
  latency: {
    totalMs: number;
    detectorMs: number;
    segmenterMs: number;
    surfaceClassifierMs?: number;
  };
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

const SURFACE_CLASSIFIER_TRAINING = [
  { label: 'Pozitif tetik', value: '%79,8' },
  { label: 'Negatif tetik', value: '%15,1' },
  { label: 'Tetik eşiği', value: '0,96' },
  { label: 'Saha neg. maks.', value: '0,925' },
  { label: 'Girdi', value: '224²' },
  { label: 'Boyut', value: '24,6 MB' },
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
  {
    type: 'Yüzey bozulması',
    detail: 'Çatlak, çukur, kabarmış/çökmüş parke, bozuk kaldırım',
    cls: 'surface_defect',
  },
];

const PIPELINE_STEPS: Array<[string, string, string]> = [
  [
    '01',
    'Dedektör',
    'Araç, masa-sandalye, inşaat malzemesi ve yüzey bozulmasını kutular; hiç tespit yoksa yüzey sınıflandırıcı yedeği devreye girer.',
  ],
  ['02', 'Segmenter', 'Kaldırım ve yaya geçidi maskesini üretir; kutu örtüşmesini hesaplar.'],
  [
    '03',
    'Yaya geçidi',
    'Araç geçitle kaldırımdan çok örtüşürse ihlal “yaya geçidi ihlali”ne yükseltilir.',
  ],
  ['04', 'Karar', 'Skor bandı: ≥ 0,85 otomatik kabul · 0,60–0,85 manuel inceleme · < 0,60 otomatik ret.'],
];

function decisionMeta(outcome: string) {
  switch (outcome) {
    case 'auto_accept':
      return {
        label: 'Otomatik kabul',
        text: 'text-emerald-700',
        bar: 'bg-emerald-600',
        hint: 'İhbar geçerli sayıldı, belediyeye düştü.',
      };
    case 'manual_review':
      return {
        label: 'Manuel inceleme',
        text: 'text-amber-700',
        bar: 'bg-amber-500',
        hint: 'İnsan onayı bekliyor (inceleme kuyruğu).',
      };
    default:
      return {
        label: 'Otomatik ret',
        text: 'text-red-700',
        bar: 'bg-red-600',
        hint: 'İhlal kanıtı yeterli bulunmadı.',
      };
  }
}

function percent(value: number): string {
  return `%${Math.round(value * 100)}`;
}

function ModelRow({
  code,
  name,
  description,
  metrics,
}: {
  code: string;
  name: string;
  description: string;
  metrics: Array<{ label: string; value: string }>;
}) {
  return (
    <div className="grid gap-x-6 gap-y-2.5 px-4 py-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            {code}
          </span>
          <span className="text-[13px] font-semibold">{name}</span>
        </div>
        <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 self-center sm:grid-cols-3">
        {metrics.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="font-mono text-[9px] uppercase leading-tight tracking-[0.06em] text-muted-foreground">
              {item.label}
            </dt>
            <dd className="mt-0.5 font-mono text-[15px] font-semibold leading-none tabular-nums">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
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
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <CardTitle>Model kayıt defteri</CardTitle>
            <CardDescription>
              Doğrulama kümelerindeki gerçek ölçümler; sonuç paneli bu modellerin canlı çıktısıdır.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.06em]">
            <span
              className={
                models?.ready
                  ? 'text-emerald-700'
                  : modelsError
                    ? 'text-destructive'
                    : 'text-muted-foreground'
              }
            >
              {models
                ? `backend ${models.backend} · hazır`
                : modelsError
                  ? 'AI servisi kapalı'
                  : 'bağlantı kontrol ediliyor…'}
            </span>
            {models?.models.map((model) => (
              <span
                key={model.role}
                className={model.loaded ? 'text-muted-foreground' : 'text-destructive'}
              >
                {model.role} {model.loaded ? model.version : 'yüklenmedi'}
              </span>
            ))}
          </div>
        </CardHeader>
        <div className="divide-y divide-border">
          <ModelRow
            code="DED-01"
            name="YOLO11s · 4 sınıflı dedektör"
            description="Kaggle illegal-parking, COCO mobilya, Genova yol hasarı, çukur (pothole-seg) ve RDD2022 veri setleri. v3 ince ayarı: yüzey bozulması mAP50-95 0,183 → 0,336."
            metrics={TRAINING}
          />
          <ModelRow
            code="DED-02"
            name="YOLO11n · yaya geçidi dedektörü"
            description="CDSet-3434. Araç geçitle kaldırımdan çok örtüşürse ihlali “yaya geçidi ihlali”ne yükseltir; dosya yoksa adım atlanır. Doğrulama 308 görsel / 283 kutu; binary saha testi (354 geçitli / 1.416 geçitsiz) eşik 0,35, yanlış alarm hedefi %1 altı."
            metrics={CROSSWALK_TRAINING}
          />
          <ModelRow
            code="DED-03"
            name="DINOv2 tiny · yüzey sınıflandırıcı yedeği"
            description="Project Sidewalk quantized_surface_problem_dinov2_tiny (kuantize ONNX). Yalnızca dedektör hiç tespit bulamadığında çalışır; görselin merkez %70 kırpmasındaki yüzey sorunu olasılığı eşiği aşarsa surface_defect bölgesi üretir. Yedek kaynaklı tespitler otomatik kabul edilmez, en fazla manuel incelemeye çıkar. Ölçüm, dedektörün sıfır tespit verdiği Project Sidewalk test kırpmalarıdır (267 pozitif / 139 negatif); saha negatiflerinde tetiklenme yoktur."
            metrics={SURFACE_CLASSIFIER_TRAINING}
          />
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>Girdi</CardTitle>
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
              JPEG · PNG · WEBP · ≤ 12 MB
            </span>
          </CardHeader>
          <CardContent className="space-y-3">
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
              className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-[3px] border border-dashed px-4 py-8 text-center transition-colors ${
                dragging
                  ? 'border-accent bg-accent/10'
                  : 'border-foreground/25 bg-muted/30 hover:border-foreground/50 hover:bg-muted/50'
              }`}
            >
              {loading ? (
                <span className="inline-flex items-center gap-2 text-[13px] font-medium">
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  Model analiz ediyor…
                </span>
              ) : (
                <span className="text-[13px] font-medium">
                  Fotoğrafı buraya bırakın veya seçin
                </span>
              )}
              <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
                Görsel sunucuda saklanmaz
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
              <p
                className="rounded-[3px] border border-destructive/30 border-l-[3px] border-l-destructive bg-destructive/10 px-3 py-2 text-[12px] text-destructive"
                role="alert"
              >
                {error}
              </p>
            ) : null}

            {preview ? (
              <figure className="overflow-hidden rounded-[3px] border border-border bg-[#0f141d]">
                <div className="relative">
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
                        className="absolute border-2 border-accent"
                        style={{
                          left: `${left}%`,
                          top: `${top}%`,
                          width: `${width}%`,
                          height: `${height}%`,
                        }}
                      >
                        <span className="absolute -top-6 left-0 whitespace-nowrap rounded-[2px] bg-ink px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent">
                          {CLASS_LABELS[detection.label] ?? detection.label}{' '}
                          {percent(detection.confidence)}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {fileName ? (
                  <figcaption className="flex items-center justify-between gap-3 border-t border-white/10 px-3 py-2">
                    <p className="truncate font-mono text-[10px] uppercase tracking-[0.06em] text-white/60">
                      Dosya {fileName}
                    </p>
                    <button
                      type="button"
                      onClick={clearAnalysis}
                      disabled={loading}
                      className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-white/15 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.06em] text-white/70 transition-colors hover:border-white/40 hover:text-white disabled:opacity-50"
                    >
                      <RotateCcw aria-hidden="true" className="h-3 w-3" />
                      Temizle
                    </button>
                  </figcaption>
                ) : null}
              </figure>
            ) : null}
          </CardContent>
        </Card>

        {decision && result ? (
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div className="min-w-0">
                <CardTitle>Sonuç okuması</CardTitle>
                <CardDescription>{decision.hint}</CardDescription>
              </div>
              <span
                className={`shrink-0 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] ${decision.text}`}
              >
                {decision.label}
              </span>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <div>
                <div className="flex items-end justify-between gap-3">
                  <span className="tech-label pb-0.5">İhlal skoru</span>
                  <span className="font-mono text-[28px] font-semibold leading-none tabular-nums">
                    {result.score.calibrated.toFixed(2)}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden bg-muted" aria-hidden="true">
                  <div
                    className={`h-full ${decision.bar}`}
                    style={{ width: `${Math.min(100, result.score.calibrated * 100)}%` }}
                  />
                </div>
                <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
                  Eşikler: {percent(0.85)} otomatik kabul · {percent(0.6)} manuel inceleme
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[3px] border border-border bg-border sm:grid-cols-4">
                <div className="bg-card px-3 py-2">
                  <dt className="font-mono text-[9px] uppercase leading-tight tracking-[0.06em] text-muted-foreground">
                    Tespit
                  </dt>
                  <dd className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums">
                    {result.metrics.detectionCount}
                  </dd>
                </div>
                <div className="bg-card px-3 py-2">
                  <dt className="font-mono text-[9px] uppercase leading-tight tracking-[0.06em] text-muted-foreground">
                    En yüksek güven
                  </dt>
                  <dd className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums">
                    {percent(result.metrics.topConfidence)}
                  </dd>
                </div>
                <div className="bg-card px-3 py-2">
                  <dt className="font-mono text-[9px] uppercase leading-tight tracking-[0.06em] text-muted-foreground">
                    Kaldırım örtüşmesi
                  </dt>
                  <dd className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums">
                    {percent(result.metrics.overlapRatio)}
                  </dd>
                </div>
                <div className="bg-card px-3 py-2">
                  <dt className="font-mono text-[9px] uppercase leading-tight tracking-[0.06em] text-muted-foreground">
                    Yürünebilir alan
                  </dt>
                  <dd className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums">
                    {percent(result.segmentation.walkableAreaRatio)}
                  </dd>
                </div>
              </dl>

              <div>
                <p className="tech-label">Tespitler</p>
                {result.detections.length === 0 ? (
                  <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                    Model bu görselde güven eşiğini aşan bir engel veya yüzey bozulması tespit etmedi.
                    Kaldırımdaki araç, masa-sandalye, bariyer ya da bozuk parke, çatlak veya çukur gibi
                    bir yüzey sorunu varsa daha yakın, net ve sorunu kadraja alan bir kare deneyin.
                    Düşük güvenli adaylar otomatik onaya alınmaz.
                  </p>
                ) : (
                  <div className="mt-1.5 overflow-x-auto rounded-[3px] border border-border">
                    <table className="data-table">
                      <caption className="sr-only">Model tespitleri</caption>
                      <thead>
                        <tr>
                          <th scope="col">Sınıf</th>
                          <th scope="col">İhlal türü</th>
                          <th scope="col" className="numeric">
                            Güven
                          </th>
                          <th scope="col" className="numeric">
                            Kaldırım
                          </th>
                          <th scope="col" className="numeric">
                            Geçit
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.detections.map((detection, index) => (
                          <tr key={`${detection.label}-${index}`}>
                            <td className="font-medium">
                              {CLASS_LABELS[detection.label] ?? detection.label}
                            </td>
                            <td className="text-[12px] text-muted-foreground">
                              {VIOLATION_LABELS[detection.violationType] ?? detection.violationType}
                            </td>
                            <td className="numeric">{percent(detection.confidence)}</td>
                            <td className="numeric">{percent(detection.overlapRatio)}</td>
                            <td className="numeric">
                              {(detection.crosswalkOverlapRatio ?? 0) > 0
                                ? percent(detection.crosswalkOverlapRatio ?? 0)
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-[3px] border border-border border-l-[2px] border-l-foreground/40 bg-muted/40 px-3 py-2">
                <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
                  Karar gerekçesi
                </p>
                <p className="mt-0.5 text-[12px] leading-relaxed">{result.decision.reason}</p>
              </div>
              <p className="break-all font-mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
                {result.modelVersion} · {result.backend} · {result.latency.totalMs.toFixed(0)} ms
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Akış</CardTitle>
              <CardDescription>Fotoğraf yüklenince burada canlı okuma görünür.</CardDescription>
            </CardHeader>
            <ol className="divide-y divide-border text-[12px] leading-relaxed">
              {PIPELINE_STEPS.map(([step, title, text]) => (
                <li key={step} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2 px-4 py-2.5">
                  <span className="font-mono text-[10px] leading-5 text-muted-foreground">
                    {step}
                  </span>
                  <span>
                    <span className="font-medium text-foreground">{title} — </span>
                    <span className="text-muted-foreground">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
              Model testi ekranıdır; yüklenen görseller kaydedilmez ve ihbar oluşturmaz.
            </p>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2">
          <CardTitle>Rapor kapsamı</CardTitle>
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
            5 / 5 destekli
          </span>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="data-table">
              <caption className="sr-only">
                Rapor ihlal türleri ve model sınıfı karşılıkları
              </caption>
              <thead>
                <tr>
                  <th scope="col">İhlal türü</th>
                  <th scope="col">Kapsam</th>
                  <th scope="col">Model sınıfı</th>
                </tr>
              </thead>
              <tbody>
                {REPORT_CATEGORIES.map((item) => (
                  <tr key={item.type}>
                    <td className="whitespace-nowrap font-medium">{item.type}</td>
                    <td className="text-muted-foreground">{item.detail}</td>
                    <td className="font-mono text-[11px] text-muted-foreground">{item.cls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
