# Wireframe'ler — Yaya (çalışma adı)

> **Sürüm:** 0.1 (taslak)  
> **Tarih:** 28 Kasım 2026  
> **Ürün spesifikasyonu:** [PRODUCT_SPEC.md](./PRODUCT_SPEC.md)

Bu doküman, mobil vatandaş deneyiminin ve belediye arka ofisinin düşük çözünürlüklü wireframe'lerini içerir. Amaç görsel estetik değil; **bilgi hiyerarşisi, akış ve karar noktalarını** netleştirmek.

## Okuma anahtarı

- `[ ]` dokunulabilir buton
- `( )` seçim / chip
- `●` tamamlanmış adım, `○` bekleyen adım
- `→` ekran geçişi
- `⋯` ikincil menü
- `▮` görsel / harita alanı
- `⚑` ürün notu
- Tüm mobil ekranlar 390 × 844 pt varsayımıyla; 20 px yan boşluk.
- MVP'de 3 sekme görünür; **Bildirimler** Sprint 2'de dördüncü sekme olur.

---

## 1. Harita — ana ekran

**İş:** "Buradayım; yakında ne var, ben ne yapabilirim?"

```
┌──────────────────────────────────────────┐
│ 9:41                              ▮▮▮ ▰ │
│                                          │
│  Yaya                      Kadıköy  ▾    │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │                                    │  │
│  │        ░░░ HARİTA ░░░              │  │
│  │                                    │  │
│  │       ● 2        ● 5               │  │
│  │            ● 1                     │  │
│  │                                    │  │
│  │          ┌───┐                     │  │
│  │          │ ◉ │  sen                │  │
│  │          └───┘                     │  │
│  │                                    │  │
│  └────────────────────────────────────┘  │
│                                          │
│  Yakınında 12 açık ihbar                 │
│  (Tümü) (Kaldırım) (Geçit) (Engel)       │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │  +  İhbar et                       │  │
│  └────────────────────────────────────┘  │
│                                          │
│  Son çözülenler                  Tümü →  │
│  ┌────────────┐  ┌────────────┐          │
│  │ ▮  çözüldü │  │ ▮  çözüldü │          │
│  │ Kaldırım   │  │ Yaya geçidi│          │
│  └────────────┘  └────────────┘          │
│                                          │
├──────────────────────────────────────────┤
│      Harita        İhbarlarım     Profil │
└──────────────────────────────────────────┘
```

**Notlar**

- Harita, ekranın yaklaşık %55'ini kaplar; alt sheet yukarı sürüklenebilir.
- Açık ihbarlar amber, çözülenler yeşil; küme üzerinde sayı.
- "Bildir" butonu her zaman görünür; çevrimdışıyken de çalışır.
- Konum izni yoksa harita yerine açıklayıcı boş durum + "Konumumu kullan".
- Bildirim zili MVP'de yok; Sprint 2'de üst sağa eklenir.
- Yakındaki ihbar katmanı Sprint 1'de; "Ben de gördüm" ve mükerrer kartı Sprint 2'de.
- Harita pinine dokununca küçük kart: kategori, durum, "Yakında" mesafesi; tam adres yok.

**Durumlar**

| Durum | Görünüm |
| --- | --- |
| Yükleniyor | Harita iskeleti + "Yakındaki ihbarlar yükleniyor" |
| Boş | "Yakında henüz ihbar yok. İlk bildiren sen ol." |
| Konum yok | "Konumunu kullan" + "Haritadan seç" |
| Çevrimdışı | Üstte ince bant: "İnternet yok — taslaklar bekliyor" |
| Hata | "İhbarlar yüklenemedi" + "Tekrar dene" |

---

## 2. Kamera — adım 1/4

**İş:** "İhlali kanıtla."

```
┌──────────────────────────────────────────┐
│ ✕       Canlı fotoğraf          ⚡   ?   │
│                                    1/4   │
│                                          │
│      ┌──────────────────────────┐        │
│      │                          │        │
│      │                          │        │
│      │    İhlali çerçeveye al   │        │
│      │                          │        │
│      │                          │        │
│      └──────────────────────────┘        │
│                                          │
│      🔒 Yüzler ve plakalar gizlenir      │
│                                          │
│                  ◉                       │
│              Fotoğraf çek                │
│                                          │
└──────────────────────────────────────────┘
```

**Notlar**

