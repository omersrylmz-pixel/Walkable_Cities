# ML Pipeline

Veri seti hazırlama, etiket dönüşümü/doğrulama, model eğitimi, değerlendirme ve ONNX export süreçleri.

> **Durum:** Gerçek veri setiyle YOLO11s dedektörü eğitildi ve ONNX'e aktarıldı
> (`services/ai-service/models/detector.onnx`). Kaldırım maskesi için Cityscapes
> ön eğitimli SegFormer kullanılıyor (`segmenter.onnx`). Ayrıntılar ve ölçülen
> metrikler aşağıda **Eğitilmiş Modeller** bölümündedir.

## Eğitilmiş Modeller

### Dedektör — çok sınıflı yaya alanı ihlalleri

| Özellik | Değer |
| --- | --- |
| Mimari | YOLO11s (Ultralytics, COCO ön eğitimli) |
| Veri seti | Kaggle illegal-parking + COCO 2017 mobilya + Genova yol hasarı + Roboflow çukur + trafik konisi + `keremberke/pothole-segmentation` + RDD2022 United_States (D00–D40) |
| Görsel / kutu | 16.976 görsel (train) / 2.749 (val) / 491 (test); train kutuları: araç 32.041, mobilya 17.573, inşaat 132, yüzey 10.200 (toplam 59.946) |
| Sınıflar | `vehicle_on_walkway`, `street_furniture`, `construction_material`, `surface_defect` |
| Eğitim | 25 epoch (v3, v2 ağırlıklarından ince ayar), imgsz 640, batch 16, RTX 4070 |
| Doğrulama (val) | mAP50 0,670 · mAP50-95 0,422 · precision 0,668 · recall 0,639 |

Sınıf bazlı doğrulama (val, 2.749 görsel / 8.721 kutu):

| Sınıf | Görsel | Kutu | Precision | Recall | mAP50 | mAP50-95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `vehicle_on_walkway` | 734 | 2.558 | 0,786 | 0,724 | **0,780** | 0,552 |
| `street_furniture` (masa/sandalye/bank/levha) | 1.413 | 4.084 | 0,574 | 0,375 | 0,399 | 0,244 |
| `construction_material` (koni/inşaat) | 8 | 37 | 0,696 | 0,865 | **0,882** | 0,556 |
| `surface_defect` (çukur/çatlak) | 1.944 | 2.042 | 0,618 | 0,592 | **0,618** | 0,336 |

