# AI Servisi (FastAPI + ONNX Runtime)

Nesne tespiti (YOLO / RF-DETR), kaldırım segmentasyonu ve yaya geçidi (zebra) dedektörü ile ihlal tespiti yapan çıkarım servisi.

> **Faz 2 durumu:** Uçtan uca çıkarım hattı, ONNX Runtime oturum yönetimi, overlap hesabı, skor füzyonu/kalibrasyonu ve karar bandı hazır. Heuristic yedek hat varsayılan olarak kapalıdır; yalnızca `ENVIRONMENT=development` veya `ENVIRONMENT=test` ile açıkça etkinleştirilebilir. Production'da etkinleştirme yapılandırma hatasıdır.

## Uçlar

| Metot | Yol | Açıklama |
| --- | --- | --- |
| `GET` | `/health` | Liveness (Docker healthcheck için hafif) |
| `GET` | `/health/ready` | Model hazırlığı; hazır değilse `503` |
| `GET` | `/v1/models` | Yüklü model sürümleri, sınıf şeması, eşikler |
| `POST` | `/v1/analyze` | Görsel -> tespitler + segmentasyon + overlap + skor + karar |
| `POST` | `/v1/anonymize` | KVKK: yüz/plaka bulanıklaştırma, EXIF'siz PNG döndürür |
| `GET` | `/docs` | OpenAPI (Swagger UI) |

Hata yanıtları RFC 7807 `application/problem+json` biçimindedir (`413`, `415`, `422`, `503`).

## KVKK Anonimleştirme

`POST /v1/anonymize` yüklenen görseldeki yüz ve plaka bölgelerini Gauss ile
bulanıklaştırır, çıktıyı EXIF/GPS içermeyen PNG olarak döndürür. Tespit sayıları
`X-Faces-Blurred` ve `X-Plates-Blurred` başlıklarında, kullanılan hat
`X-Anonymizer-Backend` başlığında bildirilir. Orijinal görsel çağıran servis
tarafından erişimi kısıtlı olarak ayrıca saklanır.

```bash
curl -X POST http://localhost:8001/v1/anonymize \
  -F "image=@sokak.jpg;type=image/jpeg" \
  -o anonim.png -D -
```

> Yüz/plaka tespiti için eğitilmiş model henüz yoktur; geliştirme/CI için cilt
> tonu ve parlak düz bölge sezgilerine dayanan deterministik hat kullanılır.
> Üretimde doğrulanmış ONNX modeline geçilene kadar
> `ALLOW_HEURISTIC_ANONYMIZATION=false` ile uç kapatılabilir (503 döner).

## Çıkarım Hattı

```text
görsel (JPEG / PNG / WebP)
  └─> çözme + EXIF yönü + alfa düzleştirme + uzun kenarı ANALYSIS_MAX_DIMENSION'a indirme
        ├─> nesne tespiti (YOLO26 / RF-DETR, ONNX)
        │      ├─> NMS -> araç, tabela, tezgâh, konteyner, inşaat malzemesi kutuları
        │      └─> hiç tespit yoksa: yüzey sınıflandırıcı (DINOv2 tiny, opsiyonel)
        │             └─> merkez %70 kırpma, eşik üstü olasılık -> surface_defect bölgesi
        ├─> segmentasyon (kaldırım/yol, Cityscapes SegFormer, ONNX)
        └─> yaya geçidi tespiti (CDSet-3434 zebra YOLO11n, ONNX; opsiyonel) -> kutu maskesi
               └─> walkable = sidewalk ∪ crosswalk; crosswalk bölgesi kaldırım/yoldan çıkarılır
                     ├─> promote: kutu crosswalk ile sidewalk'tan çok örtüşüyorsa
                     │      vehicle_on_walkway -> vehicle_on_crosswalk (eşik 0.15)
                     ├─> overlap_ratio    = Σ|kutu ∩ walkable| / Σ|kutu|
                     ├─> obstruction_ratio = |∪kutu ∩ walkable| / |walkable|
                     ├─> sınıf-duyarlı skor:
                     │      · ihlal profili: 0.70·güven + 0.10·kapsama + 0.20·ağırlık
                     │      · yalnız surface_defect: 0.65·güven + 0.20·zemin_örtüşmesi + 0.15·ağırlık
                     │      · placement_fusion: 0.45·güven + 0.30·overlap + 0.15·kapsama + 0.10·ağırlık
                     └─> temperature scaling -> karar bandı
```