- Tam ekran koyu kamera; üstte kapat, flaş, yardım.
- Çerçeve köşe işaretleri; "İhlali çerçeveye al" tek satır.
- Teknik `GPS ±` / `Saat +` rozetleri yok.
- Deklanşör 72 px; basınca hafif titreşim + shutter.
- Çekim sonrası otomatik olarak önizleme ekranına geçilir.
- Kamera izni yoksa: gerekçe + "İzin ver" + "Ayarları aç".
- Galeri MVP'de yok; canlı kamera zorunlu.

**Durumlar**

| Durum | Görünüm |
| --- | --- |
| İzin yok | "Fotoğraf çekmek için kamerana ihtiyacımız var." + butonlar |
| Çekiliyor | Deklanşör pasif, kısa animasyon |
| Hata | "Fotoğraf çekilemedi. Tekrar dene." |
| Düşük ışık | "Biraz daha ışık iyi olur" ipucu (opsiyonel) |

---

## 3. Fotoğraf önizleme — adım 1/4

**İş:** "İyi çıktı mı?"

```
┌──────────────────────────────────────────┐
│ ✕       Fotoğrafı kontrol et      1/4    │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │                                    │  │
│  │              ▮ FOTOĞRAF            │  │
│  │                                    │  │
│  │                                    │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ✓ İhlal net görünüyor                   │
│                                          │
│  ┌──────────────┐   ┌─────────────────┐  │
│  │ Yeniden çek  │   │     Devam →     │  │
│  └──────────────┘   └─────────────────┘  │
│                                          │
└──────────────────────────────────────────┘
```

**Notlar**

- Fotoğraf büyük; altında tek satır kalite ipucu.
- "Yeniden çek" ikincil, "Devam" birincil.
- Fotoğraf cihaz galerisine kaydedilmez.
- Çekim zamanı ve konum arka planda tutulur; kullanıcıya teknik detay gösterilmez.

---

## 4. Konum — adım 2/4

**İş:** "Doğru yerde mi?"

```
┌──────────────────────────────────────────┐
│ ←       Nerede?                   2/4    │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │                                    │  │
│  │          ░░ HARİTA ░░              │  │
│  │                                    │  │
│  │                ▼                   │  │
│  │              pin                   │  │
│  │                                    │  │
│  └────────────────────────────────────┘  │
│                                          │
│  Caferağa Mah., Kadıköy                  │
│  ● Konum iyi                             │
│                                          │
│  [Konumu düzelt]                         │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │            Devam →                 │  │
│  └────────────────────────────────────┘  │
│                                          │
└──────────────────────────────────────────┘
```

**Notlar**

- Pin sürüklenebilir; harita hareket ettikçe pin ortada kalır.
- Adres varsa gösterilir; yoksa "Konum seçildi".
- Doğruluk insan diliyle: "Konum iyi" / "Konum zayıf" / "Konum alınamadı".
- `±5 m` yalnızca geliştirici modunda.
- "Konumu düzelt" haritayı büyütür; "Konumumu kullan" tekrar GPS dener.
- GPS > 50 m ise devam edilebilir ama uyarı: "Konumun zayıf. Haritadan seçebilirsin."

**Durumlar**

| Durum | Görünüm |
| --- | --- |
| GPS iyi | "Konum iyi" + yeşil nokta |
| GPS zayıf | "Konum zayıf" + "Tekrar dene" + "Haritadan seç" |
| İzin yok | Gerekçe + "İzin ver" + "Haritadan seç" |
| Adres yok | "Konum seçildi" + mahalle/bölge varsa göster |

---

## 5. Kategori — adım 3/4

**İş:** "Ne oldu?"

```
┌──────────────────────────────────────────┐
│ ←       Ne oldu?                  3/4    │
│                                          │
│  Emin değilsen en yakın olanı seç;       │
│  uzmanımız düzeltebilir.                 │
│                                          │
│  ┌──────────────────┐ ┌────────────────┐ │
│  │ 🚧               │ │ 🚸             │ │
│  │ Kaldırım işgali  │ │ Yaya geçidi    │ │
│  │ Araç, tezgah...  │ │ ihlali         │ │
│  └──────────────────┘ └────────────────┘ │
│  ┌──────────────────┐ ┌────────────────┐ │
│  │ 🪧               │ │ 🕳️             │ │
│  │ Sabit engel      │ │ Yüzey          │ │
│  │ Direk, konteyner │ │ bozulması      │ │
│  └──────────────────┘ └────────────────┘ │
│  ┌──────────────────┐                    │
│  │ 🚧               │                    │
│  │ Geçici engel     │                    │
│  │ İnşaat, moloz... │                    │
│  └──────────────────┘                    │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │            Devam →                 │  │
│  └────────────────────────────────────┘  │
│                                          │
└──────────────────────────────────────────┘
```

