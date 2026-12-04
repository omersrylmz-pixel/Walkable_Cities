# Sürüm Geçmişi

Bu dosya projedeki önemli değişiklikleri faz bazında özetler. Ayrıntılı geçmiş için `git log --oneline` kullanılabilir.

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