Karar bandı: `>= 0.85` otomatik kabul, `0.60–0.84` manuel inceleme, `< 0.60` otomatik ret. Hiç tespit yoksa (yüzey yedek kanalı da tetiklenmediyse) sonuç doğrudan `auto_reject` olur.

**Güvenlik kapısı (`MIN_OVERLAP_FOR_AUTO_ACCEPT=0.15`):** Skor otomatik kabul eşiğini geçse bile konum kanıtı zayıfsa karar `manual_review`'a düşer. Kanıt, `surface_defect` için kaldırım∪yol örtüşmesi ("yüzey örtüşmesi"), diğer sınıflar için yürünebilir alan (kaldırım∪yaya geçidi) örtüşmesidir. Böylece sokakta park etmiş normal araç yanlışlıkla otomatik onaylanmaz; kaldırım/yol bozulması ise yüzey üzerinde olduğu sürece otomatik kabul edilebilir.

## Örnek İstek

```bash
curl -X POST http://localhost:8001/v1/analyze \
  -H "X-Request-ID: demo-1" \
  -F "image=@sokak.jpg;type=image/jpeg" \
  -F "includeMask=true"
```

Yanıt (kısaltılmış):

```json
{
  "requestId": "demo-1",
  "backend": "onnx",
  "deterministic": true,
  "modelVersion": "detector@a1b2c3d4e5f6+segmenter@0f1e2d3c4b5a",
  "image": {
    "width": 1024,
    "height": 768,
    "originalWidth": 2048,
    "originalHeight": 1536,
    "mimeType": "image/jpeg",
    "sha256": "…",
    "byteSize": 184320
  },
  "detections": [
    {
      "label": "vehicle_on_walkway",
      "classId": 0,
      "confidence": 0.91,
      "box": { "x": 120.0, "y": 310.5, "width": 260.0, "height": 180.0 },
      "overlapRatio": 0.87,
      "severity": 4,
      "violationType": "kaldirim_isgali"
    }
  ],
  "segmentation": {
    "walkableAreaRatio": 0.31,
    "sidewalkRatio": 0.28,
    "crosswalkRatio": 0.03,
    "obstacleRatio": 0.04,
    "mask": { "encoding": "rle_counts", "size": [768, 1024], "counts": [0, 12, 4, 9] }
  },
  "metrics": {
    "overlapRatio": 0.87,
    "obstructionRatio": 0.42,
    "topConfidence": 0.91,
    "detectionCount": 1
  },
  "score": { "raw": 0.8312, "calibrated": 0.8312, "temperature": 1.0 },
  "decision": {
    "outcome": "manual_review",
    "status": "pending_review",
    "reason": "Skor 0.83 manuel inceleme bandında (0.60–0.85)",
    "thresholds": { "autoAccept": 0.85, "manualReview": 0.6 }
  },
  "latency": {
    "preprocessMs": 18.2,
    "detectorMs": 74.5,
    "segmenterMs": 51.1,
    "surfaceClassifierMs": 0.0,
    "postprocessMs": 4.3,
    "totalMs": 148.1
  },
  "analyzedAt": "2026-11-21T12:00:00+00:00"
}
```

`includeMask=false` (varsayılan) iken `segmentation.mask` alanı `null` döner. Maske, satır-öncelikli ve `0` ile başlayan `rle_counts` kodlamasıdır; `size` alanı `[yükseklik, genişlik]` sırasındadır. `image.width` / `image.height` analiz edilen (yeniden boyutlandırılmış) görseli, `originalWidth` / `originalHeight` ise kaynak görseli bildirir. Tespit kutuları ve maske **analiz edilen görsel** koordinat uzayındadır.

## Model Sözleşmesi (ONNX)

