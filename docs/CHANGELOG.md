# Sürüm Geçmişi

Bu dosya projedeki önemli değişiklikleri faz bazında özetler. Ayrıntılı geçmiş için `git log --oneline` kullanılabilir.

## Koşullu DINOv2 Yüzey Sınıflandırıcı Yedeği ve Dedektör v4/v5 Denemeleri (2026-12-21 – 2026-12-23)

- **Dedektör v4/v5 (olumsuz):** Project Sidewalk kırpmalarını kutu dedektörüne öğretmek için v4 (5 epoch, %50 merkez kutu, lr0 0,002) ve v5 (10 epoch, AdamW, lr0 0,0005, %30 merkez kutu, mosaic 1.0) denendi. v5 en iyi epoch 7 (`best.pt`): val P 0,664 · R 0,624 · mAP50 0,655 · mAP50-95 0,416; sınıf bazında yüzey mAP50 0,619 / mAP50-95 0,351. Ancak Project Sidewalk testinde `surface_defect` tespiti pozitiflerde %0,2, negatiflerde %2,0 kaldı (v3: %12,5 / %12,4) ve genel val v3'ün (0,670 / 0,422) altında. **Üretim dedektörü v3'te kaldı** (`detector.onnx` sha `f9537880bb60`).
- **Yüzey sınıflandırıcı yedeği:** Project Sidewalk `quantized_surface_problem_dinov2_tiny_onnx` (HF rev `abb3eacd9009245fd3301d01d14bdca37fb2ded1`, 24,6 MB kuantize ONNX) `services/ai-service/models/surface_classifier.onnx` (sha `70d711b9d239`) olarak eklendi. Yalnızca dedektör hiç tespit vermediğinde çalışır; merkez %70 kırpma → shortest edge 256 (bicubic) → center crop 224 → ImageNet normalizasyonu; sınıf 0 ("correct" = yüzey sorunu var) olasılığı `SURFACE_CLASSIFIER_THRESHOLD=0.96` üstündeyse merkez kırpma `surface_defect` bölgesi olarak hatta girer. Yeni ayarlar: `SURFACE_CLASSIFIER_MODEL_FILE`, `SURFACE_CLASSIFIER_ENABLED`, `SURFACE_CLASSIFIER_INPUT_SIZE=224`, `SURFACE_CLASSIFIER_RESIZE_SHORT_EDGE=256`, `SURFACE_CLASSIFIER_CROP_FRACTION=0.7`; `docker-compose.yml` ve `.env.example` güncellendi.
- **Sözleşme:** Model kayıt defterine `surface_classifier` rolü eklendi; `model_version` artık `detector@f9537880bb60+segmenter@6c0b179a3311+crosswalk@08794fee4dbc+surface_classifier@70d711b9d239`; yanıtta `latency.surfaceClassifierMs` (varsayılan 0.0). API `AnalysisClient` Zod şeması `crosswalk` ve `surface_classifier` rollerini kabul edecek şekilde düzeltildi (önceki şema yalnızca `detector`/`segmenter` tanıyordu ve crosswalk rolüyle parse hatası üretiyordu).
- **Kalibrasyon:** Project Sidewalk testinde v3'ün sıfır tespit verdiği kırpmalar (267 pozitif / 139 negatif): eşik 0,96'da pozitif tetik %79,8 (213/267), negatif tetik %15,1 (21/139); yüksek olasılıklı "incorrect" kırpmaların birçoğu görsel olarak hasarlı/çökmüş kaldırım içeriyor (etiket gürültüsü). Saha regresyon setlerinin sıfır tespitli negatiflerinde maksimum olasılık: mobilya 0,787, yaya geçidi 0,925, yüzey 0,506 → eşik 0,96 saha negatiflerinde tetiklenmez.
- **Otomatik kabul güvenlik kapısı:** Tam Analyzer hattı ölçümünde (100+100 Project Sidewalk) eşik 0,96'da 5 negatif fallback tetiklendi ve biri (`sea_144442`, olasılık 0,9942, zemin örtüşmesi 0,31) skor 0,8663 ile `auto_accept` oldu. Eşiği yükseltmek kullanıcı fotoğrafını (0,9846) de eleyeceği için bunun yerine yedek kaynaklı tespitler karar kapısında otomatik kabulden alıkonuldu (`_guard_surface_fallback_decision`; en fazla `manual_review`). Sonuç: Project Sidewalk pozitiflerinde `auto_accept` %1 (taban), `manual_review` %23 → %65, `surface_defect` %10 → %52; negatiflerde `auto_accept` %1 (fallback dışı `amsterdam_13368`), `manual_review` %39 → %44; saha negatiflerinin tümünde otomatik kabul %0; yüzey pozitiflerinde `surface_defect` %20 → %40, `auto_accept` %6,7 (taban) korundu.
- **Kullanıcı fotoğrafı (deforme kaldırım, 999×690):** önce 0 tespit / `auto_reject` (skor 0.00); sonra `surface_defect` (olasılık 0,9846, kutu {x:149,y:103,w:700,h:483}, skor 0,7625) → **`manual_review`**; toplam gecikme ~2,69 s (sınıflandırıcı 433 ms, yalnızca sıfır tespitte çalışır).
- **Panel `/sandbox`:** Model kayıt defterine DED-03 "DINOv2 tiny · yüzey sınıflandırıcı yedeği" satırı (pozitif tetik %79,8 · negatif tetik %15,1 · eşik 0,96 · saha neg. maks. 0,925 · 224² · 24,6 MB) eklendi; akış adımı ve `latency.surfaceClassifierMs` tipi güncellendi; rapor kapsamı 5 ihlal türünü korur.
- **Belgeler:** Kök README (durum, fallback paragrafı, sandbox metni, ortam değişkenleri tablosu), `ml-pipeline/README.md` (v4/v5 tablosu + DINOv2 fallback bölümü), `services/ai-service/README.md`, `apps/web/README.md` güncellendi.
- **Testler:** AI servisi **87 pytest**, API `analysis-client` 2 vitest + `tsc --noEmit`, web typecheck + 34 vitest.

