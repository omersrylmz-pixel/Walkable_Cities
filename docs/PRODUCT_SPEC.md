# Ürün Spesifikasyonu — Yaya (çalışma adı)

> **Sürüm:** 0.1 (taslak)  
> **Tarih:** 28 Kasım 2026  
> **Durum:** Onay bekliyor — bu doküman onaylanmadan ürün kodu yazılmayacak.  
> **Kapsam:** Vatandaş mobil deneyimi (ürünün merkezi) + belediye arka ofisi.  
> **İlgili dokümanlar:** [Wireframe'ler](./WIREFRAMES.md), [Mimari](./ARCHITECTURE.md), [Yol Haritası](./ROADMAP.md)

---

## 1. Tek cümlelik ürün tanımı

**Yaya**, vatandaşın sokakta gördüğü yaya alanı ihlalini yaklaşık 30 saniyede fotoğrafla bildirmesini, belediyenin de bu ihbarı triyajdan saha çözümüne kadar şeffaf biçimde takip etmesini sağlayan **mobil öncelikli** bir platformdur.

- **Mobil = ürün.** Vatandaşın gördüğü, kullandığı ve tekrar açtığı yer.
- **Panel = arka ofis.** Belediye personelinin triyaj, atama, saha ve çözüm işleri.
- **AI = görünmez yardımcı.** Vatandaşa "yapay zekâ" diye satılmaz; doğru kategoriye ve doğru ekibe ulaşmayı kolaylaştırır.

---

## 2. Neden şimdi?

Türkiye'de yaya alanı ihlalleri ağırlıklı olarak **153 çağrı merkezi, dilekçe veya genel talep formları** üzerinden bildiriliyor. Bu kanallarda:

- Fotoğraf + konum + zaman tek pakette toplanmıyor,
- vatandaş ihbarın hangi birime gittiğini bilmiyor,
- "ne oldu?" sorusunun cevabı çoğu zaman yok,
- aynı sokak için onlarca mükerrer kayıt oluşuyor,
- sahadaki çözüm görsel olarak doğrulanamıyor.

Yurt dışındaki muadillerin ortak deseni nettir:

| Ürün | Ülke | Bizim için ders |
| --- | --- | --- |
| **FixMyStreet** | İngiltere | Konum + kategori ile tek kapı; mükerrer önerisi; kamuya açık harita |
| **Züri wie neu** | İsviçre | 1 iş günü atama, 5 iş günü yanıt; SLA ürünün parçası |
| **SeeClickFix** | ABD | Durum takibi, mahalle aboneliği, anonim seçenek |
| **Snap Send Solve** | Avustralya / YZ | Fotoğraf → konum → tip; hız; AI kategori önerisi |
| **DansMaRue** | Fransa | Yılda ~900 bin ihbar; açık veri; hesap zorunluluğunun yarattığı sürtünme |
| **Ordnung.Berlin** | Almanya | Tek kapı; takip numarası; yüz/plaka gizliliği |
| **İBB 153 / İstanbul Senin** | Türkiye | Çağrı merkezi güçlü; harita + fotoğraf + takip deneyimi zayıf |

**Fırsat:** Türkiye'de "sokakta fotoğraf çek, konumu otomatik gelsin, 30 saniyede bildir, sonra ne olduğunu gör" deneyimi gerçek anlamda kurulmuş değil. Projenin TÜBİTAK değeri de tam burada: **ölçülebilir vatandaş katılımı + saha verisi**.

---

## 3. Hedefler ve başarı ölçütleri

### Ürün hedefleri

1. İlk ihbarı **60 saniyenin altında** tamamlatmak (hedef: 45 sn).
2. Vatandaşın "acaba ulaştı mı?" sorusunu **takip kodu + zaman çizelgesi** ile bitirmek.
3. Belediyenin aynı sokağa ait mükerrer kayıtlarını azaltmak.
4. Sahadaki çözümü **öncesi/sonrası fotoğrafla** kanıtlamak.
5. KVKK'ya uygun, güven veren bir kamuya açık deneyim kurmak.

### Başarı metrikleri (pilot)

| Metrik | Hedef |
| --- | --- |
| İhbar akışını tamamlama oranı | ≥ %80 |
| Medyan tamamlama süresi | ≤ 60 sn |
| Başarı ekranında takip kodunu görüntüleme | ≥ %70 |
| 7 gün içinde ikinci kez açma | ≥ %25 |
| İlk triyaj süresi | ≤ 1 iş günü |
| Çözüm süresi (acil olmayan) | ≤ 5 iş günü |
| Mükerrer ihbar oranı | < %15 |
| Çözümü vatandaş doğrulama oranı | ≥ %60 |
| Çökmesiz oturum oranı | ≥ %99,5 |

### Kapsam dışı (bilinçli olarak)

- Hesap zorunluluğu, sosyal giriş, oyunlaştırma, puan/rozet.
- Ödeme, bağış, ceza kesme.
- Çok şehirli yönetim ve kurumlar arası tam entegrasyon.
- Açık veri portalı ve Open311 yayını (Sprint 4).
- AI model eğitimi (mevcut proje hattı ayrı yürür).
- MVP'de 3'ten fazla fotoğraf, video, ses kaydı.
- MVP'de push bildirim (Sprint 2).

---

## 4. Kullanıcılar ve işler

### 4.1 Vatandaş — Ayşe (34)

- **İşi:** "Kaldırımı kapatmış aracı belediyeye bildirmek istiyorum."
- **Acıları:** Hangi birimi arayacağını bilmiyor; form uzun; ihbarın kaybolduğunu düşünüyor.
- **Başarı:** 30 saniyede gönderdi, takip kodu var, iki gün sonra "ekibe atandı" bildirimini gördü.

### 4.2 Erişilebilirlik odaklı vatandaş — Mehmet (62)

- **İşi:** Kaldırımdaki sabit engeli bildirmek; büyük yazı ve tek elle kullanım istiyor.
- **Acıları:** Küçük dokunma hedefleri, düşük kontrast, teknik terimler.
- **Başarı:** Tek eliyle, gözlüksüz, üç dokunuşta ihbarı tamamladı.

### 4.3 Belediye moderatörü — Elif

- **İşi:** Gelen ihbarları triyaj etmek, mükerrerleri birleştirmek, doğru ekibe atamak.
- **Acıları:** Dağınık liste, SLA takibi yok, vatandaşa ne söyleyeceğini bilmiyor.
- **Başarı:** Sabah 10 dakikada 40 ihbarı triyaj etti; 7 gecikmiş kaydı gördü.

### 4.4 Saha ekibi — Burak

- **İşi:** Atanan işi almak, yol tarifiyle gitmek, öncesi/sonrası fotoğrafla kapatmak.
- **Acıları:** İş tanımı belirsiz; adres tarifi eksik; çözüm kanıtı yok.
- **Başarı:** Telefonunda "İşlerim" listesini açtı, navigasyona bastı, işi fotoğrafla kapattı.

### 4.5 Denetçi / üst yönetim (opsiyonel)

- **İşi:** Meclis veya üst yönetim için salt okunur rapor almak.
- **Acıları:** Operasyonel detaya boğulmak; orijinal görsel ve kişisel veri görmek istememek.
- **Başarı:** Tarih aralığı seçip CSV ve özet rapor indirdi.

---

## 5. Ürün ilkeleri

1. **Sokakta 30 saniye.** Her ekran tek bir iş yapar; gereksiz alan sormaz.
2. **Kanıtı koru, sürtünmeyi azalt.** Canlı kamera varsayılan; ama çevrimdışı taslak ve haritadan konum gibi çıkış yolları var.
3. **Tek kapı.** Vatandaş hangi belediye biriminin sorumlu olduğunu bilmek zorunda değil.
4. **Şeffaflık.** Her ihbarın durumu, zaman çizelgesi ve takip kodu var.
5. **Gizlilik varsayılan.** Yüz/plaka gizlenir; kamuya açık haritada hassas konum yuvarlanır.
6. **AI görünmez yardımcı.** Kullanıcıya "AI" diye değil, "önerilen kategori" olarak görünür.
7. **Boş ekran yok.** Her liste için anlamlı boş durum, her hata için çıkış yolu.
8. **Tek elle kullanım.** Ana aksiyonlar ekranın alt yarısında; 44 px dokunma hedefi.
9. **Türkçe, sade, suçlamasız.** "GPS ±5 m" değil, "Konumun iyi".

---

## 6. Bilgi mimarisi ve navigasyon

### Hedef IA: 4 sekme

```
Harita          İhbarlarım       Bildirimler       Profil
  │                 │                 │               │
  ├─ Yakındaki      ├─ Açık           ├─ Bugün         ├─ Takip kodu
  │  ihbarlar       ├─ Çözüldü        ├─ Bu hafta      ├─ Bildirimler
  ├─ Filtreler      └─ Tümü           └─ Okundu        ├─ Gizlilik
  └─ Son çözülenler                                     ├─ Yardım
                                                        └─ Cihaz verileri
```

**MVP'de 3 sekme görünür:** Harita, İhbarlarım, Profil.  
**Bildirimler** sekmesi, push altyapısı hazır olduğunda (Sprint 2) açılır. Boş bir sekme göndermeyiz.

### Global aksiyon

- Tab bar'ın üzerinde ortada veya sağ altta **"Bildir"** düğmesi.
- "Bildir" tam ekran modal bir akış açar: Fotoğraf → Konum → Kategori → Detay → Başarı.
- Akış yarıda kapatılırsa "Taslak olarak sakla?" sorulur.

### Derin bağlantılar

| Bağlantı | Açılan yer |
| --- | --- |
| `yaya://track/YY-7K3M9Q` | Takip detayı (hesapsız) |
| `yaya://report?lat=..&lng=..` | Konumu önceden doldurulmuş ihbar akışı |
| `yaya://reports` | İhbarlarım |

### Navigasyon kuralları

- İhbar akışı modal stack; geri tuşu adım adım geri gider, en sonda taslak uyarısı verir.
- Başarı ekranından sonra "İhbarlarım"a geçişte modal kapanır.
- Çevrimdışıyken "Bildir" çalışmaya devam eder; gönderim yerine taslak kaydedilir.

---

## 7. Ana akışlar

### 7.1 İlk ihbar (mutlu yol)

```
Açılış
  → Harita ana ekranı
  → "Bildir"
  → Kamera izni (gerekirse)
  → Canlı kamera + çekim
  → Fotoğraf önizleme + "Devam"
  → Konum onayı (pin sürüklenebilir)
  → Kategori seçimi
  → Detay + not (isteğe bağlı)
  → "İhbarı gönder"
  → Başarı + takip kodu
  → "İhbarlarım"
```

**Hedef süre:** 45–60 sn.  
**Minimum dokunuş:** Aç → Bildir → Deklanşör → Devam → Kategori → Gönder → Başarı.

### 7.2 Takip

```
İhbarlarım → kayıt → zaman çizelgesi
  → "Çözüldü mü?" geri bildirimi
  → çözüm fotoğrafı + not
```

- Durum değişiklikleri "İhbarlarım" ekranında yenilenir.
- Takip kodu olan kullanıcı, hesap açmadan `yaya://track/...` ile durumu görebilir.
- Push yoksa uygulama açılışında ve "İhbarlarım"a girişte durum çekilir.

### 7.3 Mükerrer ihbar / "Ben de gördüm"

```
Kategori seçildikten sonra
  → yakında benzer ihbar var mı? (Sprint 2)
  → varsa kart: "Burada 3 kişi benzer ihbar verdi"
  → "Ben de gördüm" → yeni kayıt açılmaz, mevcut ihbara destek eklenir
  → "Yine de bildir" → yeni kayıt
```

- Destek sayısı belediyeye öncelik sinyali olarak gider.
- Aynı cihaz aynı ihbara yalnızca bir kez destek verebilir.

### 7.4 Çevrimdışı / taslak

```
Gönder
  → ağ yok
  → "Taslak olarak kaydedildi"
  → Taslaklar ekranı
  → bağlantı gelince otomatik gönderim
  → başarılı olunca takip kodu üretilir ve İhbarlarım'a düşer
```

- Aynı `clientReportId` ile tekrar deneme idempotenttir; mükerrer kayıt oluşmaz.
- Kullanıcıya "gönderildi" denmez; "taslak" denir.

### 7.5 İzin / konum kötüleşmesi

- Kamera izni yoksa: gerekçe + "İzin ver" + "Ayarları aç".
- Konum izni yoksa: gerekçe + "İzin ver" + "Haritadan seç".
- GPS doğruluğu > 50 m ise: "Konumun zayıf" + "Tekrar dene" + "Haritadan seç".
- Haritadan seçilen konum `source=manual` olarak işaretlenir.

---

## 8. Ekran bazlı ürün gereksinimleri

Wireframe'ler: [WIREFRAMES.md](./WIREFRAMES.md)

| # | Ekran | İşi | Ana aksiyon | Olmazsa olmazlar |
| --- | --- | --- | --- | --- |
| 1 | **Harita** | "Buradayım, yakında ne var?" | Bildir | Konum, yakın ihbarlar, filtre, son çözülenler, çevrimdışı bandı |
| 2 | **Kamera** | "İhlali kanıtla" | Deklanşör | Canlı önizleme, çerçeve, flaş, kapat, gizlilik notu |
| 3 | **Fotoğraf önizleme** | "İyi çıktı mı?" | Devam | Fotoğraf, yeniden çek, kalite ipucu |
| 4 | **Konum** | "Doğru yerde mi?" | Devam | Harita, sürüklenebilir pin, adres, insan dili doğruluk |
| 5 | **Kategori** | "Ne oldu?" | Devam | 5 ikonlu kategori, tek dokunuş, yardımcı metin |
| 6 | **Detay** | "Son dokunuş" | Gönder | Not, mükerrer kartı (Sprint 2), gizlilik, taslak |
| 7 | **Başarı** | "Ulaştı mı?" | İhbarlarım | Takip kodu, zaman çizelgesi, kopyala, paylaş |
| 8 | **İhbarlarım** | "Ne oldu?" | Kayıt aç | Açık/çözüldü/tümü, durum rozeti, tarih, küçük görsel |
| 9 | **İhbar detayı** | "Süreç nerede?" | Çözüldü mü? | Zaman çizelgesi, çözüm fotoğrafı, harita, yardım |
| 10 | **Bildirimler** | "Beni ne bekliyor?" | Okundu | Durum değişiklikleri, gruplama, boş durum (Sprint 2) |
| 11 | **Profil** | "Ayarlar ve güven" | Takip kodu | Cihazdaki ihbar sayısı, gizlilik, yardım, veri temizleme |
| 12 | **Taslaklar** | "Gönderemediklerim" | Tekrar dene | Bekliyor/hatalı, otomatik gönderim, sil |
| 13 | **İzin / hata durumları** | "Ne yapmalıyım?" | Çıkış yolu | Gerekçe, tekrar dene, haritadan seç, ayarlar |

### 8.1 Harita ana ekranı

- Üstte marka + konum çipi ("Kadıköy, İstanbul") + bildirim zili (Sprint 2).
- Harita: açık renkli, sade; kümeler; açık ihbarlar amber, çözülenler yeşil.
- Alt sheet: "Yakınında 12 açık ihbar" + yatay filtre çipleri.
- "Bildir" birincil buton; "Son çözülenler" yatay kartlar.
- Konum izni yoksa harita yerine açıklayıcı boş durum + "Konumumu kullan".
- Çevrimdışıysa üstte ince bant: "İnternet yok — taslaklar bekliyor."

### 8.2 Kamera

- Tam ekran, koyu zemin; üstte kapat, flaş, yardım; ortada çerçeve.
- "İhlali çerçeveye al" tek satır; teknik rozet yok.
- Altında "Yüzler ve plakalar gizlenir" gizlilik notu.
- Deklanşör 72 px; basınca hafif titreşim + shutter animasyonu.
- Çekim sonrası otomatik önizleme; kullanıcı "Yeniden çek" veya "Devam" der.
- Kamera izni yoksa gerekçeli ekran; galeri MVP'de yok.

### 8.3 Konum

- Harita + ortada pin; pin sürüklenebilir.
- Adres: ters geocoding varsa "Caferağa Mah., Kadıköy"; yoksa "Konum seçildi".
- Doğruluk insan diliyle: "Konum iyi" / "Konum zayıf" / "Konum alınamadı".
- Teknik `±5 m` yalnızca geliştirici modunda görünür.
- "Konumumu kullan" ve "Haritadan seç" yolları.
- Devam etmek için konum zorunlu; doğruluk > 50 m ise uyarı + manuel seçim.

### 8.4 Kategori

- Başlık: "Ne oldu?"
- Yardımcı metin: "Emin değilsen en yakın olanı seç; uzmanımız düzeltebilir."
- 5 kategori, 2 sütunlu kart: Kaldırım işgali, Yaya geçidi ihlali, Sabit engel, Yüzey bozulması, Geçici engel.
- Her kartta ikon + kısa açıklama; seçili kartta amber çerçeve + onay işareti.
- AI önerisi Sprint 4'te, yalnızca fotoğraf + açıklama varsa ve "Önerilen" etiketiyle.
- "Diğer" kategorisi MVP'de yok; veri kalitesini bozmamak için en yakın kategori seçilir.

### 8.5 Detay

- Seçilen kategori özeti (değiştirilebilir).
- Not alanı: isteğe bağlı, 500 karakter, sayaç.
- Mükerrer kartı (Sprint 2): "Burada 3 kişi benzer ihbar verdi" + "Ben de gördüm" / "Yine de bildir".
- Gizlilik satırı: "Yüzler ve plakalar gizlenir. Fotoğrafın yalnızca yetkili ekiplere gösterilir."
- İletişim alanı MVP'de yok; Sprint 2'de isteğe bağlı e-posta.
- Alt buton: "İhbarı gönder"; çevrimdışıysa "Taslak olarak sakla".
- Gönderim sırasında buton kilitlenir; çift gönderim engellenir.

### 8.6 Başarı

- Yeşil onay animasyonu; başlık "İhbarın bize ulaştı".
- Takip kodu büyük ve kopyalanabilir: `YY-7K3M9Q`.
- "Şimdi ne olacak?" zaman çizelgesi: Alındı → İncelenecek → Ekibe atanacak → Çözülecek.
- "İhbarlarım'a git" birincil; "Yakındaki benzerler" ikincil.
- Çevrimdışıysa bu ekran gösterilmez; "Taslak kaydedildi" ekranı gösterilir.

### 8.7 İhbarlarım

- Segment: Açık / Çözüldü / Tümü.
- Kart: küçük görsel, kategori, yaklaşık adres, tarih, durum rozeti.
- Boş durum: "Henüz ihbarın yok" + "İhbar et".
- Yerel kayıtlar cihazda tutulur; yeniden kurulumda kaybolabilir. Profil'de "Takip kodu ile bul" alternatifi.
- Durum yenileme: pull-to-refresh + uygulama öne gelince.

### 8.8 İhbar detayı

- Büyük görsel (anonimleştirilmiş).
- Kategori, adres, tarih, durum.
- Dikey zaman çizelgesi; her olayda tarih/saat ve kısa açıklama.
- Çözüm varsa: çözüm notu + sonrası fotoğrafı.
- "Çözüldü mü?" geri bildirimi (Evet / Hayır / Emin değilim).
- "Haritada göster", "Takip kodunu paylaş", "Yardım".
- İç notlar ve AI skoru vatandaşa gösterilmez.

### 8.9 Bildirimler (Sprint 2)

- Gruplar: Bugün, Bu hafta, Daha önce.
- Her bildirim: ikon, başlık, kısa açıklama, zaman, okundu durumu.
- "Tümünü okundu işaretle".
- Boş durum: "Şimdilik yeni bildirim yok."
- Push izni istenmeden önce gerekçe ekranı.

### 8.10 Profil

- "Yaya kullanıcısı" (hesap yok) + "Bu cihazda 8 ihbar".
- Takip kodu ile ihbar bul.
- Bildirim tercihleri (Sprint 2).
- Gizlilik ve KVKK metni.
- Yardım / SSS / iletişim.
- "Bu cihazdaki verileri temizle" (onaylı).
- Sürüm ve lisans bilgisi.

### 8.11 Taslaklar

- "İnternet gelince otomatik gönderilir" açıklaması.
- Kart: görsel, kategori, durum (Bekliyor / Gönderilemedi), deneme sayısı, hata.
- "Tekrar dene", "Sil".
- Başarılı gönderimde kart kaybolur; İhbarlarım'a düşer.

---

## 9. Tasarım dili

### 9.1 Marka fikri

**"Sakin güven, sokak netliği."** Acil durum uygulaması değil; günlük şehir bakımına katkı. Kırmızı yalnızca hata ve yıkıcı işlemlerde kullanılır. Mevcut kırmızı "gönder" butonu bu yüzden terk edilir.

### 9.2 Renk tokenları

| Token | Hex | Kullanım |
| --- | --- | --- |
| `bg` | `#F6F7F9` | Uygulama zemini |
| `surface` | `#FFFFFF` | Kart, sheet, form |
| `ink` | `#0F172A` | Ana metin, başlık |
| `muted` | `#64748B` | İkincil metin |
| `line` | `#E2E8F0` | Ayırıcı, çerçeve |
| `primary` | `#0F172A` | Birincil buton, marka |
| `accent` | `#F5B301` | Seçili durum, harita pinleri, vurgu |
| `success` | `#16A34A` | Çözüldü, onay |
| `warning` | `#D97706` | Bekliyor, SLA riski |
| `danger` | `#DC2626` | Hata, silme |
| `camera` | `#070B12` | Kamera zemini |

- Amber geniş alanlarda kullanılmaz; kontrast için üzerine koyu metin gelir.
- Durum yalnızca renkle anlatılmaz; ikon + metin birlikte kullanılır.

### 9.3 Tipografi

- **Font:** Inter; yoksa sistem fontu (SF Pro / Roboto).
- **Display:** 28/34, 700.
- **Title:** 22/28, 700.
- **Body:** 16/24, 400.
- **Label:** 14/20, 600.
- **Caption:** 13/18, 500.
- Dinamik yazı boyutu desteklenir; kritik butonlarda metin taşması test edilir.

### 9.4 Boşluk, köşe, gölge

- 4 px tabanlı boşluk: 4, 8, 12, 16, 24, 32.
- Ekran yan boşluğu: 20 px.
- Kart köşesi: 20 px; buton köşesi: 16 px; chip: 999 px.
- Gölge: `0 8 24 rgba(15,23,42,0.08)`; ağır gölge yok.
- Dokunma hedefi: en az 44×44 px; birincil buton 56 px.

### 9.5 Bileşenler

| Bileşen | Kural |
| --- | --- |
| `PrimaryButton` | Koyu zemin, beyaz metin, 56 px, tam genişlik |
| `SecondaryButton` | Beyaz zemin, çerçeve, koyu metin |
| `StatusBadge` | İkon + metin; amber/green/gray |
| `CategoryCard` | 2 sütun, ikon, başlık, kısa açıklama, seçili durum |
| `ReportCard` | 72 px görsel, 2 satır başlık, durum, tarih |
| `Timeline` | Dikey çizgi, dolu/boş nokta, tarih |
| `BottomSheet` | Harita üzerinde; sürükleme tutamacı |
| `InlineNotice` | Bilgi/uyarı/hata; tek satır başlık + açıklama |
| `EmptyState` | İllüstrasyon + tek cümle + aksiyon |
| `Skeleton` | Liste ve harita yüklenirken |

### 9.6 İkonografi ve görsel dil

- Lucide veya Phosphor; 24 px, 1.75 stroke.
- Kategori ikonları: kaldırım/araç, yaya geçidi, direk/engel, çukur, inşaat.
- Fotoğraflar gerçek saha görüntüleri; stok görsel yok.
- Boş durum illüstrasyonları sade çizgi stili; marka rengiyle sınırlı.

### 9.7 Hareket ve geri bildirim

- Geçişler 180–240 ms; `ease-out`.
- Deklanşör: kısa shutter + hafif titreşim.
- Başarı: onay işareti 400 ms çizim; abartılı konfeti yok.
- `prefers-reduced-motion` / erişilebilirlik ayarında animasyonlar azaltılır.
- Hata: titreşim + ekran okuyucu duyurusu; yalnızca renk değişimi yok.

### 9.8 Erişilebilirlik

- WCAG 2.1 AA kontrast (normal metin 4.5:1, büyük metin 3:1).
- Ekran okuyucu etiketleri: "İhbar et", "Fotoğraf çek", "Konumu kullan".
- Odak sırası mantıklı; modal açıldığında odak modala gider.
- Form hataları alanın altında, metinle açıklanır.
- Tek elle kullanım: ana aksiyonlar alt yarıda.
- Kamera alternatifi: izin yoksa açıklama + ayarlar; konum alternatifi: haritadan seç.

### 9.9 Karanlık mod

- MVP: açık tema + yalnızca kamera ekranı koyu.
- Sistem karanlık modu Sprint 2'de; harita ve durum renkleri karanlıkta ayrıca test edilir.
- Mevcut tamamen koyu tema, sokakta güneş altında okunabilirlik ve "resmi" his için terk edilir.

---

## 10. Mikro kopya

| Mevcut | Yeni |
| --- | --- |
| `GPS ±5 m` | `Konumun iyi` |
| `Saat +2 sn` | Kullanıcıya gösterilmez; sorun varsa `Telefonunun saati ileri görünüyor. Ayarlardan düzeltip tekrar dene.` |
| `İhbar başarıyla gönderildi.` | `İhbarın bize ulaştı.` |
| `Gönderim Kuyruğu` | `Taslaklar` |
| `Kuyruk (1)` | `Taslak (1)` |
| `Kamera izni gerekli` | `Fotoğraf çekmek için kamerana ihtiyacımız var.` |
| `Konum izni verilmedi; ihbar gönderilemez.` | `Konumunu bilmeden ihbarı doğru ekibe iletemeyiz. İzin ver veya haritadan seç.` |
| `Sunucu ihbarı reddetti.` | `İhbarı gönderemedik. Bilgileri kontrol edip tekrar dene.` |
| `GPS doğruluğu yetersiz (38 m).` | `Konumun biraz zayıf. Açık alana çıkıp tekrar dene veya haritadan seç.` |
| `Yüz/plaka bulanıklaştırma` | `Yüzler ve plakalar gizlenir.` |
| `İhbarı sil` | `Taslağı sil` |
| `Bekleyen: 1 · Hatalı: 0` | `1 taslak bekliyor` |

**Ton:** kısa, aktif, suçlamasız, teknik olmayan. "Hata" yerine "ne oldu" ve "ne yapmalıyım" anlatılır.

---

## 11. Roller ve yetkiler

### 11.1 Mevcut durum

Panelde üç rol var: `municipality_admin`, `moderator`, `viewer`.

`viewer` bugün dashboard, liste, harita ve ayarları **görüntüler**; karar veremez, orijinal görseli göremez, ayar değiştiremez. Ancak:

- gerçek bir kullanıcı hikâyesi yok,
- hiçbir iş akışını tetiklemiyor,
- "3 rol olsun" estetiğini dolduruyor.

### 11.2 Önerilen rol modeli

| Rol | İşi | Panel |
| --- | --- | --- |
| **Vatandaş** | Hesapsız ihbar + takip kodu | Mobil |
| **Moderatör** | Triyaj, mükerrer birleştirme, kategori düzeltme, birim/ekip atama, vatandaşa mesaj | Web |
| **Saha ekibi** | Atanan işler, navigasyon, öncesi/sonrası fotoğraf, "çözüldü" | Mobil web (PWA) |
| **Belediye yöneticisi** | Ayarlar, eşikler, kullanıcılar, analitik, CSV, denetim | Web |
| **Analist** (opsiyonel) | H3/DBSCAN/Gi* analizi; orijinal görsel ve kişisel veri yok | Web |
| **Denetçi** (opsiyonel) | Salt okunur meclis/üst yönetim raporu + CSV | Web |
| **Servis** | Makine-makine AI/entegrasyon | API |

### 11.3 Karar: `viewer` kaldırılır

**Öneri:** `viewer` rolü MVP'den kaldırılır; yerine **saha ekibi** eklenir.

- Meclis/üst yönetim ihtiyacı gerçekten doğarsa `viewer` yerine **`auditor` (Denetçi)** adıyla, tek işi "tarih aralığı seç, özet + CSV indir" olan bir rol eklenir.
- DB enum'ında `viewer` değeri geçici olarak kalabilir (migration maliyeti); uygulama katmanında yeni kullanıcıya atanamaz.
- Demo `viewer` kullanıcısı kaldırılır; yerine saha ekibi demo kullanıcısı eklenir.

**Neden:** Üçüncü rol ürünü güçlendirmiyor, karmaşıklaştırıyor. Eksik olan rol "izleyici" değil, **işi yapan saha ekibi**.

### 11.4 Yetki matrisi

| Yetki | Moderatör | Saha ekibi | Yönetici | Analist | Denetçi |
| --- | --- | --- | --- | --- | --- |
| Dashboard | ✓ | — | ✓ | ✓ | ✓ |
| İhbar listesi | ✓ | Yalnızca atanan | ✓ | Toplu | ✓ |
| Orijinal görsel | ✓ | Yalnızca atanan iş | ✓ | — | — |
| AI kararını inceleme | ✓ | — | ✓ | — | — |
| Triyaj / kategori düzeltme | ✓ | — | ✓ | — | — |
| Birim/ekip atama | ✓ | — | ✓ | — | — |
| SLA takibi | ✓ | Kendi işi | ✓ | ✓ | ✓ |
| Çözüm fotoğrafı yükleme | ✓ | ✓ | ✓ | — | — |
| Vatandaşa mesaj | ✓ | — | ✓ | — | — |
| Ayarlar / eşikler | — | — | ✓ | — | — |
| Kullanıcı yönetimi | — | — | ✓ | — | — |
| CSV / rapor | ✓ | — | ✓ | ✓ | ✓ |
| Denetim izi | ✓ | — | ✓ | — | ✓ |

> **Teknik borç notu:** Bugün API uçları panel oturumunu doğrudan doğrulamıyor. Sprint 3'te panel → API çağrıları için hizmet belirteci/JWT ve rol kontrolü eklenmeli. Bu, yalnızca UX değil güvenlik gereğidir.

---

## 12. Durum modeli

### 12.1 İki ayrı durum var

Mevcut `report_status` **AI inceleme durumudur**; sahadaki çözüm durumu değildir. Bu ayrım netleştirilmezse "auto_approved = çözüldü" gibi yanlış bir algı oluşur.

| Katman | Alan | Örnek değerler | Kim görür? |
| --- | --- | --- | --- |
| AI inceleme | `status` (mevcut) | `queued`, `processing`, `pending_review`, `auto_approved`, `auto_rejected`, `approved`, `rejected` | Panel |
| Operasyon | `workflow_status` (yeni) | `received`, `under_review`, `assigned`, `in_progress`, `resolved`, `closed`, `duplicate` | Panel + vatandaş (etiketli) |
| Vatandaş etiketi | Türetilmiş | `Alındı`, `İnceleniyor`, `Ekibe atandı`, `Çalışma başladı`, `Çözüldü`, `Kapatıldı`, `Birleştirildi` | Vatandaş |

**Kritik kural:** AI otomatik kabulü yalnızca "ihbar geçerli" demektir; **çözüldü demek değildir**. Çözüm, saha ekibinin işi kapatmasıyla olur.

### 12.2 Operasyon durum geçişleri

```
received
  ├─ under_review
  │    ├─ assigned
  │    │    ├─ in_progress
  │    │    │    └─ resolved
  │    │    └─ closed (çözülemedi / kapsam dışı)
  │    └─ duplicate (başka ihbara birleştirildi)
  └─ closed (spam / kapsam dışı)
```

- Her geçiş `report_events` tablosuna yazılır.
- `resolved` yalnızca çözüm notu + sonrası fotoğrafı ile yapılabilir.
- `duplicate` durumunda vatandaş, birleştirildiği ihbarın takip kodunu görür (gizlilik kuralları içinde).
- `closed` durumunda neden zorunludur ve vatandaşa gösterilir.

### 12.3 Vatandaş etiketleri

| `workflow_status` | Vatandaş etiketi | Açıklama |
| --- | --- | --- |
| `received` | **Alındı** | İhbar bize ulaştı; incelenecek |
| `under_review` | **İnceleniyor** | Ekip bilgileri kontrol ediyor |
| `assigned` | **Ekibe atandı** | İlgili birim/ekip görevlendirildi |
| `in_progress` | **Çalışma başladı** | Saha ekibi iş üzerinde |
| `resolved` | **Çözüldü** | Çözüm fotoğrafı ve notu var |
| `closed` | **Kapatıldı** | Neden belirtilir |
| `duplicate` | **Birleştirildi** | Benzer ihbarla birleştirildi |

### 12.4 SLA

| Aşama | Hedef | Gecikince |
| --- | --- | --- |
| İlk triyaj | 1 iş günü | Panelde kırmızı rozet; moderatöre bildirim |
| Birim/ekip atama | 1 iş günü | Panelde uyarı; yöneticiye özet |
| Çözüm (acil olmayan) | 5 iş günü | Vatandaşa "beklenenden uzun sürüyor" bilgisi |
| Çözüm (acil: yaya geçidi, görüş kapatma) | 24 saat | Panelde en üst sıra |
| Durum güncellemesi | Her geçişte | Vatandaş zaman çizelgesinde görünür |

SLA süreleri kategori bazında `system_setting` üzerinden yapılandırılabilir olmalı.

---

## 13. Veri modeli değişiklikleri

> Mevcut `infra/init.sql` yalnızca boş veritabanında çalışır. Yeni alanlar **node-pg-migrate** migration'ları ile eklenmeli; `init.sql` yalnızca taze kurulum için güncellenmeli.

### 13.1 `reports` tablosuna eklenecekler

| Alan | Tip | Amaç |
| --- | --- | --- |
| `tracking_code` | `text UNIQUE` | Vatandaşın hesapsız takip kodu (`YY-7K3M9Q`) |
| `workflow_status` | yeni enum | Operasyon durumu |
| `address_text` | mevcut | Ters geocoding / manuel adres |
| `public_area_label` | `text` | Kamuya açık yaklaşık bölge ("Kadıköy") |
| `assigned_unit` | `text` | Sorumlu birim |
| `sla_due_at` | `timestamptz` | SLA bitişi |
| `resolved_at` | `timestamptz` | Çözüm zamanı |
| `public_visibility` | `boolean` | Kamuya açık haritada gösterilsin mi |
| `source` | `text` | `mobile`, `web`, `import` |

`tracking_code` üretimi:

- `YY-` + 6 karakter Crockford Base32 (karışan harfler yok: `0/O`, `1/I/L`).
- Sunucu üretir; çakışmada 5 kez yeniden dener.
- Kullanıcıya büyük harf, kopyalanabilir biçimde gösterilir.
- Tahmin edilebilir sıralı kod kullanılmaz.

### 13.2 Yeni tablolar

| Tablo | Amaç | Ana alanlar |
| --- | --- | --- |
| `report_events` | Vatandaş zaman çizelgesi + denetim | `id`, `report_id`, `event_type`, `from_status`, `to_status`, `actor_type`, `actor_id`, `public_note`, `internal_note`, `payload`, `visible_to_citizen`, `created_at` |
| `report_assignments` | Birim/ekip ataması | `id`, `report_id`, `unit`, `team_id`, `assignee_id`, `assigned_by`, `assigned_at`, `due_at`, `completed_at`, `status` |
| `report_resolution` | Çözüm kaydı | `report_id` (PK), `resolved_by`, `resolved_at`, `note`, `before_image_id`, `after_image_id`, `verification_status` |
| `report_endorsements` | "Ben de gördüm" | `report_id`, `install_hash`, `created_at`; `(report_id, install_hash)` tekil |
| `report_feedback` | "Çözüldü mü?" | `report_id`, `install_hash`, `resolved_confirmed`, `note`, `created_at` |
| `report_comments` | Vatandaş ↔ belediye mesajı | `id`, `report_id`, `author_type`, `author_id`, `body`, `visibility`, `created_at` |
| `report_subscriptions` | Mahalle/ihbar aboneliği (Sprint 2) | `id`, `install_hash`, `report_id` veya `area_h3`, `created_at` |

### 13.3 Görsel türleri

- `media_kind` enum'una `resolution` eklenir.
- Çözüm fotoğrafı yalnızca `resolved` sonrası kamuya açılır.
- Orijinal görsel yalnızca yetkili roller; kamuya açık haritada yalnızca anonimleştirilmiş thumbnail.

### 13.4 İndeksler

- `reports(tracking_code)` UNIQUE.
- `reports(workflow_status, sla_due_at)` — triyaj/SLA listesi.
- `reports(h3_cell, captured_at)` — harita/analitik.
- `report_events(report_id, created_at)` — zaman çizelgesi.
- `report_assignments(assignee_id, status, due_at)` — saha ekibi işleri.
- `report_endorsements(report_id, install_hash)` UNIQUE.

### 13.5 Gizlilik için konum

- Kamuya açık API'de tam koordinat **asla** dönmez.
- Harita için H3 res 9 centroid veya 3 ondalık (~110 m) yuvarlama kullanılır.
- Mesafe bilgisi gerekiyorsa "<50 m", "50–150 m", ">150 m" gibi kaba kovalar döner.
- Personel API'si tam koordinatı rol kontrolüyle döner.

---

## 14. API sözleşmesi

### 14.1 Mevcut uçlar (korunur)

| Metot | Yol | Açıklama |
| --- | --- | --- |
| `POST` | `/v1/reports` | Multipart ihbar oluşturma; idempotent |
| `GET` | `/v1/reports` | Personel listesi; filtre + sayfalama |
| `GET` | `/v1/reports/:id` | Personel detayı |
| `GET` | `/v1/reports/:id/images/:kind` | Görsel; rol kontrolü |
| `GET` | `/v1/meta` | Kategoriler + eşikler |
| `GET` | `/v1/review-queue` | İnceleme kuyruğu |
| `PATCH` | `/v1/reports/:id/decision` | Manuel karar |
| `GET` | `/v1/reports/:id/audit` | Denetim izi |
| `GET/PATCH` | `/v1/settings` | Ayarlar |
| `GET` | `/v1/analytics/h3` | H3 yoğunluk |

### 14.2 Yeni uçlar

| Metot | Yol | Kimlik | Açıklama | Sprint |
| --- | --- | --- | --- | --- |
| `GET` | `/v1/public/reports/nearby` | Anonim | Uygulama içi harita: yakındaki ihbarlar; yuvarlanmış konum | 1 |
| `GET` | `/v1/public/reports/:trackingCode` | Anonim | Takip kodu ile durum + zaman çizelgesi | 1 |
| `POST` | `/v1/public/reports/:id/endorse` | Anonim + install | "Ben de gördüm" | 2 |
| `POST` | `/v1/public/reports/:trackingCode/feedback` | Anonim + install | "Çözüldü mü?" | 2 |
| `GET` | `/v1/public/stats/summary` | Anonim | Bölge özeti (opsiyonel) | 4 |
| `GET` | `/v1/reports/:id/events` | Personel | Zaman çizelgesi | 3 |
| `POST` | `/v1/reports/:id/assign` | Moderatör/Yönetici | Birim/ekip atama | 3 |
| `POST` | `/v1/reports/:id/transition` | Moderatör/Yönetici | Durum geçişi | 3 |
| `POST` | `/v1/reports/:id/resolve` | Saha/Moderatör | Çözüm notu + sonrası fotoğrafı | 3 |
| `GET` | `/v1/field/assignments` | Saha ekibi | Kendi işleri | 3 |
| `POST` | `/v1/field/assignments/:id/complete` | Saha ekibi | İşi kapat | 3 |

### 14.3 `POST /v1/reports` — genişletilmiş yanıt

İstek gövdesi (multipart `report` alanı):

```json
{
  "clientReportId": "3f1c9d8e-7a2b-4c5d-9e6f-1a2b3c4d5e6f",
  "violationType": "kaldirim_isgali",
  "capturedAt": "2026-11-28T14:32:10+03:00",
  "location": {
    "latitude": 40.99012,
    "longitude": 29.02745,
    "accuracyM": 12,
    "source": "device"
  },
  "device": {
    "platform": "android",
    "appVersion": "0.2.0",
    "clockDriftSeconds": 1
  },
  "description": "Araç kaldırımı tamamen kapatmış.",
  "addressText": "Caferağa Mah., Kadıköy"
}
```

Yanıt:

```json
{
  "data": {
    "id": "8b1e...",
    "clientReportId": "3f1c9d8e-7a2b-4c5d-9e6f-1a2b3c4d5e6f",
    "trackingCode": "YY-7K3M9Q",
    "reviewStatus": "queued",
    "workflowStatus": "received",
    "statusLabel": "Alındı",
    "createdAt": "2026-11-28T11:32:12.000Z",
    "duplicateOf": null,
    "duplicateScore": null
  }
}
```

- `201` yeni kayıt; `200` idempotent tekrar (`Idempotent-Replay: true`).
- Mevcut istemci yalnızca `data.id` beklediği için alan eklemek geriye uyumludur.

### 14.4 `GET /v1/public/reports/:trackingCode`

```json
{
  "data": {
    "trackingCode": "YY-7K3M9Q",
    "violationLabel": "Kaldırım işgali",
    "status": "assigned",
    "statusLabel": "Ekibe atandı",
    "createdAt": "2026-11-28T11:32:12.000Z",
    "updatedAt": "2026-11-29T06:05:00.000Z",
    "areaLabel": "Kadıköy",
    "timeline": [
      { "status": "received", "label": "Alındı", "at": "2026-11-28T11:32:12.000Z" },
      { "status": "under_review", "label": "İnceleniyor", "at": "2026-11-28T13:10:00.000Z" },
      { "status": "assigned", "label": "Ekibe atandı", "at": "2026-11-29T06:05:00.000Z" }
    ],
    "resolution": null,
    "canConfirm": false
  }
}
```

- Tam koordinat, orijinal görsel, AI skoru, iç notlar dönmez.
- `404` bilinmeyen kod; `410` saklama süresi dolmuş kayıt.

### 14.5 `GET /v1/public/reports/nearby`

```json
{
  "data": {
    "items": [
      {
        "id": "c2a1...",
        "violationType": "kaldirim_isgali",
        "violationLabel": "Kaldırım işgali",
        "status": "assigned",
        "statusLabel": "Ekibe atandı",
        "location": { "latitude": 40.990, "longitude": 29.027 },
        "distanceBucket": "50-150 m",
        "createdAt": "2026-11-27T08:00:00.000Z",
        "endorsementCount": 3,
        "thumbnailUrl": "/v1/public/reports/c2a1.../thumbnail"
      }
    ]
  }
}
```

- `radiusM` en fazla 500; varsayılan 150.
- `windowDays` en fazla 90; varsayılan 30.
- Yalnızca `public_visibility=true` ve hassas olmayan kayıtlar.
- Bu uç **uygulama içi harita** içindir. Kamuya açık web haritası ve açık veri yayını Sprint 4'tür.

### 14.6 Hata modeli

Mevcut RFC 7807 yaklaşımı korunur:

```json
{
  "type": "https://api.yaya.local/errors/validation",
  "title": "Doğrulama hatası",
  "status": 422,
  "detail": "Konum doğruluğu 150 m'den kötü olamaz",
  "instance": "/v1/reports",
  "errors": [{ "path": "location.accuracyM", "message": "çok düşük" }]
}
```

Vatandaşa gösterilen metin sadeleştirilir; teknik detay yalnızca logda kalır.

### 14.7 Hız sınırları

| Uç | Sınır |
| --- | --- |
| `POST /v1/reports` | 5 / saat / install |
| `GET /v1/public/reports/nearby` | 30 / dakika / IP |
| `POST .../endorse` | 10 / gün / install |
| `GET .../:trackingCode` | 20 / dakika / IP |

- Aşımda `429` + `Retry-After`.
- `install` kimliği cihazda üretilir, sunucuda hash'lenir; kişisel veri sayılmaz.

---

## 15. Gizlilik, KVKK ve güvenlik

1. **Hesap zorunlu değil.** İlk ihbar anonim; takip kodu ile erişim.
2. **Minimum veri.** Ad, telefon, e-posta MVP'de istenmez. İletişim Sprint 2'de isteğe bağlı.
3. **Canlı kamera.** Sahteciliği azaltır; galeri MVP'de kapalı. Erişilebilirlik istisnası ileride "kaynak: galeri" etiketiyle değerlendirilir.
4. **EXIF temizliği.** Yükleme öncesi konum/zaman dışı metadata temizlenir; sunucu ayrıca doğrular.
5. **Yüz/plaka gizleme.** Orijinal ayrı saklanır; kamuya açık görsel anonimleştirilmiş thumbnail'dır.
6. **Kamuya açık harita.** Tam konum yok; H3/3 ondalık yuvarlama; hassas yerler (okul, hastane) için ek maskeleme.
7. **Saklama.** Varsayılan 2 yıl; süre sonunda görseller silinir, anonim istatistik kalır.
8. **Silme talebi.** Takip kodu ile "ihbarımı sil" akışı; kimlik doğrulaması için ek bilgi istenmeden, kod sahipliği yeterli olacak şekilde tasarlanır (Sprint 2).
9. **Denetim izi.** Personel kararları `report_audit_log`; vatandaş olayları `report_events`.
10. **API güvenliği.** Panel oturumu API'ye taşınmalı; personel uçlarında rol kontrolü zorunlu. Bu, mevcut teknik borçtur.

---

## 16. Ölçüm planı

### Kuzey yıldızı

**Haftalık doğrulanmış çözüm sayısı:** vatandaşın "çözüldü" dediği veya saha ekibinin fotoğrafla kapattığı ihbar sayısı.

### Huni

| Adım | Olay | Hedef |
| --- | --- | --- |
| Açılış | `app_open` | — |
| Bildir başladı | `report_started` | — |
| Fotoğraf çekildi | `photo_captured` | ≥ %85 |
| Konum onaylandı | `location_confirmed` | ≥ %90 |
| Kategori seçildi | `category_selected` | ≥ %85 |
| Gönderildi | `report_submitted` | ≥ %80 |
| Başarılı | `report_succeeded` | ≥ %95 (çevrimiçi) |
| Takip görüntülendi | `tracking_viewed` | ≥ %70 |

### Operasyon

- İlk triyaj süresi (p50/p95).
- SLA aşım sayısı.
- Mükerrer birleştirme oranı.
- Çözüm süresi (kategori bazında).
- Saha ekibi iş başına süre.
- Vatandaş doğrulama oranı.
- Bildirim açılma oranı (Sprint 2).

### Koruma metrikleri

- Çökmesiz oturum oranı.
- `report_submit` p95 gecikme.
- 4xx/5xx oranı.
- Ortalama görsel boyutu.
- Düşük GPS doğruluğuyla gönderim oranı.
- Aynı cihazdan saatlik ihbar sayısı (kötüye kullanım).

---

## 17. Sprint planı ve kabul kriterleri

### Sprint 1 — Mobil çekirdek (2 hafta)

**Çıktı:**

- Yeni tasarım sistemi (renk, tipografi, buton, kart, durum rozeti).
- Harita ana ekranı: konum + yakındaki ihbarlar + son çözülenler (tam konum yok).
- 4 adımlı ihbar akışı: Fotoğraf → Konum → Kategori → Detay.
- Fotoğraf önizleme + yeniden çek.
- Başarı ekranı + takip kodu.
- İhbarlarım (yerel kayıt + durum rozeti).
- Taslaklar (mevcut kuyruğun yeniden adlandırılması).
- Profil (takip kodu, gizlilik, yardım, veri temizleme).
- Teknik rozetlerin kaldırılması; sade Türkçe.
- Çevrimdışı akışın korunması.

**Kabul kriterleri:**

- [ ] Yeni kullanıcı, orta segment Android'de ilk ihbarı **60 sn altında** tamamlayabiliyor.
- [ ] Kamera izni reddedilirse gerekçe + ayarlar yolu var; uygulama kilitlenmiyor.
- [ ] Konum izni reddedilirse haritadan seçim yapılabiliyor.
- [ ] GPS > 50 m ise uyarı + tekrar dene + haritadan seç.
- [ ] Çevrimdışı gönderim "taslak" olarak kaydediliyor; bağlantı gelince otomatik gönderiliyor; mükerrer kayıt oluşmuyor.
- [ ] Başarı ekranında takip kodu görünüyor ve kopyalanabiliyor.
- [ ] Harita, yakındaki onaylı/çözülmüş ihbarları yuvarlanmış konumla gösteriyor; tam koordinat dönmüyor.
- [ ] İhbarlarım'da kayıt durumu görünüyor; yenileme çalışıyor.
- [ ] Hiçbir ekranda `GPS ±`, `Saat +` gibi teknik rozet yok.
- [ ] Web'de (Expo web) uçtan uca akış çalışıyor.
- [ ] `npm run typecheck` ve mevcut testler geçiyor.
- [ ] Ekran okuyucu etiketleri ve 44 px dokunma hedefleri doğrulandı.
- [ ] Analitik olayları (en az `report_started`, `photo_captured`, `report_submitted`, `report_succeeded`) gönderiliyor.

### Sprint 2 — Takip ve mükerrer (2 hafta)

- Kamuya açık takip uçları + zaman çizelgesi.
- Yakındaki ihbar kartında "Ben de gördüm" + mükerrer birleştirme.
- Push bildirimleri + Bildirimler sekmesi.
- İsteğe bağlı iletişim bilgisi.
- 3 fotoğraf desteği (API + mobil).
- "Çözüldü mü?" geri bildirimi.
- Takip kodu ile hesapsız sorgulama.

### Sprint 3 — Arka ofis ve saha (2–3 hafta)

- Triyaj panosu, SLA, atama.
- Saha ekibi rolü + "İşlerim" (mobil web).
- Çözüm notu + sonrası fotoğrafı.
- Vatandaş zaman çizelgesine otomatik yansıma.
- Panel → API rol kontrolü.
- `viewer` kaldırma / `field_team` ekleme.

### Sprint 4 — Zekâ ve şeffaflık (2 hafta)

- AI kategori önerisi (fotoğraf + açıklama; ilk 2 öneri).
- Kamuya açık web haritası + bölge özeti.
- Gelişmiş analitik ve dışa aktarma.
- Açık veri / Open311 değerlendirmesi.
- Pilot ölçümleri ve kalibrasyon.

---

## 18. Riskler ve önlemler

| Risk | Olasılık | Etki | Önlem |
| --- | --- | --- | --- |
| Harita kütüphanesinin native/web uyumsuzluğu | Orta | Yüksek | Sprint 0 spike: MapLibre web + native; web'de fallback statik harita |
| Geocoding sağlayıcı limiti/maliyeti | Orta | Orta | MVP'de ters geocoding opsiyonel; "Konum seçildi" fallback |
| Canlı kamera zorunluluğu sürtünme yaratması | Orta | Orta | Taslak, haritadan konum, net gerekçe; galeri istisnasını ölçerek değerlendir |
| Anonim kullanıcının geçmişini kaybetmesi | Yüksek | Orta | Takip kodu + isteğe bağlı hesap (Sprint 2+) |
| API personel uçlarında rol kontrolü eksikliği | Yüksek | Yüksek | Sprint 3'te zorunlu; bu arada panel dışına açma |
| AI yanlış pozitif/negatif | Orta | Yüksek | İnsan incelemesi; skoru vatandaşa göstermeme; kalibrasyon |
| Kapsamın büyümesi | Yüksek | Yüksek | Sprint kapıları; MVP'de push/3 fotoğraf/AI önerisi yok |
| Saha ekibinin benimsememesi | Orta | Yüksek | Mobil web, tek ekran "İşlerim", eğitim, pilot geri bildirimi |
| Kamuya açık haritada gizlilik ihlali | Düşük | Çok yüksek | Yuvarlanmış konum, anonim thumbnail, hassas yer maskeleme, denetim |
| Düşük segment cihazda performans | Orta | Orta | Görsel küçültme, skeleton, ağır animasyon yok |

---

## 19. Açık kararlar (onay gerekiyor)

1. **Marka adı:** "Yaya" mı, "Yaya Hattı" mı, proje adı mı?
   - Öneri: **Yaya** (kısa, akılda kalıcı, domain/uygulama adı için esnek).
2. **Harita sağlayıcısı:** MapLibre + OSM mi, Google/Apple Maps mi?
   - Öneri: **MapLibre + OSM** (açık kaynak, panel ile aynı stil); native/web spike yapılır.
3. **Ters geocoding:** MVP'de var mı?
   - Öneri: **Hayır**; "Konum seçildi" + harita yeterli. Sprint 2'de eklenir.
4. **Fotoğraf sayısı:** MVP'de 1 mi, 3 mü?
   - Öneri: **1**; API zaten tek dosya kabul ediyor. Sprint 2'de 3'e çıkarılır.
5. **`viewer` rolü:** Kaldırılsın mı, "Denetçi" mi olsun?
   - Öneri: **Kaldır**, yerine **saha ekibi** ekle; denetçi ihtiyacı doğarsa ayrı rol.
6. **Hesap:** Anonim mi, zorunlu hesap mı?
   - Öneri: **Anonim + takip kodu**; hesap Sprint 2'de isteğe bağlı.
7. **Bildirimler:** MVP'de push var mı?
   - Öneri: **Hayır**; Sprint 2. MVP'de uygulama açılışında durum yenileme.
8. **"Diğer" kategorisi:** Eklensin mi?
   - Öneri: **Hayır**; 5 kategori + moderatör düzeltmesi. Veri kalitesi daha yüksek.

---

## 20. Onay

Bu doküman onaylanmadan ürün kodu yazılmayacak. Onay için gereken minimum kararlar:

- [ ] Marka adı
- [ ] Harita sağlayıcısı
- [ ] `viewer` rolünün kaldırılması + saha ekibi
- [ ] MVP kapsamı (Sprint 1)
- [ ] Anonim + takip kodu yaklaşımı

Onay sonrası sıradaki iş: **Sprint 1 — mobil çekirdek**. Her mantıksal adımda `git status` → Conventional Commit → `git push origin main`.

---

## Ek: Muadil karşılaştırması (özet)

| Yetenek | FixMyStreet | Züri | SeeClickFix | Snap | DansMaRue | Berlin | Bizim hedef |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fotoğraf + konum | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Haritada pin | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tek kapı yönlendirme | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Mükerrer önerisi | ✓ | ✓ | ✓ | — | — | — | Sprint 2 |
| Durum zaman çizelgesi | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Takip numarası | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| SLA | — | ✓ | — | — | — | — | ✓ |
| Saha çözüm fotoğrafı | — | ✓ | ✓ | — | — | — | ✓ |
| Kamuya açık harita | ✓ | ✓ | ✓ | — | ✓ | ✓ | Sprint 4 |
| AI kategori önerisi | — | — | — | ✓ | — | — | Sprint 4 |
| Anonim kullanım | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ |

**Sonuç:** Bizim farkımız yalnızca "AI" değil; **fotoğraf + konum + tek kapı + takip + saha çözümü** döngüsünü uçtan uca ve Türkiye bağlamında kurmak. AI bu döngünün arkasında, doğru kategori ve öncelik için çalışır.