| Model | Giriş | Çıkış |
| --- | --- | --- |
| Detektör (YOLO) | `[1, 3, 640, 640]` float32, RGB, 0–1, letterbox (dolgu `114`) | `[1, 4+C, N]` veya `[1, N, 4+C]`; `cx, cy, w, h` piksel uzayında |
| Detektör (DETR) | `[1, 3, 640, 640]` float32, RGB, 0–1, kareye resize | `boxes` (normalize `cx, cy, w, h`), `scores`, `labels` |
| Segmenter | `[1, 3, 512, 512]` float32, RGB, 0–1 | `[1, C, H, W]` logits veya sınıf indeksleri |
| Yaya geçidi dedektörü | `[1, 3, 512, 512]` float32, RGB, 0–1, letterbox (dolgu `114`) | `output0 [1, 4+nc, A]` (kutu xywh + sınıf skorları; tek sınıf, `imgsz=512` için statik `[1, 5, 5376]`) |
| Yüzey sınıflandırıcı | `[1, 3, 224, 224]` float32, RGB, shortest edge 256 (bicubic) + center crop 224, ImageNet mean/std | `logits [1, 2]`; sınıf 0 = görselde yüzey sorunu var (`correct`), sınıf 1 = yok (`incorrect`) |

Segmentasyon sınıfları: `0 background`, `1 sidewalk`, `2 crosswalk`, `3 road`, `4 obstacle`. Cityscapes eşlemesinde `crosswalk` kanalı ölüdür (`-30` logit); yaya geçidi maskesi ayrı CDSet-3434 dedektöründen (`CROSSWALK_MODEL_FILE`, varsa) gelir. Dedektör geçit kutularını görselin gerçek boyutuna geri izdüşürüp birleşik dikdörtgen maskeye dönüştürür (`crosswalk` sınıfı kutu etiketlidir; piksel maskesi üretilmez). Dosya yoksa yükseltme kuralı pratikte tetiklenmez ve `crosswalkRatio` 0 kalır. Yaya geçidi modeli yüklendiğinde `modelVersion` üçüncü bileşeni (`+crosswalk@<hash>`) içerir; `/v1/models` çıktısında `crosswalk` rolüyle listelenir.

