# 🚸 Yaya Alanı İhlal Tespiti ve Şehir Analiz Platformu

**TÜBİTAK 2209-A Üniversite Öğrencileri Araştırma Projeleri Destekleme Programı**

Yapay zekâ destekli, KVKK uyumlu ve mekânsal analiz odaklı bir yaya yolu ihlal tespit / karar destek platformu. Vatandaşların sahada çektikleri fotoğraflar, yapay zekâ servisinde nesne tespiti ve segmentasyon ile analiz edilir; güven skoruna göre otomatik kabul, manuel inceleme veya otomatik ret kararı üretilir. Biriken veriler PostGIS + H3 ızgarası üzerinde sıcak nokta (hotspot) analizine dönüşür ve belediye yönetim paneline sunulur.

> **Durum:** Faz 5 — yönetici ayarları (eşikler + KVKK + sistem denetim izi), AI skorlama hattı (AI yokken kural tabanlı yedek skor), sunucu tarafı H3 analitiği (7/8/9 çözünürlük, tür/zaman filtreleri) ve İstanbul demo verisi tamamlandı. **4 sınıflı YOLO11s dedektör (ONNX) eğitildi ve yayında:** kaldırımda araç, mobilya/sabit engel (masa-sandalye dahil), inşaat/geçici engel, yüzey bozulması. Yaya geçidi ihlali, araç kutusu yaya geçidi maskesiyle örtüştüğünde etiket yükseltmesiyle üretilir. Dedektörün hiç tespit bulamadığı karelerde yalnızca yüzey bozulmasını doğrulayan **DINOv2 tiny yüzey sınıflandırıcı yedeği** (Project Sidewalk, kuantize ONNX) devrededir. Ayrıntılar ve saha ölçümleri: [`ml-pipeline/README.md`](ml-pipeline/README.md).