## Web Paneli — Mühendislik İş İstasyonu Tasarım Yenilemesi (2026-12-20)

- **Tasarım sistemi:** Nötr açık gri tuval, koyu mürekkep kenar çubuğu ve tek amber vurgu; turkuaz/sky tonları, gradyanlar, parlak gölgeler ve dağıtılmış yuvarlak kartlar kaldırıldı. `--radius: 0.25rem`, `rounded-[3px]` yüzeyler, Cascadia Mono/Consolas yığını, `.tech-label`, `.data-table`/`.numeric`, `.kbd`, `.panel-canvas`, `.brand-canvas`/`.brand-grid` yardımcı sınıfları eklendi.
- **Ortak bileşenler:** `Card` ince çerçeve + alt çizgili kompakt başlık; `Badge` kare ve 10 px büyük harf; `Button` 32/36 px; ikonsuz `StatCard` (sol 2 px ton şeridi); `PageHeader` 22 px başlık + mono kicker; `EmptyState` "KAYIT YOK" kicker; `ApiErrorPanel` sol amber şerit; `Pagination` mono özet. Tablolarda rozet kalabalığı yerine `StatusMark`/`WorkflowMark` (küçük kare işaret + metin).
- **Kabuk:** 15 rem koyu kenar çubuğu (tek satır menü, sol amber aktif çizgi, mono `01..06` sıra no, `OTURUM ROLÜ` + `PLATFORM v0.4.0`); 48 px yapışkan düz üst çubuk (`SİSTEM /` kırıntısı, arama + `⏎` kısayolu, kare monogram). Giriş sayfası koyu ızgara panelli marka alanı (mono spec tablosu) + sağda düz form. `next.config.ts` içinde `devIndicators: false` ile geliştirme rozeti kenar çubuğu alt bilgisini kapatmaz.
- **Sayfa düzenleri:** Panelde tek çerçevede 4 hücreli KPI şeridi, son 5 ihbar tablosu, karar eşikleri ve tür dağılımı; İnceleme kuyruğunda kart gridi yerine skor barlı yoğun iş listesi tablosu ve ince filtre çubuğu; İhbarlarda düz filtre paneli + yoğun tablo (CSV başlıkta); ihbar/inceleme detaylarında yapışkan görsel paneli + sağda tek dosya kartı (`dl` satırları) + vatandaş zaman çizelgesi ve denetim tablosu; AI Deneme'de model kayıt defteri, girdi/sonuç konsolu ve 5/5 rapor kapsamı tablosu.
- **Harita:** İnce GIS araç çubuğu (çözünürlük, zaman aralığı, durum, ihlal türü), 70vh harita, segmented `Noktalar`/`H3 yoğunluk` geçişi, nötr çelik→amber→mürekkep küme renkleri, altta tek çerçeveli `Mekânsal özet` (H3 sayıları + en yoğun alanlar).
- **Ayarlar:** İkonsuz kompakt `Karar eşikleri` ve `KVKK ve saklama` kartları, mono inputlar, düz onay kutusu, sol şeritli durum mesajları ve denetim tablosu.
- **Doğrulama:** `tsc --noEmit` + 34 vitest geçti; canlı QA `panel-shot.mjs` ile tüm sayfalar ve detay rotaları, `diag-upload.mjs` ile `/sandbox` yükleme akışı (`POST /api/ai/analyze` → 200) doğrulandı. Yerel API konteyneri güncel kaynakla yeniden derlendi; liste yanıtlarında takip kodu/iş akışı durumu görünür.