**Notlar**

- 5 kategori; "Diğer" yok. En yakın kategori seçilir, moderatör düzeltebilir.
- Seçili kart: amber çerçeve + sağ üstte onay işareti.
- Kartlar 2 sütun; her kart en az 96 px yüksek.
- AI önerisi Sprint 4'te en üstte "Önerilen" etiketiyle; MVP'de yok.
- "Devam" kategori seçilmeden pasif.

---

## 6. Detay — adım 4/4

**İş:** "Son dokunuş."

```
┌──────────────────────────────────────────┐
│ ←       Son dokunuş               4/4    │
│                                          │
│  (Kaldırım işgali)  değiştir             │
│                                          │
│  Not (isteğe bağlı)                      │
│  ┌────────────────────────────────────┐  │
│  │ Örn. Araç kaldırımı tamamen        │  │
│  │ kapatmış.                          │  │
│  └────────────────────────────────────┘  │
│                                    0/500 │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │ Burada 3 kişi benzer ihbar verdi.  │  │
│  │ [Ben de gördüm]  [Yine de bildir]  │  │
│  └────────────────────────────────────┘  │
│                                          │
│  🔒 Yüzler ve plakalar gizlenir.         │
│     Fotoğrafın yalnızca yetkili          │
│     ekiplere gösterilir.                 │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │         İhbarı gönder             │  │
│  └────────────────────────────────────┘  │
│                                          │
└──────────────────────────────────────────┘
```

**Notlar**

- Mükerrer kartı Sprint 2'de; MVP'de gizli.
- "Ben de gördüm" yeni kayıt açmaz; mevcut ihbara destek ekler.
- "Yine de bildir" yeni kayıt açar; mükerrer skoru arka planda hesaplanır.
- Gizlilik satırı her zaman görünür; kullanıcı "gönder"e basmadan önce bilgilendirilir.
- Gönderim sırasında buton kilitlenir; çift gönderim engellenir.
- Çevrimdışıysa buton "Taslak olarak sakla" olur.

**Durumlar**

| Durum | Görünüm |
| --- | --- |
| Gönderiliyor | Buton "Gönderiliyor…" + spinner |
| Başarılı | Başarı ekranı |
| Çevrimdışı | "Taslak kaydedildi" ekranı |
| Sunucu hatası | "İhbarı gönderemedik" + "Tekrar dene" |
| Doğrulama hatası | Alan altında açıklama; teknik kod yok |

---

## 7. Başarı — takip

**İş:** "Ulaştı mı, şimdi ne olacak?"

```
┌──────────────────────────────────────────┐
│                                          │
│                  ✓                       │
│                                          │
│         İhbarın bize ulaştı              │
│                                          │
│  Takip kodun                             │
│  ┌────────────────────────────────────┐  │
│  │          YY-7K3M9Q                 │  │
│  └────────────────────────────────────┘  │
│  [Kopyala]                               │
│                                          │
│  Şimdi ne olacak?                        │
│                                          │
│  ● Alındı                     şimdi      │
│  ○ İncelenecek                1 iş günü  │
│  ○ Ekibe atanacak                        │
│  ○ Çözülecek                  hedef 5 gün│
│                                          │
│  ┌────────────────────────────────────┐  │
│  │        İhbarlarım'a git            │  │
│  └────────────────────────────────────┘  │
│  [Yakındaki benzerler]                   │
│                                          │
└──────────────────────────────────────────┘
```

**Notlar**

- Takip kodu büyük, kopyalanabilir; `YY-` öneki sabit.
- Zaman çizelgesi yalnızca vatandaşın göreceği olayları içerir.
- "İhbarlarım'a git" birincil; "Yakındaki benzerler" ikincil.
- Çevrimdışıysa bu ekran gösterilmez; "Taslak kaydedildi" gösterilir ve takip kodu gönderim sonrası üretilir.
- Başarı ekranı geri tuşuyla kapatılırsa ana haritaya döner; akış tekrar açılmaz.

---

## 8. İhbarlarım