**Yaya geçidi modeli (CDSet-3434):** YOLO11n, 25 epoch, imgsz 640; doğrulama (308 görsel / 283 kutu) kutu mAP50 **0,993**, mAP50-95 **0,782**, precision 0,970, recall 0,965. `binary_testset_1770` (354 pozitif / 1.416 negatif) üzerinde eşik 0,35 iken pozitif yakalama %87,3, negatif yanlış alarm %0,8 (eşik 0,25'te %87,6 / %1,4).

**Yüzey bozulması yedek sınıflandırıcısı (`surface_classifier.onnx`):** Project Sidewalk `quantized_surface_problem_dinov2_tiny_onnx` (HF rev `abb3eacd9009245fd3301d01d14bdca37fb2ded1`, kuantize DINOv2 tiny, 24,6 MB). Yalnızca **dedektör hiç tespit bulamadığında** çalışır; görselin merkez %70 kırpmasında yüzey sorunu olasılığını hesaplar. Olasılık `SURFACE_CLASSIFIER_THRESHOLD` (varsayılan **0,96**) üstündeyse merkez kırpma `surface_defect` bölgesi olarak hatta girer ve sınıf-duyarlı yüzey skoru ile karar bandına girer; yedek kaynaklı tespitler karar kapısında otomatik kabulden alıkonur (en fazla `manual_review`; `_guard_surface_fallback_decision`). `SURFACE_CLASSIFIER_ENABLED=false` veya dosya yoksa kanal devre dışıdır; `modelVersion` ve `/v1/models` çıktısına `surface_classifier@<hash>` olarak eklenir. Bu kanal sayesinde yalnızca deforme kaldırım içeren (araç/mobilya içermeyen) kareler `auto_reject` yerine yüzey tespitiyle değerlendirilir. Model yüklenmezse `modelVersion` alanı bu bileşeni içermez.

Sınıf adları şu öncelikle yüklenir:

1. `MODEL_CLASSES` ortam değişkeni (virgülle ayrılmış),
2. `models/classes.json` (JSON string dizisi),
3. yerleşik şema (`vehicle_on_walkway`, `vehicle_on_crosswalk`, `street_furniture`, `construction_material`, `container_obstacle`, `surface_defect`).

Model sürümü, dosyanın SHA-256 özetinin ilk 12 karakteridir. Yanıttaki `modelVersion` ve `/v1/models` çıktısı, her kararın hangi ağırlıklarla üretildiğini izlemeyi sağlar.

## Yedek Hat (Heuristic)

Ağırlık yokken kullanılan hat **doğruluk iddiası taşımaz**:

- Tespit: doygun renkli veya çok koyu bölgeleri ön plan kabul eder, 4-komşuluk BFS ile bağlı bileşenleri kutular.
- Segmentasyon: görselin alt %65'ini yürünebilir alan varsayar.
- Amaç: API sözleşmesini, overlap/skor/karar akışını ve CI testlerini modelden bağımsız doğrulamak.

`ALLOW_HEURISTIC_FALLBACK` varsayılan olarak `false`'dur. Heuristic fallback yalnızca development/test ortamında açıkça `true` yapılabilir. Model yoksa `/health/ready` her ortamda `503` döner; development/test'te fallback etkinse `/v1/analyze` çalışabilir ancak bu servis model-ready değildir. Production'da fallback etkinleştirmeye çalışmak uygulama yapılandırmasını reddeder. Heuristic kararlar hiçbir zaman otomatik kabul üretemez. Yanıt her zaman `backend` alanı ile hangi hattın kullanıldığını açıkça bildirir.

## Skor Füzyonu ve Kalibrasyon

| Bileşen | `placement_fusion` | `violation_detector` | `surface_defect` (yalnız bu sınıf) | Not |
| --- | ---: | ---: | ---: | --- |
| Tespit güveni | `0.45` | `0.70` | `0.65` | En yüksek tespit güveni |
| Konum (overlap) | `0.30` | — | `0.20` | İlk ikisinde yürünebilir alan; yüzeyde kaldırım∪yol (zemin) örtüşmesi |
| Kapsama | `0.15` | `0.10` | — | Yürünebilir alanın engellenme oranı; %50'de doyar |
| Ağırlık (severity) | `0.10` | `0.20` | `0.15` | İhlal türünün 1–5 önem değeri |

Sınıf-duyarlılık: Tespitlerin **tamamı** `surface_defect` ise yüzey profili uygulanır. Yüzey bozulması yürünebilir alanı "kaplamaz"; bu yüzden kapsama yerine bozulmanın zemin (kaldırım/yol) üzerinde olma kanıtı skora girer. Bozulma ile birlikte araç/mobilya da tespit edildiyse ihlal profili kullanılır. Kalibrasyon `sigmoid(logit(p) / T)` biçimindedir. `SCORE_TEMPERATURE=1.0` girdiyi değiştirmez; `T > 1` skoru `0.5`'e yumuşatır. Sıcaklık, doğrulama seti üzerinde ayrı bir kalibrasyon adımında seçilmelidir.

## Yapılandırma

| Değişken | Varsayılan | Açıklama |
| --- | --- | --- |
| `MODEL_DIR` | `./models` | ONNX ağırlık dizini |
| `DETECTOR_MODEL_FILE` | `detector.onnx` | Detektör dosyası |
| `SEGMENTER_MODEL_FILE` | `segmenter.onnx` | Segmenter dosyası |
| `CROSSWALK_MODEL_FILE` | `crosswalk.onnx` | Yaya geçidi YOLO11n dedektörü (dosya yoksa opsiyonel olarak devre dışı) |
| `DETECTOR_OUTPUT_FORMAT` | `yolo` | `yolo` veya `detr` |
| `DETECTOR_INPUT_SIZE` | `640` | Kare giriş boyutu |
| `SEGMENTER_INPUT_SIZE` | `512` | Kare giriş boyutu |
| `CROSSWALK_INPUT_SIZE` | `512` | Yaya geçidi modeli kare giriş boyutu |
| `CROSSWALK_CONFIDENCE_THRESHOLD` | `0.35` | Yaya geçidi kutu güven eşiği (binary testte %87,3 pozitif / %0,8 yanlış alarm) |
| `DETECTOR_CONFIDENCE_THRESHOLD` | `0.25` | NMS öncesi güven eşiği |
| `DETECTOR_IOU_THRESHOLD` | `0.45` | NMS IoU eşiği |
| `MAX_DETECTIONS` | `50` | Görsel başına üst sınır |
| `MODEL_CLASSES` | boş | Virgülle ayrılmış sınıf listesi |
| `ANALYSIS_MAX_DIMENSION` | `1024` | Analiz öncesi uzun kenar sınırı |
| `MAX_UPLOAD_MB` | `12` | Yükleme boyutu sınırı |
| `MAX_IMAGE_DIMENSION` | `4096` | Mutlak piksel kenarı sınırı |
| `ONNX_INTRA_OP_THREADS` | `2` | CPU iş parçacığı sayısı |
| `SCORE_TEMPERATURE` | `1.0` | Kalibrasyon sıcaklığı |
| `ALLOW_HEURISTIC_FALLBACK` | `false` | Yalnızca development/test'te açıkça etkinleştirilebilen yedek hat |
| `WARMUP_ON_STARTUP` | `true` | Açılışta sıfır tensörle ısınma |
| `AUTO_ACCEPT_THRESHOLD` | `0.85` | Otomatik kabul eşiği |
| `MANUAL_REVIEW_THRESHOLD` | `0.60` | Manuel inceleme alt eşiği |
| `MIN_OVERLAP_FOR_AUTO_ACCEPT` | `0.15` | Otomatik kabul için asgari konum kanıtı (sınıf-duyarlı güvenlik kapısı) |
| `CROSSWALK_PROMOTE_OVERLAP` | `0.15` | Aracı yaya geçidi ihlaline yükseltme için asgari geçit örtüşmesi |

## Yerel Geliştirme

```bash
cd services/ai-service
python -m venv .venv
# Windows
.venv\Scripts\activate
# Linux/macOS
# source .venv/bin/activate

pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8001
```

- Sağlık: <http://localhost:8001/health>
- Hazırlık: <http://localhost:8001/health/ready>
- OpenAPI: <http://localhost:8001/docs>

## Testler

```bash
cd services/ai-service
python -m pytest
```

Testler sentetik görsellerle çalışır; ONNX ağırlığı gerektirmez. Kapsam:

- Görsel çözme, EXIF/alfa, boyut sınırları, letterbox, RLE round-trip
- Overlap hesabının kesinliği, skor füzyonu, temperature scaling, karar bantları
- `/v1/analyze` uçtan uca (heuristic), determinizm, maske, `413/415/422/503`
- `/v1/models` ve `/health/ready` durumları

## Docker

```bash
# kök dizinden
docker compose up -d --build ai-service
```

İmaj `python:3.12-slim` tabanlıdır ve ONNX Runtime için `libgomp1` içerir. Model dizini salt-okunur volume olarak bağlanır.

## Model Ağırlıkları

- `models/` dizini Git'e **girmez** (`*.onnx`, `*.pt`, `*.pth` hariç tutulur).
- Ağırlıklar `ml-pipeline` çıktısından kopyalanır veya CI/CD artefaktı olarak indirilir.
- Üretimde salt-okunur volume / nesne depolama üzerinden bağlanır.
- Örnek sınıf dosyası: `ml-pipeline/configs/classes.example.json` -> `models/classes.json`.

## Yapı

```text
app/
├── api/
│   ├── analyze.py       # POST /v1/analyze
│   ├── errors.py        # RFC 7807 hata yanıtları
│   ├── health.py        # liveness / readiness
│   └── models.py        # GET /v1/models
├── core/
│   └── config.py        # pydantic-settings
├── schemas/
│   └── analysis.py      # camelCase API şemaları
├── services/
│   ├── analyzer.py      # uçtan uca orkestrasyon
│   ├── classes.py       # sınıf şeması / ihlal eşlemesi
│   ├── detector.py      # YOLO + DETR adaptörleri, NMS
│   ├── heuristic.py     # geliştirme yedek hattı
│   ├── imaging.py       # çözme, letterbox, RLE
│   ├── onnx_models.py   # oturum kaydı, warm-up, sürüm
│   ├── scoring.py       # overlap, füzyon, karar
│   └── segmenter.py     # segmentasyon adaptörü
└── main.py              # uygulama fabrikası + lifespan
```