## Dedektör v3 — Yüzey Bozulması İnce Ayarı (2026-12-19)

- **Eğitim:** `yaya-multiclass-v3`, v2 ağırlıklarından 25 epoch ince ayar (16.976 train / 2.749 val görsel, 59.946 etiketli kutu; yüzey kutuları 735 → **10.200**). İlk deneme 12 epoch sonrası dışarıdan sonlandırıldı (traceback yok); `last.pt`'den 13 → 25. epoch olarak resume edildi, temiz tamamlandı.
- **Doğrulama (val):** mAP50 **0,670** (v2 0,615) · mAP50-95 **0,422** (0,387) · P 0,668 · R **0,639** (0,568). Sınıf bazlı mAP50 / mAP50-95: araç 0,780 / 0,552 · mobilya 0,399 / 0,244 · inşaat 0,882 / 0,556 · **yüzey 0,618 / 0,336** (v2: 0,394 / 0,183).
- **Yayın:** dinamik ONNX (37,8 MB) `services/ai-service/models/detector.onnx` ile değiştirildi; AI servisi yeniden derlendi, `/v1/models` detector sürümü `f9537880bb60`.
- **Saha yeniden ölçümü:** negatif otomatik kabul tüm setlerde **%0** (araç 0/10, mobilya 0/7, yaya geçidi 0/12, yüzey 0/14, genel saha 0/25). Mobilya tespiti 12/12 (%100), negatiflerde yanlış tespit %33 → %14,3. Bozuk kaldırım pozitiflerinde `surface_defect` yakalama %13,3 → %20; Woodstock 0,59 `auto_reject` → **0,77 `manual_review`**; "Snow and damaged sidewalk panel" 0,77 → **0,88 `auto_accept`**.
- **Gözlem:** Gerçek dünya yüzey etiket yakalaması (%20) hâlâ sınırlı; model bozuk kaldırımı çoğunlukla araç/mobilya olarak etiketliyor ya da düşük skorla reddediyor. `MIN_OVERLAP_FOR_AUTO_ACCEPT=0.15` kapısı yanlış otomatik kabulü engelliyor.
- **Panel `/sandbox`:** dedektör kartı v3 metrikleriyle güncellendi (mAP50 0,670 · mAP50-95 0,422 · P 0,668 · R 0,639; 16.976 görsel / 59.946 kutu; yüzey mAP50-95 0,183 → 0,336).
- Testler: web typecheck + 34 vitest geçti.

## Yaya Geçidi Dedektörü ve Sınıf-Duyarlı Yüzey Skorlaması (2026-12-18 – 2026-12-19)