**İş:** "Ne oldu?"

```
┌──────────────────────────────────────────┐
│  İhbarlarım                       🔍     │
│                                          │
│  (Açık 3)   (Çözüldü 5)   (Tümü 8)       │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │ ┌──────┐  Kaldırım işgali          │  │
│  │ │ ▮    │  Caferağa · 2 gün önce    │  │
│  │ └──────┘  ● Ekibe atandı           │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │ ┌──────┐  Yaya geçidi ihlali       │  │
│  │ │ ▮    │  Moda · 5 gün önce        │  │
│  │ └──────┘  ✓ Çözüldü                │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │ ┌──────┐  Sabit engel              │  │
│  │ │ ▮    │  Fikirtepe · 1 hafta önce │  │
│  │ └──────┘  ○ İnceleniyor            │  │
│  └────────────────────────────────────┘  │
│                                          │
├──────────────────────────────────────────┤
│      Harita        İhbarlarım     Profil │
└──────────────────────────────────────────┘
```

**Notlar**

- Segment kontrolü: Açık / Çözüldü / Tümü.
- Kartta 72 px görsel, kategori, yaklaşık adres, tarih, durum rozeti.
- Çözülen kartlarda küçük "sonrası" görseli (varsa).
- Pull-to-refresh; uygulama öne gelince otomatik yenileme.
- Kayıtlar cihazda tutulur; yeniden kurulumda kaybolabilir. Profil'de takip kodu ile bulma var.

**Durumlar**

| Durum | Görünüm |
| --- | --- |
| Boş | "Henüz ihbarın yok" + "İhbar et" |
| Yükleniyor | 3 kart iskeleti |
| Hata | "İhbarların yüklenemedi" + "Tekrar dene" |
| Çevrimdışı | Son bilinen liste + "Güncel değil" etiketi |

---

## 9. İhbar detayı — zaman çizelgesi

**İş:** "Süreç nerede?"

```
┌──────────────────────────────────────────┐
│ ←   İhbar #YY-7K3M9Q              ⋯     │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │                                    │  │
│  │            ▮ FOTOĞRAF              │  │
│  │                                    │  │
│  └────────────────────────────────────┘  │
│                                          │
│  Kaldırım işgali                         │
│  Caferağa Mah. · 28 Kasım 14:32          │
│  ● Ekibe atandı                          │
│                                          │
│  Süreç                                   │
│  ● Alındı              28 Kas 14:32      │
│  ● İncelendi           28 Kas 16:10      │
│  ● Ekibe atandı        29 Kas 09:05      │
│  ○ Çözüldü                               │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │        Haritada göster             │  │
│  └────────────────────────────────────┘  │
│  [Çözüldü mü?]                           │
│  [Takip kodunu paylaş]                   │
│                                          │
└──────────────────────────────────────────┘
```

**Notlar**

- Görsel anonimleştirilmiş; orijinal yalnızca yetkili panelde.
- Zaman çizelgesi dikey; her olayda tarih/saat.
- Çözüm varsa: çözüm notu + sonrası fotoğrafı + "Çözüldü" rozeti.
- "Çözüldü mü?" geri bildirimi: Evet / Hayır / Emin değilim.
- İç notlar, AI skoru, personel adı gösterilmez.
- "⋯" menüsü: takip kodunu kopyala, yardım, kaydı cihazdan kaldır.

---

## 10. Bildirimler — Sprint 2

**İş:** "Beni ne bekliyor?"

```
┌──────────────────────────────────────────┐
│  Bildirimler              Tümünü ○       │
│                                          │
│  Bugün                                   │
│  ┌────────────────────────────────────┐  │
│  │ ✓  İhbarın çözüldü                 │  │
│  │    Kaldırım işgali · 2 sa önce     │  │
│  └────────────────────────────────────┘  │
│  ┌────────────────────────────────────┐  │
│  │ ●  Ekibe atandı                    │  │
│  │    Yaya geçidi · 5 sa önce         │  │
│  └────────────────────────────────────┘  │
│                                          │
│  Bu hafta                                │
│  ┌────────────────────────────────────┐  │
│  │ ○  İnceleniyor                     │  │
│  │    Sabit engel · 2 gün önce        │  │
│  └────────────────────────────────────┘  │
│                                          │
├──────────────────────────────────────────┤
│  Harita   İhbarlarım   Bildirimler  Profil│
└──────────────────────────────────────────┘
```

