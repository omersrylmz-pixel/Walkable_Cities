# Sürüm Geçmişi

Bu dosya projedeki önemli değişiklikleri faz bazında özetler. Ayrıntılı geçmiş için `git log --oneline` kullanılabilir.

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