- **Yaya geçidi modeli (`crosswalk-v1`):** CDSet-3434 ile YOLO11n dedektörü eğitildi; val (308 görsel / 283 kutu) mAP50 **0,993**, mAP50-95 **0,782**, P 0,970, R 0,965. `binary_testset_1770` (354 pozitif / 1.416 negatif) üzerinde eşik 0,35 ile pozitif yakalama **%87,3**, yanlış alarm **%0,8** (eşik 0,25: %87,6 / %1,4).
- AI servisine üçüncü model rolü `crosswalk` eklendi (`OnnxCrosswalkDetector`; `CROSSWALK_MODEL_FILE`, `CROSSWALK_INPUT_SIZE=512`, `CROSSWALK_CONFIDENCE_THRESHOLD=0.35`); geçit kutuları birleşik maskeye çevrilip kaldırım/yol maskesinden çıkarılır, `walkable = sidewalk ∪ crosswalk`. Statik ONNX `[1,5,5376]` (`crosswalk.onnx`, 10,6 MB).
- Araç yükseltme kuralı: `CROSSWALK_PROMOTE_OVERLAP` 0,30 → 0,15; `docker-compose.yml`'e crosswalk ortam değişkenleri eklendi. Saha testinde yaya geçidine taşan park aracı `vehicle_on_crosswalk` etiketiyle skor **0,90** ve `auto_accept` oldu (önce: `vehicle_on_walkway`, 0,83, `manual_review`).
- **Sınıf-duyarlı skorlama:** Tüm tespitler `surface_defect` ise `0,65·güven + 0,20·zemin (kaldırım∪yol) örtüşmesi + 0,15·ağırlık`; `MIN_OVERLAP_FOR_AUTO_ACCEPT=0.15` kapısı yüzeyde zemin örtüşmesine, diğer sınıflarda yürünebilir alan örtüşmesine bakar (gerekçe metni "yüzey (kaldırım/yol) örtüşmesi").
- **Yüzey verisi genişletildi:** `build_multiclass_dataset.py`'ye `keremberke/pothole-segmentation` (COCO) ve RDD2022 United_States (VOC XML, D00–D40) kaynakları eklendi. `yaya_multiclass`: 16.976 train / 2.749 val / 491 test görsel; train kutuları araç 32.041, mobilya 17.573, inşaat 132, yüzey **10.200** (toplam 59.946); val yüzey 2.042.
- Saha (Wikimedia) önce/sonra: bozuk kaldırım pozitiflerinde `surface_defect` tespiti 2/15 (%13,3) korundu, ancak Woodstock (bozuk kaldırım) vakası `auto_reject` → `manual_review` (skor 0,59 → 0,73); pozitif skor medyanı 0,427 → 0,539. Yaya geçidi pozitiflerinde `vehicle_on_crosswalk` **1/14** (önce 0/14), `crosswalkRatio>0` 0/14 → 5/14.
- **Gerçek negatif saha ölçümü (Openverse yedeği):** `eval_world.py` negatif sorgularda Wikimedia Commons aday bulamazsa Openverse API'sine düşer. Yaya geçidi (`crosswalk_neg`: 14 poz / 15 neg) negatif otomatik kabul **%0** (max skor 0,899, manuel inceleme), `vehicle_on_crosswalk` pozitif yakalama 1/14 (%7,1); yüzey bozulması (`surface_neg`: 11 poz / 15 neg) negatif otomatik kabul **%0** (max skor 0,718), `surface_defect` etiket recall %27,3 (3/11), tespit recall %81,8, skor medyanı poz 0,607 / neg 0,318.
- Panel `/sandbox`: yaya geçidi dedektörü metrik kartı (mAP, binary test) ve güncellenmiş veri kaynağı açıklamaları; rapor kapsamı kartları.
- Testler: AI servisi **77 pytest**, web 34 vitest. Yüzey bozulması v3 ince ayarı başlatıldı.

## Çok Sınıflı Dedektör v2 ve Model Testi (2026-12-12 – 2026-12-18)