**Notlar**

- Dördüncü sekme yalnızca push altyapısı hazır olduğunda açılır.
- Gruplar: Bugün, Bu hafta, Daha önce.
- Okunmamış bildirimde küçük nokta.
- "Tümünü okundu işaretle".
- Boş durum: "Şimdilik yeni bildirim yok."

---

## 11. Profil

**İş:** "Ayarlar ve güven."

```
┌──────────────────────────────────────────┐
│  Profil                                  │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │  Yaya kullanıcısı                  │  │
│  │  Bu cihazda 8 ihbar                │  │
│  └────────────────────────────────────┘  │
│                                          │
│  Takip kodu ile ihbar bul           →    │
│  Bildirimler                        →    │
│  Gizlilik ve KVKK                   →    │
│  Yardım                             →    │
│  Bu cihazdaki verileri temizle      →    │
│                                          │
│  Yaya v0.2.0                             │
│  TÜBİTAK 2209-A                          │
│                                          │
├──────────────────────────────────────────┤
│      Harita        İhbarlarım     Profil │
└──────────────────────────────────────────┘
```

**Notlar**

- Hesap yok; "Yaya kullanıcısı" ve cihazdaki ihbar sayısı.
- "Takip kodu ile ihbar bul" hesapsız sorgulama.
- "Bu cihazdaki verileri temizle" onay ister; sunucudaki kayıt silinmez, yalnızca yerel geçmiş temizlenir.
- Gizlilik metni sade Türkçe; KVKK aydınlatma linki.
- Sürüm ve proje bilgisi.

---

## 12. Taslaklar — çevrimdışı

**İş:** "Gönderemediklerim."

```
┌──────────────────────────────────────────┐
│ ←  Taslaklar                             │
│                                          │
│  İnternet gelince otomatik gönderilir.   │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │ ┌──────┐  Kaldırım işgali          │  │
│  │ │ ▮    │  Bekliyor · 2 dk önce     │  │
│  │ └──────┘  [Tekrar dene]  [Sil]     │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │ ┌──────┐  Sabit engel              │  │
│  │ │ ▮    │  Gönderilemedi · 1 sa önce│  │
│  │ └──────┘  [Tekrar dene]  [Sil]     │  │
│  └────────────────────────────────────┘  │
│                                          │
│  [Tümünü dene]                           │
│                                          │
└──────────────────────────────────────────┘
```

**Notlar**

- "Kuyruk" kelimesi kullanılmaz; "Taslaklar".
- Bekliyor / Gönderilemedi / Gönderiliyor durumları.
- Otomatik gönderim bağlantı geldiğinde ve uygulama öne geldiğinde.
- Başarılı gönderimde taslak kaybolur; İhbarlarım'a düşer.
- Silme onayı: "Taslak ve fotoğraf cihazdan silinsin mi?"

---

## 13. İzin ve hata durumları

### 13.1 Konum izni

```
┌──────────────────────────────────────────┐
│                                          │
│              📍                          │
│                                          │
│      Konumuna ihtiyacımız var            │
│                                          │
│  İhbarı doğru ekibe iletebilmemiz için   │
│  konumunu kullanıyoruz. Konumun yalnızca │
│  yetkili ekiplerle paylaşılır.           │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │            İzin ver                │  │
│  └────────────────────────────────────┘  │
│  [Haritadan seç]                         │
│                                          │
└──────────────────────────────────────────┘
```

### 13.2 Kamera izni

```
┌──────────────────────────────────────────┐
│                                          │
│              📷                          │
│                                          │
│   Fotoğraf çekmek için kamerana          │
│   ihtiyacımız var                        │
│                                          │
│   İhbarın kanıtı yalnızca canlı kamera   │
│   ile çekilir. Galeriden yükleme yok.    │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │            İzin ver                │  │
│  └────────────────────────────────────┘  │
│  [Ayarları aç]                           │
│                                          │
└──────────────────────────────────────────┘
```

### 13.3 Gönderim hatası

```
┌──────────────────────────────────────────┐
│                                          │
│              ⚠                           │
│                                          │
│      İhbarı gönderemedik                 │
│                                          │
│  Bilgileri kontrol edip tekrar dene.     │
│  Fotoğrafın ve notun cihazında duruyor.  │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │            Tekrar dene             │  │
│  └────────────────────────────────────┘  │
│  [Taslak olarak sakla]                   │
│                                          │
└──────────────────────────────────────────┘
```