> **Ürün tasarımı:** [Ürün spesifikasyonu](docs/PRODUCT_SPEC.md) · [Wireframe'ler](docs/WIREFRAMES.md) — vatandaş mobil deneyimi ve belediye arka ofisi.

---

## İçindekiler

- [Problem ve Amaç](#problem-ve-amaç)
- [Sistem Mimarisi](#sistem-mimarisi)
- [Bileşenler](#bileşenler)
- [Karar Mekanizması](#karar-mekanizması)
- [Depo Yapısı](#depo-yapısı)
- [Hızlı Başlangıç](#hızlı-başlangıç)
- [Ortam Değişkenleri](#ortam-değişkenleri)
- [Veri Modeli](#veri-modeli)
- [KVKK ve Gizlilik](#kvkk-ve-gizlilik)
- [Yol Haritası](#yol-haritası)
- [Katkı ve Commit Kuralları](#katkı-ve-commit-kuralları)

---

## Problem ve Amaç

Kaldırımların araç, tabela, inşaat malzemesi veya geçici engellerle işgali; yaya geçitlerinin kapatılması ve yüzey bozulmaları kent içi erişilebilirliği doğrudan düşürmektedir. Belediyelerde bu ihlallerin tespiti ağırlıklı olarak denetim ekiplerinin saha taramasına bağlıdır; bu da ölçeklenemeyen, geciken ve nesnel olmayan bir süreçtir.

Bu proje:

1. **Vatandaş katılımı** ile sahada fotoğraf + GPS + zaman damgası toplar,
2. Görüntüyü **nesne tespiti (4 sınıflı YOLO11s)** ve **semantik segmentasyon** ile analiz ederek ihlal-geometri örtüşmesini (overlap/IoU) ölçer,
3. **Güven skoru eşikleri** ile üç aşamalı bir karar hattı işletir (otomatik kabul / manuel inceleme / otomatik ret),
4. Sonuçları **PostGIS + H3** üzerinde indeksleyip **DBSCAN / Getis-Ord Gi*** ile sıcak nokta analizine dönüştürür,
5. Belediyeye **MapLibre tabanlı yönetim paneli** üzerinden önceliklendirilmiş müdahale listesi sunar.

---

## Sistem Mimarisi

```mermaid
flowchart LR
    M["📱 Expo Mobil\n(kamera, GPS, zaman)"]
    A["🟩 Node.js API\n(doğrulama, KVKK anonimleştirme,\nmükerrer kontrol, karar yönlendirme)"]
    AI["🐍 FastAPI AI Servisi\n(ONNX Runtime)\nYOLO26 / RF-DETR + segmentasyon\noverlap hesabı"]
    DB[("🐘 PostgreSQL + PostGIS + H3")]
    W["🖥️ Next.js + MapLibre\nBelediye Paneli"]
    R{"Karar Motoru"}

    M -->|"multipart: görsel + lat/lng + timestamp"| A
    A -->|"görsel + metadata"| AI
    AI -->|"tespitler + overlap + güven"| R
    R -->|">= 0.85"| OK["✅ Otomatik kabul"]
    R -->|"0.60 – 0.84"| REV["🔎 Manuel inceleme"]
    R -->|"< 0.60"| REJ["⛔ Otomatik ret"]
    OK --> DB
    REV --> DB
    REJ --> DB
    A --> DB
    DB -->|"H3 agregasyon + Gi* / DBSCAN"| W
```

Detaylı tasarım kararları için [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), faz planı için [`docs/ROADMAP.md`](docs/ROADMAP.md) dosyalarına bakın.

---

## Bileşenler

| Katman | Teknoloji | Sorumluluk |
| --- | --- | --- |
| `apps/mobile` | React Native + Expo (TypeScript) | Yalnızca canlı kamera çekimi, GPS + zaman damgası doğrulaması, JSON/multipart paketleme, çevrimdışı kuyruk |
| `services/api` | Node.js + Fastify + TypeScript | REST API, şema doğrulama, KVKK anonimleştirme (yüz/plaka), mükerrer kayıt kontrolü, karar yönlendirme, Supabase/PostgreSQL erişimi |
| `services/ai-service` | Python + FastAPI + ONNX Runtime | 4 sınıflı YOLO11s nesne tespiti, SegFormer kaldırım segmentasyonu, YOLO11n yaya geçidi dedektörü, sınıf-duyarlı skor ve karar kapısı |
| `apps/web` | Next.js + React + MapLibre GL | Belediye yönetim paneli, inceleme kuyruğu, H3 ısı haritası, Gi*/DBSCAN katmanları |
| `infra` | PostgreSQL 16 + PostGIS + h3-pg, Docker | Şema, init script'leri, konteyner imajları, yedekleme ve migrasyon stratejisi |
| `ml-pipeline` | Python (Ultralytics / ONNX export) | Veri seti hazırlama, etiketleme formatları, eğitim, doğrulama ve ONNX'e export |

---

## Karar Mekanizması

Karar eşikleri veritabanında (`system_setting.decision.thresholds`) tutulur; API ve AI servisi aynı değerleri `.env` üzerinden okur. Eşikler tek yerden değiştirilebilir.

| Güven skoru | Karar (`decision_outcome`) | Durum (`report_status`) | Akış |
| --- | --- | --- | --- |
| `score >= 0.85` | `auto_accept` | `auto_approved` | Doğrudan yayına/analize girer |
| `0.60 <= score < 0.85` | `manual_review` | `pending_review` | Moderasyon kuyruğuna düşer (`v_review_queue`) |
| `score < 0.60` | `auto_reject` | `auto_rejected` | Reddedilir, itiraz için saklanır |

Manuel kararlar (`manual_accept` / `manual_reject`) skor güncellemelerinden etkilenmez; tüm geçişler `report_audit_log` tablosunda izlenir.

---

## Depo Yapısı

```text
yaya-alani-ihlal-platformu/
├── apps/
│   ├── mobile/                 # Expo uygulaması (Faz 1)
│   └── web/                    # Next.js belediye paneli (Faz 4)
├── services/
│   ├── api/                    # Fastify + TypeScript REST API
│   │   ├── src/
│   │   │   ├── config/         # Ortam değişkeni doğrulama (zod)
│   │   │   ├── modules/        # Dikey dilim (feature) modülleri
│   │   │   └── server.ts
│   │   └── Dockerfile
│   └── ai-service/             # FastAPI + ONNX Runtime
│       ├── app/
│       │   ├── api/            # analyze, models, health, RFC 7807 hatalar
│       │   ├── core/           # Ayarlar
│       │   ├── schemas/        # camelCase API sözleşmeleri
│       │   └── services/       # ONNX, ön/son işleme, overlap, skor
│       ├── models/             # Dağıtım ONNX ağırlığı + classes.json
│       ├── tests/              # sentetik görsellerle pytest
│       └── Dockerfile
├── ml-pipeline/                # Eğitim / export hattı
│   ├── configs/
│   └── src/
├── infra/
│   ├── init.sql                # PostGIS + H3 şeması
│   ├── docker/postgres/        # PostGIS + h3-pg imajı
│   └── scripts/                # Yedekleme, seed, bakım
├── docs/
│   ├── ARCHITECTURE.md
│   └── ROADMAP.md
├── docker-compose.yml
├── .env.example
└── package.json                # npm workspaces
```

---

## Hızlı Başlangıç

### Ön koşullar

- Node.js **>= 20.11** (LTS önerilir)
- Python **3.11 – 3.13** (AI servisi için; Docker imajı 3.12 kullanır)
- Docker Desktop (Compose v2)
- Git

### 1) Depoyu hazırlayın

```bash
git clone <REPO_URL>
cd yaya-alani-ihlal-platformu
cp .env.example .env
```

### 2) Tüm yığını Docker ile ayağa kaldırın

```bash
docker compose up -d --build
```

| Servis | Adres |
| --- | --- |
| API | http://localhost:3001/health |
| API dokümantasyonu (Faz 1) | http://localhost:3001/docs |
| AI Servisi | http://localhost:8001/health |
| AI hazırlık | http://localhost:8001/health/ready |
| AI model durumu | http://localhost:8001/v1/models |
| AI OpenAPI | http://localhost:8001/docs |
| PostgreSQL | `localhost:5432` (`yaya` / `yaya_dev_password`) |
| Web paneli (Faz 4) | http://localhost:3002 |

> **Port notu:** Host tarafında 3000 ve 8000 başka projelerle çakışabildiği için API **3001**, AI servisi **8001** portlarına map edilir. Konteyner içi portlar değişmez (3000 / 8000); `.env` içindeki `API_PORT` ve `AI_PORT` ile değiştirilebilir.

AI analizini denemek için:

```bash
curl http://localhost:8001/v1/models

curl -X POST http://localhost:8001/v1/analyze \
  -H "X-Request-ID: demo-1" \
  -F "image=@ornek.jpg;type=image/jpeg" \
  -F "includeMask=true"
```

ONNX ağırlığı yoksa yanıt `backend: "heuristic"` döner. Ayrıntılı sözleşme ve örnek yanıt: [`services/ai-service/README.md`](services/ai-service/README.md).

**Eğitilmiş model sınıfları (4):**

| Sınıf | Rapor karşılığı |
| --- | --- |
| `vehicle_on_walkway` | Kaldırım işgali (araç/motosiklet) |
| `street_furniture` | Kaldırım işgali (masa-sandalye) · Sabit engel |
| `construction_material` | Geçici engel (bariyer, koni, inşaat malzemesi) |
| `surface_defect` | Yüzey bozulması (çukur, çatlak, bozuk kaldırım) |

Yaya geçidi ihlali ayrı sınıf değildir: model `vehicle_on_crosswalk` etiketi üretmez. Yaya geçidi ayrı bir YOLO11n dedektörüyle (CDSet-3434, val mAP50 **0,993**; ikili saha testinde %87,3 yakalama / %0,8 yanlış alarm) bulunur; araç kutusu geçit bölgesiyle kaldırımdan daha çok örtüşürse AI servisi etiketi `vehicle_on_crosswalk`'a yükseltir (`class_id` model çıktısı olarak `0` kalır).

**Yüzey sınıflandırıcı yedeği:** Dedektör hiçbir engel bulamadığında, yalnızca deforme kaldırım/çukur içeren karelerin 0 tespit / otomatik ret ile kaybolmaması için Project Sidewalk `quantized_surface_problem_dinov2_tiny_onnx` modeli çalışır (`services/ai-service/models/surface_classifier.onnx`, merkez %70 kırpma). Olasılık `SURFACE_CLASSIFIER_THRESHOLD=0.96` üstündeyse merkez kırpma `surface_defect` bölgesi olarak skora girer; yedek kaynaklı tespitler **hiçbir zaman otomatik kabul edilmez**, en fazla `manual_review` üretir (merkez kırpma tüm maskeyi kapsayabildiği için zemin örtüşmesi yüksek çıkabilir). Project Sidewalk testinde dedektörün sıfır tespit verdiği 267 pozitifin %79,8'i, 139 negatifin %15,1'i eşiği geçer (yüksek olasılıklı "incorrect" kırpmaların bir kısmı görsel olarak hasarlı kaldırım içerir); saha regresyon setlerindeki sıfır tespitli negatiflerde en yüksek olasılık 0,925 olduğundan eşik 0,96 saha negatiflerinde tetiklenmez. Tam hat ölçümünde (100+100 Project Sidewalk) pozitiflerde `manual_review` %23 → %65, negatiflerde otomatik kabul %1 → %1 (fallback dışı tek örnek) kalır.

Kendi fotoğrafınla test etmek için panelde **AI Deneme** (`/sandbox`) sayfasını kullanabilirsin; yüklenen görseller saklanmaz ve ihbar oluşturmaz.

### 3) Yalnızca veritabanı ile çalışın

```bash
docker compose up -d postgres
# şemayı doğrula
docker compose exec postgres psql -U yaya -d yaya -c "\dt"
```

### 4) API'yi yerel olarak çalıştırın

```bash
npm install
npm run api:dev               # kök .env otomatik yüklenir
npm run api:test              # Vitest birim testleri
npm run api:test:integration  # Compose tabanlı uçtan uca testler
```

Migrasyonlar:

```bash
npm run migrate:up --workspace @yaya/api
```

### 5) Veritabanını sıfırlayın

```bash
npm run db:reset   # volume'u siler, init.sql yeniden çalışır
```

> **Not:** `infra/init.sql` yalnızca **boş bir volume** üzerinde çalışır. Şema değişiklikleri Faz 1'den itibaren sürümlü migrasyonlarla yönetilir (`services/api/migrations`, `node-pg-migrate`). API konteyneri açılışta `node-pg-migrate up` çalıştırır.

### 6) Mobil uygulamayı çalıştırın

```bash
npm run mobile:start        # Expo geliştirme sunucusu
npm run mobile:android      # Android emülatöründe aç
```

- Android emülatöründe API adresi otomatik olarak `http://10.0.2.2:3001` kullanılır.
- Fiziksel cihazda `.env` içinde `EXPO_PUBLIC_API_URL=http://<bilgisayar-LAN-IP>:3001` ayarlanmalıdır.
- Uygulama yalnızca **canlı kamera** ile çekim yapar; galeri erişimi yoktur.
- Çevrimdışıyken çekilen ihbarlar cihazda kuyruğa alınır ve bağlantı gelince idempotent olarak gönderilir.

### 7) Web panelini çalıştırın

```bash
npm run web:dev              # http://localhost:3002
npm run web:test             # oturum, H3 ve biçimlendirme testleri
```

- Geliştirmede `WEB_DEV_AUTH=true` iken **moderatör**, **belediye yöneticisi** ve **izleyici**
  demo kullanıcılarıyla giriş yapılır.
- Üretimde `WEB_SESSION_SECRET` tanımlayın ve `WEB_DEV_AUTH=false` yapın; kurumsal giriş için
  `SUPABASE_URL` + `SUPABASE_ANON_KEY` girin.
- Orijinal görseller yalnızca `moderator` ve `municipality_admin` rollerine açılır; diğer roller
  yalnızca anonimleştirilmiş kopyayı görür.
- MapLibre worker'ı `predev` / `prebuild` / `prestart` script'leriyle `public/` altına otomatik
  kopyalanır.
- **AI Deneme** (`/sandbox`): kendi fotoğrafını yükle, modelin tespit kutularını, ihlal skorunu ve
  kararını gör. Model kartı v3 doğrulama metriklerini, yüzey sınıflandırıcı yedeğini ve rapor kapsamını gösterir.

Ayrıntılar: [`apps/web/README.md`](apps/web/README.md).

### 8) Demo verisini yükleyin

```bash
npm run seed:istanbul --workspace @yaya/api -- --count 750
docker cp services/api/.storage/. yaya-api:/app/.storage/
```

Panel ve harita böylece 750 gerçekçi İstanbul ihbarıyla dolar (ilçe/mahalle dağılımı,
tür/zaman/skor çeşitliliği, inceleme kuyruğu ve denetim izleri). Görseller
`STORAGE_LOCAL_DIR` altına yazılır; Docker ortamında `docker cp` ile api konteynerine
aktarılır.

### 9) Entegrasyon testlerini çalıştırın

Yığın ayaktayken gerçek HTTP ve PostgreSQL üzerinden uçtan uca KVKK + karar
hattı testleri:

```bash
npm run api:test:integration
```

Kapsam: EXIF'li yükleme ve EXIF'siz anonim PNG, idempotency ve mükerrer
işareti, inceleme kuyruğu → manuel karar → denetim izi → `409`, AI kapalıyken
`503 ANONYMIZATION_FAILED`, saklama süresi temizliği. Testler oluşturdukları
kayıtları temizler. AI'ı geçici olarak durduran senaryo paylaşılan ortamlarda
`INTEGRATION_SKIP_DISRUPTIVE=1` ile atlanabilir. Ayrıntı:
[`services/api/README.md`](services/api/README.md).

---

## İhbar API'si (Faz 1)

Taban adres: `http://localhost:3001/v1`

| Uç | Açıklama |
| --- | --- |
| `POST /reports` | Yeni ihbar (multipart: `report` JSON + `image` dosyası) |
| `GET /reports` | Sayfalı liste — `status`, `violationType`, `from`/`to` (ISO-8601), `sort`, `minScore`, `maxScore`, `limit`, `offset` |
| `GET /reports/:id` | Tek ihbar, görselleriyle birlikte |
| `GET /reports/:id/images/:kind` | Görseli ikili olarak döndürür (`original`, `anonymized`, `thumbnail`) |
| `GET /meta` | İhlal türleri ve karar eşikleri |
| `GET /review-queue` | Manuel inceleme bandındaki ihbarlar (eşiklerle) |
| `POST /reports/:id/decision` | Manuel karar + değiştirilemez denetim izi |
| `GET /reports/:id/audit` | İhbara ait denetim kayıtları |
| `GET /settings` | Karar eşikleri + KVKK politikası (**yalnızca yönetici**, `x-actor-id`) |
| `PATCH /settings/thresholds` | Eşik güncelleme + `system_audit_log` yazımı |
| `PATCH /settings/privacy` | KVKK politikası güncelleme + denetim izi |
| `GET /settings/audit` | Sistem düzeyi ayar denetim kaydı |
| `GET /analytics/h3` | Sunucu tarafı H3 yoğunluğu — `resolution` (7/8/9), `range` (7d…all), `violationType`, `statusGroup` (approved/pending/rejected) |

```bash
curl -X POST http://localhost:3001/v1/reports \
  -F 'report={"clientReportId":"3f5d1f9e-6f9f-4b3f-9d3b-6d1f9a2c4b7e","violationType":"kaldirim_isgali","capturedAt":"2026-03-15T11:58:00.000Z","location":{"latitude":41.0082,"longitude":28.9784,"accuracyM":8.5}};type=application/json' \
  -F 'image=@ihbar.jpg;type=image/jpeg'
```

**Davranış sözleşmeleri**

- **Idempotency:** Aynı `clientReportId` tekrar gönderilirse yeni kayıt oluşmaz; `200` + `Idempotent-Replay: true` döner. Yeni kayıt `201` + `Location` başlığı ile döner.
- **Mükerrer görsel:** SHA-256 birebir eşleşmede `duplicateOf` ve `duplicateScore = 1` atanır. SHA-256 farklıysa 75 m / ±6 saat içindeki benzer ihbarlar `0.6·mesafe + 0.4·zaman` skoruyla değerlendirilir; `≥ 0.70` mükerrer sayılır.
- **Doğrulama:** `capturedAt` en fazla 5 dk gelecekte ve 180 günden yeni olmalı; GPS doğruluğu ≤ 150 m; görsel JPEG/PNG/WebP (sihirli baytlarla doğrulanır) ve ≤ 12 MB.
- **Hata zarfı:** RFC 7807 `application/problem+json` (`type`, `status`, `code`, `detail`, `traceId`, `errors`).
- **H3:** `h3_cell` PostgreSQL trigger'ı ile doldurulur; 64-bit taşmasını önlemek için API'de **string** olarak döner.

### AI skorlama hattı

Yeni ihbar `AI_ANALYSIS_ENABLED=true` iken AI servisine (`POST /v1/analyze`) gönderilir:

- AI `backend: "onnx"` döndürdüyse skor AI'dan gelir (`confidence_score`, `model_version`).
- Model yoksa (`backend: "heuristic"`) veya zaman aşımı/hata olursa **kural tabanlı**
  `shared/heuristic-score.ts` devreye girer; ihbar kaybolmaz, karar eşikleriyle sınıflanır.
- AI çıktısı her durumda `reports.ai_metadata` altında tanılama olarak saklanır ve
  inceleme ekranında gösterilir. `AI_ANALYSIS_REQUIRED=true` iken hata 503 ile reddedilir.

### Model doğrulama özeti (v3)

| Ölçüt | Doğrulama (val) | Gerçek dünya (Wikimedia) |
| --- | --- | --- |
| Genel | mAP50 0,670 · mAP50-95 0,422 · P 0,668 · R 0,639 | — |
| `vehicle_on_walkway` | mAP50 0,780 | tespit 8/10 · doğru sınıf 8/10 (kalan 2 aday alakasız görsel) |
| `street_furniture` (masa-sandalye) | mAP50 0,399 | tespit **12/12** · doğru sınıf **%100** |
| `construction_material` | mAP50 0,882 | — |
| `surface_defect` | mAP50 **0,618** (mAP50-95 0,336) | etiket yakalama 3/15 (%20) · skor medyanı 0,526 |

Tüm gerçek dünya negatif ölçümlerinde yanlış otomatik kabul **%0**'dır (araç 0/10, mobilya 0/7, yaya geçidi 0/12, yüzey 0/14, genel saha testi 0/25); kaldırım kanıtı olmayan yüksek skorlu tespitler `manual_review` bandına düşer. Eğitim verisi 16.976 train / 2.749 val / 491 test görsel, 59.946 etiketli kutu içerir. Metriklerin ayrıntısı ve yeniden üretim komutları: [`ml-pipeline/README.md`](ml-pipeline/README.md).

**Yüzey sınıflandırıcı yedeği ölçümü (DED-03):** Project Sidewalk testinde dedektör sıfır tespit verdiğinde 267 pozitifin **%79,8**'i, 139 negatifin **%15,1**'i 0,96 eşiğini geçer; saha regresyon setlerinin sıfır tespitli negatiflerinde maksimum olasılık 0,925 olduğundan yedek kanal saha negatiflerinde tetiklenmez. Sıfır tespitli tek deforme kaldırım fotoğrafı önce `auto_reject` (0,00) alırken artık `surface_defect` / skor 0,76 ile `manual_review`'a düşer. Tam hatta (100+100 Project Sidewalk) yedek kaynaklı tespitler otomatik kabul edilmediği için pozitiflerde `manual_review` %23 → %65, negatiflerde otomatik kabul %1 (fallback dışı tek örnek) → %1 kalır. Dedektör v4/v5 ince ayarları aynı Project Sidewalk kırpmalarını öğrenemedi (%0,2 pozitif tespit) ve üretimde v3 kaldı.

**Sınıf-duyarlı skorlama ve konum kanıtı:** Tüm tespitler `surface_defect` ise skor, kapsama yerine bozulmanın zemin (kaldırım∪yol) üzerindeki örtüşmesini kullanır (`0,65·güven + 0,20·zemin + 0,15·ağırlık`); `MIN_OVERLAP_FOR_AUTO_ACCEPT=0.15` güvenlik kapısı yüzeyde bu zemin örtüşmesine bakar. Araç/mobilya/inşaat tespitlerinde kanıt yürünebilir alan (kaldırım∪yaya geçidi) örtüşmesidir. Yüzey verisi Genova yol hasarı + Roboflow çukur + `keremberke/pothole-segmentation` + RDD2022 United_States (D00–D40) kaynaklarıyla genişletildi (yüzey kutuları 735 → 10.200 train / 2.042 val).

### Demo verisi (İstanbul)

```bash
npm run seed:istanbul --workspace @yaya/api -- --count 750
docker cp services/api/.storage/. yaya-api:/app/.storage/
```

750 (500–1000 arası seçilebilir) gerçekçi sentetik ihbar: 39 ilçe ağırlıklı dağılım,
mahalle/adres metni, tür/zaman/skor/durum çeşitliliği, manuel kararlar, denetim izleri,
AI değerlendirme kayıtları ve üretilmiş PNG görseller. Script idempotenttir (tekrar
çalıştırmak önceki seed kayıtlarını siler) ve `h3_cell`'i veritabanı trigger'ı ile üretir.



## Ortam Değişkenleri

Kök `.env.example` dosyası tüm servisler için tek referanstır. Her servis kendi dizininde ayrıca `.env.example` taşır.

| Değişken | Açıklama | Varsayılan |
| --- | --- | --- |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | Yerel veritabanı kimlik bilgileri | `yaya` / `yaya` / `yaya_dev_password` |
| `DATABASE_URL` | API'nin PostgreSQL bağlantı adresi (Supabase'e yönlendirilebilir) | — |
| `DATABASE_POOL_MAX` | PostgreSQL bağlantı havuzu üst sınırı | `10` |
| `MAX_UPLOAD_MB` | Tek görsel için üst boyut (MB) | `12` |
| `AI_SERVICE_URL` | API → AI servisi iç adresi | `http://localhost:8001` |
| `AI_ANALYSIS_ENABLED` | Yeni ihbarlar AI analiz servisine gitsin mi | `true` |
| `AI_ANALYSIS_REQUIRED` | AI analizi başarısızsa ihbar reddedilsin mi (`false` iken kural tabanlı skorla devam edilir) | `false` |
| `AI_ANALYSIS_TIMEOUT_MS` | AI istek zaman aşımı | `15000` |
| `CORS_ORIGINS` | Virgülle ayrılmış izinli origin listesi | `http://localhost:3002,http://localhost:8081` |
| `API_INTERNAL_URL` | Web panelinin sunucu tarafından bağlandığı API adresi | `http://localhost:3001` |
| `WEB_SESSION_SECRET` | Panel oturum çerezini imzalayan sır (üretimde zorunlu) | — |
| `WEB_DEV_AUTH` | Demo kullanıcı girişi (`true`/`false`) | geliştirmede açık |
| `NEXT_PUBLIC_MAP_STYLE_URL` | MapLibre stil URL'si (opsiyonel) | OSM raster |
| `API_PORT` / `AI_PORT` | Host port eşlemesi (konteyner içi 3000 / 8000) | `3001` / `8001` |
| `STORAGE_DRIVER` | `local` veya `supabase` | `local` |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Supabase Storage / Postgres entegrasyonu | — |
| `CONFIDENCE_THRESHOLD_AUTO_ACCEPT` | Otomatik kabul eşiği | `0.85` |
| `CONFIDENCE_THRESHOLD_MANUAL_REVIEW` | Manuel inceleme alt eşiği | `0.60` |
| `DETECTOR_MODEL_FILE` / `SEGMENTER_MODEL_FILE` | `MODEL_DIR` içindeki ONNX dosya adları | `detector.onnx` / `segmenter.onnx` |
| `SURFACE_CLASSIFIER_MODEL_FILE` | Yüzey sınıflandırıcı yedeği ONNX dosyası | `surface_classifier.onnx` |
| `SURFACE_CLASSIFIER_ENABLED` / `SURFACE_CLASSIFIER_THRESHOLD` | Yüzey yedeğini aç/kapat ve tetik eşiği | `true` / `0.96` |
| `SURFACE_CLASSIFIER_CROP_FRACTION` | Yüzey yedeğinin baktığı merkez kırpma oranı | `0.7` |
| `DETECTOR_OUTPUT_FORMAT` | Detektör çıktı sözleşmesi: `yolo` veya `detr` | `yolo` |
| `DETECTOR_INPUT_SIZE` / `SEGMENTER_INPUT_SIZE` | Kare model giriş boyutları | `640` / `512` |
| `ANALYSIS_MAX_DIMENSION` | Analiz öncesi görselin uzun kenar sınırı | `1024` |
| `SCORE_TEMPERATURE` | Temperature scaling; `1.0` = kalibrasyon yok | `1.0` |
| `ALLOW_HEURISTIC_FALLBACK` | Yalnızca development/test'te açıkça etkinleştirilebilen yedek hat | `false` |
| `WARMUP_ON_STARTUP` | Açılışta model ısınma çalıştırması | `true` |

> Supabase kullanılacaksa: PostGIS etkinleştirilmeli, `h3` eklentisi mevcut değilse `h3_cell` uygulama katmanında hesaplanmalıdır (bkz. `infra/README.md`).

---

## Veri Modeli

```mermaid
erDiagram
    APP_USER ||--o{ REPORTS : "bildirir"
    REPORTS ||--o{ REPORT_IMAGES : "içerir"
    REPORTS ||--o{ REPORT_EVALUATIONS : "AI sonucu"
    REPORTS ||--o{ REPORT_AUDIT_LOG : "iz kaydı"
    REPORTS }o--|| VIOLATION_TYPE_CATALOG : "türü"
    HOTSPOT_ANALYSES ||--o{ HOTSPOT_CELLS : "hücreler"
    REPORTS {
        uuid id PK
        uuid client_report_id UK
        violation_type violation_type
        report_status status
        decision_outcome decision
        numeric confidence_score
        timestamptz captured_at
        geometry location "Point,4326"
        bigint h3_cell "res 9"
        uuid duplicate_of FK
    }
    REPORT_IMAGES {
        uuid id PK
        uuid report_id FK
        bytea sha256 "mükerrer kontrol"
        boolean blur_applied "KVKK"
    }
```

Şema özeti:

- `reports` — ihbar ana kaydı; GPS (`geometry(Point,4326)`), zaman damgası, H3 hücresi, skor, karar, mükerrer işaretçisi.
- `report_images` — orijinal/anonimleştirilmiş görseller, SHA-256 ile mükerrer tespiti, bulanıklaştırma sayaçları.
- `report_evaluations` — model sürümü, tespit kutuları (JSONB), segmentasyon overlap oranı, gecikme.
- `report_audit_log` — KVKK ve denetim izi için durum geçişleri.
- `hotspot_analyses` / `hotspot_cells` — DBSCAN ve Getis-Ord Gi* çıktıları.
- `mv_h3_density` — H3 hücresi + ihlal türü bazlı yoğunluk materialized view'ı.
- `v_review_queue` — manuel inceleme bandındaki ihbarlar.

Tüm alanlar ve kısıtlar için [`infra/init.sql`](infra/init.sql).

---

## KVKK ve Gizlilik

- Mobil uygulama yalnızca **canlı kamera** çekimine izin verir; galeriden yükleme kapalıdır (bağlam doğruluğu + kötüye kullanım önleme).
- Yüz ve plaka bölgeleri AI servisinde **yayın öncesi** Gauss ile bulanıklaştırılır; orijinal görsel yalnızca yetkili moderasyon erişimine açıktır.
- EXIF konum/zaman bilgisi sunucuda ayrıştırılır, istemciden gelen GPS/zaman ile çapraz doğrulanır ve sonuç `reports.integrity` alanında saklanır; anonimleştirilmiş PNG EXIF taşımaz.
- Kişisel veri içermeyen türetilmiş kayıtlar (tespit kutuları, overlap oranı, H3 hücresi) analiz katmanına aktarılır.
- Saklama süresi `reports.retention_expires_at` ile tanımlıdır; süre sonunda görseller silinir, istatistiksel kayıt anonim kalır.
- Açık rıza metni sürümü `app_user.kvkk_consent_at` alanı ile izlenir.

---

## Yol Haritası

| Faz | Kapsam | Durum |
| --- | --- | --- |
| 0 | Monorepo iskeleti, README, .gitignore, docker-compose, PostGIS/H3 şeması | ✅ |
| 1 | Expo mobil iskeleti, kamera/GPS/zaman doğrulama, API iskeleti ve migrasyonlar | ✅ |
| 2 | AI servisi: ONNX Runtime, tespit/segmentasyon hattı, overlap, skor füzyonu, karar ve testler | ✅ 4 sınıflı YOLO11s dedektör (ONNX) + gerçek dünya ölçümü |
| 3 | KVKK anonimleştirme, mükerrer kontrol, karar hattı ve entegrasyon testleri | ✅ (PII modeli heuristic) |
| 4 | Next.js + MapLibre belediye paneli, inceleme kuyruğu | ✅ |
| 5 | Yönetici ayarları + sistem denetimi, AI skorlama hattı, sunucu tarafı H3 analitiği, İstanbul demo verisi | ✅ (DBSCAN / Gi* sıcak nokta analizi bekliyor) |
| 6 | Uçtan uca testler, CI/CD, gözlemlenebilirlik | ⏳ |
| 7 | Saha pilotu, doğruluk ölçümü, TÜBİTAK raporlama | ⏳ |

---

## Katkı ve Commit Kuralları

- Dal adlandırması: `feat/<kısa-ad>`, `fix/<kısa-ad>`, `chore/<kısa-ad>`
- [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`, `infra:`
- Her faz sonunda `git status` kontrolü + anlamlı commit + push
- Sırlar (`.env`, servis anahtarları), ham veri setleri ve eğitim ağırlıkları (`*.pt`) **asla** repoya girmez; dağıtım için dışa aktarılan ONNX ağırlığı `services/ai-service/models/` altında `classes.json` ile birlikte sürümlenir

Ayrıntılar: [`CONTRIBUTING.md`](CONTRIBUTING.md)