- 4 sınıflı YOLO11s dedektör ONNX olarak yayında: `vehicle_on_walkway`, `street_furniture` (masa-sandalye dahil), `construction_material`, `surface_defect`.
- Yaya geçidi ihlali ayrı sınıf değil: araç kutusu yaya geçidi maskesiyle kaldırımdan daha çok örtüşürse etiket `vehicle_on_crosswalk`'a yükseltilir (`class_id` 0 kalır).
- Sınıf duyarlı NMS (üst üste masa + sandalye ikisi de kalır); `container_obstacle` şeması kaldırıldı, sabit engel `street_furniture` ile temsil ediliyor.
- **Kısmi etiket düzeltmesi:** COCO mobilya görsellerinde etiketsiz araçlar modelin aracı bastırmasına yol açtı (gerçek dünya araç recall %87,5 → %0). COCO araç kutuları `vehicle_on_walkway` olarak eklendi (13.251 train + 1.329 val kutu); v2 ince ayarı (25 epoch) sonrası araç recall **%100**, masa/sandalye recall **%100**, yanlış otomatik kabul **%0**.
- Doğrulama (val): mAP50 0,615 · mAP50-95 0,387 · precision 0,683 · recall 0,568 (12.813 train / 2.023 val görsel, 50.481 etiketli kutu).
- Panel **AI Deneme** (`/sandbox`) sayfası: v2 metrik kartı, rapor kapsamı, 4 sınıf etiketleri, istemci tarafı yükleme doğrulaması (JPEG/PNG/WebP, ≤12 MB) ve "Temizle" aksiyonu.
- Mobil ihlal türü açıklamaları 4 sınıflı model kapsamıyla hizalandı.
- QA / ML araçları: `tools/add_coco_vehicles.py`, `tools/compare_models.py`, `tools/finalize_run.py`, `tools/eval_world.py`; `apps/web/scripts/panel-shot.mjs`, `diag-upload.mjs`, `mobile-shot.mjs`.
- Testler: AI servisi 67 pytest, web 34 vitest.

## Faz 5 — Mekânsal Analiz ve Yönetici Ayarları (2026-11-24 – 2026-11-30)

- Sunucu tarafında H3 (7/8/9 çözünürlük) agregasyonu, tür/zaman filtreleri ve sıcak nokta analitiği.
- Rol korumalı yönetici ayarları: karar eşikleri, KVKK ayarları ve sistem denetim izi.
- AI skorlama hattı; gerçek model ağırlıkları yokken deterministik kural tabanlı yedek skor.
- İstanbul demo verisi için idempotent seed script'i.
- Vatandaş takip kodu, iş akışı aksiyonları ve vatandaş zaman çizelgesi.
- Web panelinde takip kodu ve iş akışı durumu filtreleri; ilgili testler.

## Faz 4 — Belediye Paneli (2026-11-23 – 2026-11-24)

- Next.js tabanlı belediye paneli: kimlik doğrulama, inceleme kuyruğu ve H3 haritası.
- Panel kullanıcı seed'leri ve `viewer` rolü.
- Filtreye duyarlı CSV dışa aktarma.

## Faz 3 — KVKK, Mükerrer Kontrol ve Karar Hattı (2026-11-22 – 2026-11-23)

- Yüz/plaka anonimleştirme ve EXIF bütünlük kontrolleri.
- Üç aşamalı karar servisi (`auto_accept` / `manual_review` / `auto_reject`), inceleme kuyruğu ve denetim izi.
- Süresi dolan görseller için saklama/temizleme işi.
- Compose tabanlı KVKK ve karar entegrasyon testleri.

## Faz 2 — Yapay Zekâ Servisi (2026-11-21)

- ONNX Runtime tabanlı çıkarım hattı ve `/analyze` API'si.
- Nesne tespiti + segmentasyon kesişimi (overlap/IoU) ve güven skoru üretimi.
- Veri seti dönüştürme, doğrulama ve metrik hesaplama araçları (`ml-pipeline`).

## Faz 1 — Mobil İskelet ve İhbar Toplama (2026-11-20 – 2026-11-21)

- Expo tabanlı vatandaş uygulaması: kamera, GPS ve zaman damgası.
- Çevrimdışı kuyruk, otomatik gönderim ve toplu yeniden deneme.
- İhbar alma API'si: idempotency ve mükerrer kayıt tespiti.

## Faz 0 — Proje İskeleti ve Altyapı (2026-11-19)

- npm workspaces monorepo yapısı.
- PostgreSQL + PostGIS + h3-pg içeren Docker Compose yığını ve `infra/init.sql` şeması.
- Fastify API ve FastAPI AI servisi iskeletleri, sağlık uçları.
- README, mimari ve yol haritası dokümanları.
# 2026-12-25

## Güvenlik

- Heuristic AI fallback varsayılan olarak kapatıldı.
- Fallback yalnızca development/test ortamlarında açıkça etkinleştirilebilir; production yapılandırması bunu reddeder.
- Model yokluğunda readiness artık `503` döner; heuristic analizlerde otomatik kabul guard'ı uygulanır.