> **v2 → v3 (yüzey verisi genişletmesi):** val mAP50 0,615 → **0,670**, mAP50-95 0,387 → **0,422**, recall 0,568 → **0,639**. En büyük kazanç `surface_defect`: mAP50 0,394 → **0,618**, mAP50-95 0,183 → **0,336** (val yüzey kutusu 378 → 2.042). Araç mAP50 0,774 → 0,780; `construction_material` 0,887 → 0,882 (val'de yalnızca 8 görsel / 37 kutu olduğu için dalgalanmaya açık); `street_furniture` 0,403 → 0,399 (COCO mobilya etiket gürültüsü sürüyor).


> **Neden v1'de araç mAP50 0,92 iken v2'de 0,77?** v1 doğrulaması yalnızca
> Kaggle park görsellerini içeriyordu. v2'de COCO sahnelerindeki araçlar da
> (13.251 train + 1.329 val kutu) etiketlendi. Bu, **kısmi etiketleme
> sorununu** giderdi: COCO mobilya görsellerindeki etiketsiz araçlar yüzünden
> model sokak sahnesindeki aracı "arka plan" sayıp bastırıyordu (gerçek dünya
> araç tespiti %87,5 → %0 düşmüştü). Düzeltmeden sonra gerçek dünyada araç
> tespiti **%100**. v2 doğrulama kümesi daha zor ve daha temsilîdir; bu yüzden
> mAP daha düşük görünür ama saha başarımı çok daha yüksektir.
>
> **Yorum:** Masa/sandalye sınıfı COCO mobilyalarından geldiği için tespit
> ediliyor; sokak bağlamındaki çeşitlilik sınırlı olduğundan mAP50 ~0,40.
> Yüzey bozulması örnek sayısı az olduğu için geliştirmeye açık zayıf sınıftır.
> Düşük güvenli tespitler otomatik onaya değil manuel incelemeye düşer.

Dedektör, ihlal odaklı karelerle eğitildiği için tespit güveni birincil
ihlal kanıtıdır (`SCORING_PROFILE=violation_detector`). Yaya geçidi ihlali
ayrı sınıf değildir: araç kutusu yaya geçidi maskesiyle kaldırımdan daha çok
örtüşüyorsa AI servisi etiketi `vehicle_on_crosswalk` (yaya geçidi ihlali)
seviyesine yükseltir.

### Segmenter — kaldırım maske

| Özellik | Değer |
| --- | --- |
| Mimari | `nvidia/segformer-b0-finetuned-cityscapes-1024-1024` |
| Eşleme | 19 Cityscapes sınıfı → 5 proje sınıfı |
| Giriş | `pixel_values` `[batch,3,H,W]`, 0–1 RGB (normalizasyon grafik içinde) |
| Çıkış | `logits` `[batch,5,H/4,W/4]` |

**Örtme (occlusion) düzeltmesi:** Cityscapes pikseli görünen yüzeye göre
etiketler; kaldırıma park etmiş araç kaldırım pikselini "car" olarak örter. Bu
yüzden engel pikselleri, çevresinde anlamlı kaldırım bağlamı varsa
(`sidewalk_ctx >= road_ctx` **ve** `sidewalk_ctx >= 0,12`) kaldırım sayılır.
Kaldırım da yol da yoksa (ör. kapalı otopark) engel kaldırım sayılmaz.

> **Bilinen sınır (alan farkı):** Cityscapes ile eğitilmiş segmenter, Batı dışı
> kaldırım/döşeme yüzeylerini zaman zaman "yol" olarak sınıflar. Bu nedenle
> skor füzyonunda segmenter konumu **sert bir kapı değildir**; ihlale özel
> dedektörde tespit güveni baskındır. Kaldırım segmenter'ını kendi verisiyle
> ince ayar yapmak yol haritasındadır.

### Yaya geçidi dedektörü — CDSet-3434 (zebra)

Cityscapes eşlemesindeki `crosswalk` kanalı ölüdür; yaya geçidi ayrı bir
modelle bulunur. CDSet-3434 kutu (bounding box) etiketli olduğu için model
YOLO11n **dedektörü** olarak eğitilir; geçit kutuları AI servisinde birleşik
dikdörtgen maskeye dönüştürülür.

| Özellik | Değer |
| --- | --- |
| Veri seti | `zzd0225/crosswalk-detection-dataset` (CDSet-3434, HF, Apache-2.0); yalnız `crosswalk` sınıfı |
| Görsel / kutu | 2.772 train / 308 val / 354 test; val 283 kutu |
| Mimari | YOLO11n (Ultralytics), tek sınıf `crosswalk` |
| Eğitim | 25 epoch (22'de erken durdu), imgsz 640, batch 32, RTX 4070 |
| Doğrulama (val) | mAP50 **0,993** · mAP50-95 **0,782** · precision 0,970 · recall 0,965 |
| Binary saha testi (`binary_testset_1770`, eşik 0,35) | 354 geçitli görselde yakalama **%87,3**; 1.416 geçitsiz görselde yanlış alarm **%0,8** |
| ONNX | `services/ai-service/models/crosswalk.onnx` (statik `[1,5,5376]`, 10,6 MB, opset 17) |

Eşik 0,25'te pozitif yakalama %87,6 iken yanlış alarm %1,4; 0,35'te yakalama
neredeyse aynı kalırken yanlış alarm %0,8'e düşer. AI servisi bu yüzden
`CROSSWALK_CONFIDENCE_THRESHOLD=0.35` kullanır.

```bash
# Veri setini hazırla (CDSet zip'ini indirip YOLO formatına indirger)
python tools/prepare_crosswalk_dataset.py
# Eğit
python -m src.train.train_detector --data data/processed/crosswalk/data.yaml \
  --model yolo11n.pt --epochs 25 --imgsz 640 --batch 32 --device 0 \
  --name crosswalk-v1 --patience 10
# Metrikleri yaz + statik ONNX export et
python tools/finalize_run.py --run runs/detect/crosswalk-v1 \
  --data data/processed/crosswalk/data.yaml \
  --onnx ../services/ai-service/models/crosswalk.onnx --imgsz 512 --static
```

Araç kutusunun yaya geçidi maskesiyle örtüşmesi `CROSSWALK_PROMOTE_OVERLAP`
(0,15) üstündeyse ve kaldırım örtüşmesinden büyükse etiket
`vehicle_on_crosswalk` (yaya geçidi ihlali) seviyesine yükseltilir.

## Görev Tanımı

| Görev | Model | Çıktı |
| --- | --- | --- |
| Nesne tespiti | YOLO26 (hız/denge), RF-DETR (doğruluk karşılaştırması) | Engel kutuları + sınıf + güven |
| Segmentasyon | Kaldırım (SegFormer-B0, Cityscapes 5 sınıf) | Yürünebilir alan maskesi |
| Yaya geçidi | YOLO11n dedektörü (CDSet-3434) → kutu maskesi | Geçit bölgesi; araç yükseltme kuralı |
| Yüzey yedeği | DINOv2 tiny ikili sınıflandırıcı (yalnızca dedektör tespiti yoksa, opsiyonel) | `surface_defect` bölgesi + olasılık |
| Örtüşme | Geometrik hesap (model değil) | `overlap_ratio`, `walkable_area_ratio` |
| Skor füzyonu | Kalibre edilmiş ağırlıklı birleşim | `confidence_score` (0–1) |

## Sınıf Şeması

```text
0 vehicle_on_walkway     # kaldırım üzerinde araç
1 street_furniture       # masa, sandalye, bank, çöp kutusu, levha
2 construction_material  # inşaat malzemesi, koni, moloz
3 surface_defect         # çukur, çatlak, kırık taş
-- segmentasyon sınıfları
0 background
1 sidewalk
2 crosswalk
3 road
4 obstacle
```

Yaya geçidi ihlali ayrı sınıf değildir; araç sınıfı + yaya geçidi maskesi
örtüşmesiyle kural tabanlı olarak `vehicle_on_crosswalk` etiketine yükseltilir.

Sınıf -> ihlal türü -> önem eşlemesi [`configs/label_map.yaml`](configs/label_map.yaml), AI servisi için JSON karşılığı [`configs/classes.example.json`](configs/classes.example.json) dosyasındadır.

### Veri seti kaynakları (`tools/build_multiclass_dataset.py`)

| Sınıf | Kaynaklar | Etiket biçimi |
| --- | --- | --- |
| `vehicle_on_walkway` | Kaggle `illegal-parking-detection` | YOLO kutu (mevcut temel set) |
| `street_furniture` | COCO 2017 (chair, dining table, bench, potted plant, traffic light, fire hydrant, stop sign, parking meter; sahnedeki araçlar da `vehicle_on_walkway` olarak) | COCO → YOLO kutu |
| `construction_material` | `Junhan0518/Traffic_Cone` | VOC XML → YOLO kutu |
| `surface_defect` | `STAM/genova-road-damage`, `Ryukijano/Pothole-detection-Yolov8`, `keremberke/pothole-segmentation`, RDD2022 United_States (D00–D40) | COCO / YOLO / VOC → YOLO kutu |
| `surface_defect` (kaldırım) | Project Sidewalk `sidewalk-validator-ai-dataset-surfaceproblem` (HF, rev `23f32c0758861db075146e861ddd447bb674fc23`) | `correct/` kırpmaları (640 px, etiket merkezli) → merkezde %30'luk zayıf kutu (`ps_*`, yalnız kare kırpmalar); `incorrect/` kırpmaları → boş etiketli zor negatif |

Project Sidewalk kırpmaları gerçek kaldırım yüzey sorunlarını (kabarmış/çökmüş parke taşı, çatlak, eksik taş) içerir; etiket noktası kırpmanın merkezinde olduğu için kutu-tabanlı dedektöre merkez kutulu zayıf etiketle eklenir. Merkez kutu %50'den %30'a daraltıldı: %50 kutu sağlam parkeyi de kapsadığı için pozitif/negatif ayrımı zorlaşıyor ve `surface_defect` olasılıkları düşük güvenli düzeye sıkışıyordu. Aynı dağılımdan insan oyuyla "sorun yok" denmiş kırpmalar arka plan olarak verilir ve temiz parke/kaldırımda yanlış pozitifi baskılar.

### Dedektör v4 / v5 denemeleri — sonuçsuz Project Sidewalk öğrenimi

Project Sidewalk kırpmalarını kutulu dedektöre öğretmek için iki ince ayar denendi; ikisi de üretimdeki **v3**'ün yerini almadı:

| Deneme | Tarif | Val mAP50 / mAP50-95 | PS test pozitif `surface_defect` | PS test negatif `surface_defect` |
| --- | --- | --- | --- | --- |
| v3 (üretim) | 25 epoch, önceki veri seti | **0,670 / 0,422** | %12,5 | %12,4 |
| v4 | v3'ten 5 epoch, %50 merkez kutu, lr0 0,002 | — | %2,4 | %2,7 |
| v5 (5. epoch) | v3'ten 10 epoch, AdamW, lr0 0,0005, `mosaic=1.0`, `close_mosaic=2`, %30 merkez kutu | 0,6596 / 0,4152 | %0,2 | %2,2 |
| v5 (7. epoch, `best.pt`) | aynı koşu, en iyi fitness | 0,6547 / 0,4156 | %0,2 | %2,0 |

v5 tamamlandı (10 epoch, 3'ü resume): en iyi epoch 7 (`best.pt`; val P 0,664 · R 0,624 · mAP50 0,655 · mAP50-95 0,416; sınıf bazında `surface_defect` mAP50 0,619 / mAP50-95 0,351). Ancak **Project Sidewalk testinde `surface_defect` tespit oranı %0,2'de kaldı**; ham skorlarda pozitiflerin medyanı 0,06, maksimumu 0,13 (eşik 0,25'in altında). Model zayıf merkez kutulu kırpmaları öğrenemedi ve val metrikleri v3'ün altında kaldı. Bu yüzden `services/ai-service/models/detector.onnx` **v3 olarak kaldı**; v4/v5 ağırlıkları yalnızca `runs/detect/` altında yerel kayıt olarak durur.

### Yüzey bozulması yedek sınıflandırıcısı (DINOv2 tiny)

Dedektör sıfır tespit verdiğinde yalnızca deforme kaldırım/çukur içeren kareleri kurtarmak için Project Sidewalk'ın kendi yüzey sınıflandırıcısı eklendi: `projectsidewalk/quantized_surface_problem_dinov2_tiny_onnx` (HF rev `abb3eacd9009245fd3301d01d14bdca37fb2ded1`, 24,6 MB kuantize ONNX). Girdi `pixel_values [1,3,224,224]`; ön işleme görselin **merkez %70 kırpması** → shortest edge 256 (bicubic) → center crop 224 → ImageNet normalizasyonu. Çıktı `logits [1,2]`; sınıf 0 ("correct" = bildirilen yüzey sorunu görselde var) softmax olasılığı kullanılır.

- **Tetik koşulu:** Yalnızca dedektör hiç tespit üretmezse çalışır; olasılık `SURFACE_CLASSIFIER_THRESHOLD=0.96` üstündeyse merkez kırpma `surface_defect` bölgesi olarak hatta girer.
- **Project Sidewalk test (tüm veri, dedektör sıfır tespit alt kümesi):** 267 pozitifin 213'ü (%79,8) eşiği geçer; 139 negatifin 21'i (%15,1) eşiği geçer (yüksek olasılıklı "incorrect" kırpmaların bir kısmı görsel olarak kırık/çökmüş kaldırım içeriyor — etiket gürültüsü). Merkez kırpma maskenin tamamına yakınını kapsayabildiği için yedek tespitlerde zemin örtüşmesi yüksek çıkabiliyor; bu yüzden **yedek kaynaklı tespitler otomatik kabul edilmez** (`_guard_surface_fallback_decision`, en fazla `manual_review`). Saha regresyon setlerinde sıfır tespitli negatiflerde maksimum olasılık 0,925 (yaya geçidi), 0,787 (mobilya), 0,506 (yüzey) olduğundan eşik 0,96 saha negatiflerinde tetiklenmez.
- **Tam Analyzer hattı (100 poz / 100 neg, eşik 0,96, guard açık):** Project Sidewalk pozitiflerinde `auto_accept` %1 (taban çizgisiyle aynı), `manual_review` %23 → %65, `surface_defect` %10 → %52; negatiflerde `auto_accept` %1 (fallback dışı `amsterdam_13368`), `manual_review` %39 → %44, `surface_defect` %19 → %24. Saha setlerinin tümünde (araç 10, mobilya 7, yaya geçidi 12, yüzey 14, yüzey-after 0 sıfır tespitli negatif) negatif otomatik kabul %0; yüzey pozitiflerinde `surface_defect` %20 → %40, `auto_accept` %6,7 (taban) olarak kaldı. Deforme kaldırım içeren kullanıcı fotoğrafı: 0,00 `auto_reject` → 0,76 `manual_review`.
- **Çıktı sözleşmesi:** `/v1/models` ve `modelVersion` içinde `surface_classifier@<hash>` rolü; `latency.surfaceClassifierMs` yalnızca fallback çalıştığında pozitif. Kanal `SURFACE_CLASSIFIER_ENABLED=false` veya dosya yoksa devre dışıdır.

## Akış

```text
1. Veri toplama        -> data/raw/ (git dışı)
2. Etiketleme          -> CVAT / Label Studio export (COCO + YOLO + maskeler)
3. Dönüştürme          -> src.datasets.coco_to_yolo
4. Doğrulama           -> src.datasets.validate_labels (JSON rapor)
5. Eğitim              -> src.train.train_detector (YOLO11s) / src.export.segmenter_to_onnx
6. Değerlendirme       -> src.evaluation.metrics (mAP50, mAP50-95, mIoU)
7. Kalibrasyon         -> güven skoru (temperature scaling / isotonic)
8. Export              -> src.export.to_onnx (opset 17+, ONNX Runtime doğrulama)
9. Kayıt               -> model adı + sürüm + metrik özeti
```

## Kurulum

```bash
cd ml-pipeline
python -m venv .venv
# Windows
.venv\Scripts\activate
# Linux/macOS
# source .venv/bin/activate

pip install -r requirements-dev.txt
```

`requirements.txt` yalnızca çekirdek yardımcıları (NumPy) kurar. Eğitim, veri seti hazırlama ve ONNX export için `requirements-train.txt` kullanılır:

```bash
# CUDA 12.4 tekerlekleri için önce torch
.venv\Scripts\python -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu124
.venv\Scripts\python -m pip install -r requirements-train.txt
.venv\Scripts\python -m pip install pytest  # testler için
```

## Eğitim ve Export Komutları

```bash
# 1) Ham YOLO veri setini proje şemasına indirge (tek sınıf)
python -m src.datasets.prepare_detection_dataset \
  --source data/raw/illegal-parking-detection/merged_ready \
  --output data/processed/sidewalk_parking \
  --override "car=0" --override "motorcycle=0"

# 2) Dedektörü eğit
python -m src.train.train_detector \
  --data data/processed/sidewalk_parking/data.yaml \
  --model yolo11s.pt --epochs 60 --imgsz 640 --batch 16 --device 0 \
  --workers 4 --patience 15 --name sidewalk-parking-v1

# 3) Eğitilen ağırlığı ONNX'e aktar
python -m src.export.to_onnx \
  --weights runs/detect/sidewalk-parking-v1/weights/best.pt \
  --output ../services/ai-service/models/detector.onnx \
  --imgsz 640 --opset 17 --dynamic --verify

# 4) Kaldırım segmenter'ını üret (Cityscapes -> 5 sınıf)
python -m src.export.segmenter_to_onnx \
  --model nvidia/segformer-b0-finetuned-cityscapes-1024-1024 \
  --output ../services/ai-service/models/segmenter.onnx \
  --imgsz 512 --opset 17

# 5) Servis adaptörüyle ONNX sözleşmesini doğrula (ai-service venv'i ile)
../services/ai-service/.venv/Scripts/python -m tools.verify_onnx_contract \
  --model ../services/ai-service/models/detector.onnx \
  --classes ../services/ai-service/models/classes.json \
  --images data/samples --output ../runs/verify
```

> Eğitim çıktıları (`runs/`, `data/`) git dışıdır; yalnızca son ONNX modeli ve
> `classes.json` repoda tutulur.

## Gerçek Dünya Doğruluk Ölçümü

Eğitim/doğrulama kümesi dışındaki gerçek fotoğraflarla (Wikimedia Commons)
yapılan ölçüm:

```bash
# Araç: kaldırımda park eden araçlar (Wikimedia Commons)
python tools/eval_world.py --positive "car parked on sidewalk" \
  --negative "cars driving street" --limit 10 \
  --expect-label vehicle_on_walkway --out runs/eval/vehicle_v2.json

# Masa/sandalye: kaldırıma konan kafe mobilyaları
python tools/eval_world.py --positive "cafe tables chairs on sidewalk" \
  --negative "empty street pavement" --limit 12 \
  --expect-label street_furniture --out runs/eval/furniture_v2.json
```

**Araç (10 pozitif / 10 negatif):**

| Ölçüt | Sonuç |
| --- | --- |
| Araç tespiti (recall) | **%100** — 10/10 kaldırım parkı bulundu |
| Doğru sınıf (`vehicle_on_walkway`) | **%100** |
| Yanlış otomatik kabul | **%0** |
| Manuel inceleme | %90 |

**Masa/sandalye (11 pozitif / 5 negatif):**

| Ölçüt | Sonuç |
| --- | --- |
| Mobilya tespiti (recall) | **%100** — 11/11 kafe masa-sandalyesi bulundu |
| Doğru sınıf (`street_furniture`) | **%100** |
| Yanlış otomatik kabul | **%0** |
| Yanlış alarm (negatifte kutu) | %33 (hiçbiri otomatik onaylanmıyor) |

**Yüzey bozulması ve yaya geçidi (gerçek negatiflerle, Openverse yedeği):**

```bash
# Negatif sorgularda Wikimedia aday vermezse Openverse API'si kullanılır
python tools/eval_world.py --positive "parked crosswalk" \
  --negative "cars driving on road" --expect-label vehicle_on_crosswalk \
  --limit 15 --delay 0.5 --out runs/eval/crosswalk_neg.json

python tools/eval_world.py --positive "damaged sidewalk" \
  --negative "clean sidewalk" --expect-label surface_defect \
  --limit 15 --delay 0.5 --out runs/eval/surface_neg.json
```

| Ölçüt | Yaya geçidi (14 poz / 15 neg) | Yüzey bozulması (11 poz / 15 neg) |
| --- | --- | --- |
| Negatif yanlış otomatik kabul | **%0** (max skor 0,899, manuel) | **%0** (max skor 0,718) |
| Pozitif etiket recall | %7,1 (1/14, `vehicle_on_crosswalk`) | %27,3 (3/11, `surface_defect`) |
| Tespit recall | %71,4 | %81,8 |
| Skor medyanı (poz / neg) | — | 0,607 / 0,318 |

**v3 ince ayarıyla yeniden ölçüm (aynı protokol; aday görseller arama sonuçlarına göre değişebilir):**

| Ölçüm | Sonuç |
| --- | --- |
| Araç (`vehicle_v3`) | Doğru sınıf 8/10 (kalan 2 aday alakasız: tabela/harita) · yanlış otomatik kabul **0/10** |
| Masa/sandalye (`furniture_v3`) | Tespit **12/12**, doğru sınıf **%100** · negatiflerde tespit %14,3 (önce %33) · yanlış otomatik kabul **0/7** |
| Yaya geçidi (`crosswalk_neg_v3`: 14 poz / 12 neg) | `vehicle_on_crosswalk` 1/14 · yanlış otomatik kabul **0/12** (max skor 0,895, manuel) |
| Yüzey (`surface_neg_v3`: 15 poz / 14 neg) | `surface_defect` etiket recall 3/15 (%20) · tespit recall %80 · yanlış otomatik kabul **0/14** (max 0,878); poz medyan 0,526 |
| Genel saha (`world2_v3`: 24 poz / 25 neg) | Negatif otomatik kabul **0/25** · pozitif otomatik kabul 1/24, manuel 23/24 |

Bozuk kaldırım pozitiflerinde (`surface_before` → v3): `surface_defect` yakalama 2/15 → **3/15** (%13,3 → %20); Woodstock 0,59 `auto_reject` → **0,77 `manual_review`** (`surface_defect`); "Snow and damaged sidewalk panel" 0,77 → **0,88 `auto_accept`**.

**Yorum:** Dedektör hem aracı hem masa/sandal/engeli güvenilir buluyor.
Ancak "kaldırımda mı, yolda mı" ayrımı Cityscapes tabanlı segmenter'ın alan
farkı (domain gap) nedeniyle hâlâ güvenilir değil; bu yüzden
`MIN_OVERLAP_FOR_AUTO_ACCEPT=0.15` kuralı devrede: kaldırım kanıtı yoksa
yüksek skor bile manual incelemeye düşer. Üretimde segmenter'ı kendi
(Türkiye) kaldırım verisiyle ince ayar yapmak yol haritasındadır.

> **Kısmi etiket düzeltmesi:** İlk 4 sınıflı modelde (v1) COCO mobilya
> görsellerindeki araçlar etiketsiz kaldığı için model aracı bastırıyordu
> (araç recall %0). COCO araç kutuları eklendikten sonra (v2) araç recall
> **%100**'e çıktı. Regresyonu yakalayan araç `tools/compare_models.py`'dir.

> **Kapsam:** Model artık 4 sınıf tanır; kaldırıma konan masa/sandalye
> (`street_furniture`), inşaat malzemesi (`construction_material`) ve yüzey
> bozulması (`surface_defect`) da tespit edilir. Bu sınıfların gerçek dünya
> başarımı aşağıda ayrıca ölçülmüştür.

## Uçtan Uca Doğrulama

```bash
# AI servisine tek görsel gönder (ham yanıt)
python tools/batch_analyze.py data/samples          # skor/karar özeti
python tools/mask_overlay.py <görsel> mask.jpg      # kaldırım maskesini gör
python tools/segment_diag.py <görsel>               # sınıf dağılımı

# API + web ayaktayken gerçek ihbar oluştur (anonim akış, e2e)
python tools/create_report.py data/samples/<görsel>.jpg
```

Dönen `trackingCode` (ör. `YY-XXXXXX`) ile panelde
`/reports/<id>` detay sayfası açılır; sayfada **Model arka ucu = onnx**,
model sürümü ve tespit etiketleri (güven yüzdeleriyle) görünür.

## COCO -> YOLO Dönüşümü

```bash
python -m src.datasets.coco_to_yolo \
  --annotations data/raw/annotations.json \
  --images data/raw/images \
  --output data/processed/detector \
  --class-map data/raw/class-map.json \
  --copy-images
```

`--class-map` verilmezse COCO kategorileri id sırasına göre kullanılır. Örnek eşleme:

```json
{
  "1": "vehicle_on_walkway",
  "2": "street_furniture",
  "3": "construction_material"
}
```

Çıktı:

```text
data/processed/detector/
├── images/                 # --copy-images verilirse
├── labels/*.txt            # class_id cx cy w h (normalize)
├── classes.txt
├── data.yaml               # Ultralytics uyumlu
└── conversion-report.json  # dönüşen/atlanan kutu, sınıf dağılımı
```

Kurallar:

- Kutular görsel sınırlarına kırpılır; 1 pikselden küçük kalanlar atlanır.
- `iscrowd=1` ve bilinmeyen kategori etiketleri rapora yazılarak atlanır.
- Etiketsiz görseller için boş `.txt` üretilir (`--skip-empty` ile kapatılabilir).
- Aynı dosya adı çakışmaları `_1`, `_2` sonekleriyle çözülür.

## Etiket Doğrulama

```bash
python -m src.datasets.validate_labels \
  --labels data/processed/detector/labels \
  --images data/processed/detector/images \
  --classes data/processed/detector/classes.txt \
  --report data/processed/detector/validation-report.json
```

Kontroller:

- Satır biçimi, sayısal alanlar, sınıf indeksi aralığı
- Normalize merkez/ boyut sınırları, görsel dışına taşan kutular
- Aynı görselde neredeyse aynı kutular (IoU > `--duplicate-iou`, varsayılan `0.95`)
- Görseli olmayan etiket (hata) ve etiketi olmayan görsel (uyarı)
- Boş etiket dosyaları, eksik sınıflar, sınıf dengesizliği

Rapor `ok`, `error_count`, `warning_count`, `class_distribution` ve `imbalance_ratio` alanlarını içerir. Hata varsa komut `1` ile çıkar; `--strict` uyarıları da başarısız sayar.

## Değerlendirme Metrikleri

```python
from src.evaluation.metrics import GroundTruth, Prediction, evaluate_detections

metrics = evaluate_detections(
    [
        GroundTruth("img1", 0, (0, 0, 10, 10)),
        GroundTruth("img1", 1, (20, 20, 30, 30)),
    ],
    [
        Prediction("img1", 0, (0, 0, 10, 10), 0.91),
        Prediction("img1", 1, (20, 20, 30, 30), 0.84),
    ],
)

print(metrics.map50, metrics.map50_95, metrics.precision, metrics.recall)
```

- Sınıf duyarlı greedy eşleştirme, skor azalan sırada.
- AP all-point interpolasyonu ile hesaplanır.
- `mAP50` ve `mAP50-95` yalnızca GT'si bulunan sınıflar üzerinden ortalanır.
- `precision` / `recall` / `f1`, en iyi F1 noktasında raporlanır.

Segmentasyon:

```python
from src.evaluation.metrics import evaluate_segmentation

result = evaluate_segmentation(pred_masks, gt_masks, num_classes=5)
print(result.mean_iou, result.per_class_iou, result.pixel_accuracy)
```

Varsayılan olarak arka plan (`0`) mIoU ortalamasına dahil edilmez; `include_background=True` ile eklenir.

## ONNX Export

```bash
python -m src.export.to_onnx \
  --weights runs/detect/train/weights/best.pt \
  --output ../services/ai-service/models/detector.onnx \
  --imgsz 640 --opset 17 --dynamic --verify
```

- `ultralytics` ve `onnxruntime` yalnızca bu komut çalışırken gerekir.
- `--verify` giriş/çıkış şekillerini ve sürüyü raporlar; `--no-run` ile yalnızca şekil kontrolü yapılır.
- AI servisi girişi `[1, 3, S, S]` float32 RGB (0–1) bekler. YOLO export'u bu sözleşmeye uyar; DETR için `DETECTOR_OUTPUT_FORMAT=detr` ayarlanmalıdır.

## Testler

```bash
cd ml-pipeline
python -m pytest
```

Kapsam: dönüşüm/ kırpma / atlama kuralları, sınıf eşlemesi, etiket doğrulama hataları, AP/mAP hesapları, segmentasyon karmaşıklık matrisi ve mIoU. Testler veri seti veya ağırlık gerektirmez.

## Model Sürümleme

`<görev>-<mimari>-<veri_sürümü>-<tarih>` biçimi:

```text
detector-yolo26s-v1.2-2026-12-01.onnx
detector-rfdetr-base-v1.2-2026-12-01.onnx
segmenter-segformer-b2-v1.0-2026-11-20.onnx
```

Sürüm bilgisi `report_evaluations.detector_version` / `segmenter_version` alanlarına yazılır; böylece her kararın hangi modelle üretildiği izlenebilir.

## Değerlendirme İlkeleri

- Test seti eğitimden **coğrafi olarak ayrık** tutulur (aynı sokak görüntüleri sızmasın).
- Sınıf bazlı precision/recall raporlanır; düşük frekanslı sınıflar için ayrı eşik önerilir.
- Overlap hesabı için segmentasyon maskesi kalitesi (mIoU) ayrıca raporlanır.
- Karar eşikleri (`0.85` / `0.60`) test setinde precision-recall eğrisi ile doğrulanır.

## Dizin Yapısı

```text
ml-pipeline/
├── configs/
│   ├── label_map.yaml
│   └── classes.example.json
├── data/                     # git dışı (raw/interim/processed)
├── src/
│   ├── datasets/
│   │   ├── coco_to_yolo.py
│   │   └── validate_labels.py
│   ├── evaluation/
│   │   └── metrics.py
│   └── export/
│       └── to_onnx.py
├── tests/
├── requirements.txt
└── requirements-dev.txt
```

> Ağırlıklar ve veri setleri repoya girmez. Çıktılar nesne depolamada (S3/Supabase Storage) veya yerel `models/` dizininde tutulur.