### 13.4 Boş durum — İhbarlarım

```
┌──────────────────────────────────────────┐
│  İhbarlarım                              │
│                                          │
│              🗺                           │
│                                          │
│         Henüz ihbarın yok                │
│                                          │
│  Sokakta gördüğün bir sorunu             │
│  bildirerek başla.                       │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │            İhbar et                │  │
│  └────────────────────────────────────┘  │
│                                          │
├──────────────────────────────────────────┤
│      Harita        İhbarlarım     Profil │
└──────────────────────────────────────────┘
```

---

## 14. Panel — triyaj kuyruğu

**İş:** "Gelen işi sınıflandır, doğru ekibe ver."

```
┌──────────────────────────────────────────────────────────────┐
│ Yaya Paneli     Triyaj     Harita     Ekipler     Ayarlar    │
├──────────────────────────────────────────────────────────────┤
│  Triyaj kuyruğu                              [Filtreler]     │
│  128 açık · 7 SLA aşımı · 12 mükerrer aday                   │
│                                                              │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐          │
│  │ Yeni (42)    │ │ İnceleniyor  │ │ Atandı (31)  │          │
│  └──────────────┘ └──────────────┘ └──────────────┘          │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ [foto]  Kaldırım işgali · Kadıköy                      │  │
│  │         2 dk önce · AI 0.72 · SLA 18 sa                │  │
│  │         [İncele]  [Ata]  [Mükerrer]                    │  │
│  └────────────────────────────────────────────────────────┘  │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ [foto]  Yaya geçidi ihlali · Moda                      │  │
│  │         8 dk önce · AI 0.91 · SLA 4 sa  ⚠              │  │
│  │         [İncele]  [Ata]  [Mükerrer]                    │  │
│  └────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

**Notlar**

- Odak: triyaj, mükerrer birleştirme, atama.
- SLA aşımı kırmızı; yaklaşan amber.
- AI skoru personel için görünür; vatandaşa gösterilmez.
- "Mükerrer" adayları tek tıkla birleştirme.
- Toplu işlem: seç, ata, kapat.

---

## 15. Panel — ihbar detayı ve atama

**İş:** "Kanıtı gör, karar ver, ekibi ata."

```
┌──────────────────────────────────────────────────────────────┐
│ ←  İhbar #YY-7K3M9Q                          [Ata]  [⋯]     │
├──────────────────────────────────────────────────────────────┤
│ ┌──────────────────────┐   Konum                            │
│ │                      │   Caferağa Mah., Kadıköy           │
│ │      ▮ FOTOĞRAF      │   [Haritada aç]                    │
│ │                      │                                    │
│ └──────────────────────┘   Kaldırım işgali · AI 0.72        │
│                            Vatandaş notu: "Araç kaldırımı    │
│                            tamamen kapatmış."                │
│                                                              │
│  Süreç                                                       │
│  ● Alındı 28 Kas 14:32                                      │
│  ● İncelendi 28 Kas 16:10                                   │
│  ○ Atandı                                                   │
│  ○ Çözüldü                                                  │
│                                                              │
│  ┌──────────────────────┐  ┌──────────────────────────────┐  │
│  │ Birim / ekip       ▾ │  │ SLA: 5 iş günü             ▾ │  │
│  └──────────────────────┘  └──────────────────────────────┘  │
│  [Atamayı kaydet]                                           │
│                                                              │
│  Çözüm                                                       │
│  [Çözüm notu]                                               │
│  [Sonrası fotoğrafı yükle]                                  │
│  [Çözüldü olarak işaretle]                                  │
└──────────────────────────────────────────────────────────────┘
```

**Notlar**

- Orijinal görsel yalnızca yetkili rollerde; varsayılan anonimleştirilmiş.
- AI skoru ve güven gerekçeleri katlanabilir panelde.
- Atama birimi: Park Bahçe, Fen İşleri, Zabıta, Ulaşım, Temizlik.
- SLA kategoriye göre önerilir; yönetici değiştirebilir.
- "Çözüldü" yalnızca çözüm notu + sonrası fotoğrafı ile aktif.
- Vatandaşa gidecek not ayrı alan; iç not ayrı.

---

## 16. Panel — saha ekibi "İşlerim" (mobil web)

**İş:** "Bugün ne yapacağım?"

```
┌──────────────────────────────────────────┐
│  İşlerim                        🔔       │
│                                          │
│  Bugün 4 · Geciken 1                     │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │ Kaldırım işgali                    │  │
│  │ Caferağa · 350 m · SLA 2 sa  ⚠     │  │
│  │ [Yol tarifi]        [Detay]        │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │ Yaya geçidi ihlali                 │  │
│  │ Moda · 1,2 km · SLA 6 sa           │  │
│  │ [Yol tarifi]        [Detay]        │  │
│  └────────────────────────────────────┘  │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │ Sabit engel                        │  │
│  │ Fikirtepe · 2,4 km · SLA 1 gün     │  │
│  │ [Yol tarifi]        [Detay]        │  │
│  └────────────────────────────────────┘  │
│                                          │
├──────────────────────────────────────────┤
│      İşlerim        Geçmiş       Profil  │
└──────────────────────────────────────────┘
```

**Notlar**

- Saha ekibi ayrı native uygulama değil; responsive web panel (PWA).
- Kartta mesafe, SLA, yol tarifi.
- "Detay" → öncesi fotoğraf, adres, vatandaş notu, "İşe başla".
- "Sonrası fotoğrafı" + not → "Çözüldü".
- Çevrimdışıyken son iş listesi görünür; tamamlama kuyruğa alınır.

---

## 17. Panel — dashboard (hedef)

**İş:** "Şehirde ne oluyor, nerede tıkanıyoruz?"

```
┌──────────────────────────────────────────────────────────────┐
│ Yaya Paneli     Dashboard   Triyaj   Harita   Raporlar       │
├──────────────────────────────────────────────────────────────┤
│  Bugün gelen 42 · Açık 128 · SLA aşımı 7 · Çözülen 19        │
│                                                              │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌───────────┐  │
│  │ Yeni       │ │ İnceleniyor│ │ Atandı     │ │ Çözüldü   │  │
│  │ 42         │ │ 31         │ │ 36         │ │ 19        │  │
│  └────────────┘ └────────────┘ └────────────┘ └───────────┘  │
│                                                              │
│  H3 yoğunluk haritası                     Son 7 gün          │
│  ┌────────────────────────────────────┐   ┌───────────────┐  │
│  │        ░░░ HARİTA ░░░              │   │ Kaldırım  48% │  │
│  │      ██  ███  █                    │   │ Geçit     21% │  │
│  │    █████  ██                       │   │ Sabit     17% │  │
│  └────────────────────────────────────┘   └───────────────┘  │
│                                                              │
│  En çok tekrar eden sokaklar                                 │
│  · Caferağa Mah. — 14 ihbar — 3 çözüldü                      │
│  · Moda Mah. — 11 ihbar — 5 çözüldü                          │
└──────────────────────────────────────────────────────────────┘
```

**Notlar**

- Mevcut dashboard AI karar sayılarına odaklı; hedef operasyon + çözüm.
- "AI otomatik kabul oranı" ikincil metrik olarak kalır.
- H3 haritası mevcut altyapıyla beslenir.
- SLA ve çözüm süresi öne çıkar.

---

## 18. Durum matrisi

| Ekran | Yükleniyor | Boş | Hata | Çevrimdışı | İzin yok |
| --- | --- | --- | --- | --- | --- |
| Harita | İskelet + harita placeholder | "Yakında ihbar yok" | "Yüklenemedi" + tekrar dene | Bant + son önbellek | Konum CTA |
| Kamera | — | — | "Fotoğraf çekilemedi" | Çalışır (cihaz) | Gerekçe + ayarlar |
| Konum | "Konum alınıyor" | — | "Konum alınamadı" + haritadan seç | Son konum + uyarı | Gerekçe + haritadan seç |
| Kategori | — | — | — | Çalışır | — |
| Detay | — | — | "Gönderilemedi" + tekrar dene | "Taslak olarak sakla" | — |
| Başarı | — | — | — | Gösterilmez | — |
| İhbarlarım | Kart iskeleti | "Henüz ihbarın yok" | "Yüklenemedi" | Son liste + "Güncel değil" | — |
| İhbar detayı | İskelet | — | "Detay yüklenemedi" | Son önbellek | — |
| Bildirimler | İskelet | "Yeni bildirim yok" | "Yüklenemedi" | Son önbellek | Push izni gerekçesi |
| Profil | — | — | — | Çalışır | — |
| Taslaklar | — | "Taslak yok" | Kart bazlı hata | Çalışır | — |

---

## 19. Etkileşim notları

### 19.1 Kamera ve fotoğraf

- Kamera açılırken son kullanılan flaş ayarı korunur.
- Deklanşör çift dokunuşa karşı kilitlenir.
- Fotoğraf hazırlanırken ("İşleniyor…") kullanıcı bekleme hissi yaşamaz; iskelet/progress.
- Yeniden çekme, önceki fotoğrafı siler; diskte gereksiz dosya bırakmaz.
- Uygulama arka plana giderse kamera oturumu kapanır; dönüşte yeniden açılır.

### 19.2 Konum

- Pin sürüklendiğinde adres 300 ms debounce ile güncellenir.
- "Konumumu kullan" 6 denemeye kadar iyileştirme yapar; kullanıcıya "iyileştiriliyor" gösterilir.
- Haritadan seçim `source=manual`; panelde "elle seçildi" etiketi.
- Konum doğruluğu > 50 m ise gönderim engellenmez; uyarı gösterilir ve manuel seçim önerilir.

### 19.3 Kategori

- Kategori seçimi tek dokunuş; otomatik ilerleme yok (kullanıcı "Devam" der).
- Seçili kategori tekrar dokununca seçim kaldırılmaz; değiştirmek için başka karta dokunulur.
- Klavye açıksa "Devam" butonu klavyenin üstünde kalır.

### 19.4 Gönderim

- Gönderim öncesi son kontrol: fotoğraf var mı, konum var mı, kategori seçili mi.
- Çift gönderim `clientReportId` + buton kilidi ile engellenir.
- Başarılı yanıtta takip kodu yoksa istemci yeniden dener; kullanıcıya "teknik hata" gösterilmez.
- Çevrimdışıysa taslak; "gönderildi" denmez.
- 4xx kalıcı hatada otomatik tekrar yok; kullanıcıya düzeltme yolu gösterilir.

### 19.5 Mükerrer

- Yakındaki benzer ihbar kartı yalnızca kategori seçildikten sonra ve 150 m / 30 gün içinde gösterilir.
- "Ben de gördüm" tek dokunuş; başarıda "Desteğin eklendi" mesajı.
- Aynı cihaz aynı ihbara ikinci kez destek veremez; buton "Destekledin" olur.
- "Yine de bildir" her zaman mümkün; kullanıcı engellenmez.

### 19.6 Zaman çizelgesi

- Yalnızca `visible_to_citizen=true` olaylar.
- Aynı durum tekrar ederse tek satırda en güncel zaman gösterilir.
- Çözüm fotoğrafı yoksa "Çözüldü" gösterilmez; "Kapatıldı" ve neden gösterilir.
- Tarih formatı: bugün için "14:32", bu yıl için "28 Kas 14:32", eski için "28 Kas 2025".

### 19.7 Erişilebilirlik

- Harita pinleri ekran okuyucuda "Kaldırım işgali, ekibe atandı, 120 metre" olarak okunur.
- Kamera ekranında deklanşör "Fotoğraf çek" etiketi; flaş "Flaşı aç/kapat".
- Zaman çizelgesi "list" rolünde; her olay "tamamlandı/bekliyor" olarak okunur.
- Renk körlüğü için durum ikonları: ✓ çözüldü, ● açık, ⚠ gecikmiş.
- Hareket azaltma ayarında başarı animasyonu sadeleşir.

---

## 20. Tasarım kontrol listesi

- [ ] Her ekranda tek bir birincil aksiyon var.
- [ ] Teknik terim (`GPS`, `EXIF`, `API`, `AI skoru`) vatandaş ekranında yok.
- [ ] Her hata için en az bir çıkış yolu var.
- [ ] Her liste için boş durum var.
- [ ] Çevrimdışı durumda "gönderildi" denmiyor.
- [ ] Takip kodu kopyalanabilir.
- [ ] Dokunma hedefleri ≥ 44 px.
- [ ] Kontrast AA.
- [ ] Kamera ve konum izni gerekçeleri açık.
- [ ] Gizlilik notu gönderim öncesi görünür.
- [ ] Mükerrer akışı kullanıcıyı engellemiyor.
- [ ] Zaman çizelgesi yalnızca anlaşılır olayları gösteriyor.
- [ ] Panelde "AI onayı" ile "çözüldü" ayrımı net.
- [ ] Saha ekibi işi tek ekranda kapatabiliyor.
