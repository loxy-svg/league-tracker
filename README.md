# League Tracker — 2026/2027 Sezonu

Trendyol Süper Lig, Premier League, La Liga, Serie A, Bundesliga ve Ligue 1 için canlı skor, fikstür, puan durumu, kadro, oyuncu, transfer ve haber platformu.

## 🌐 Canlı site: https://loxy-svg.github.io/league-tracker/

Linke tıklayınca site doğrudan açılır, kurulum gerekmez. Bu sürüm `docs/` klasöründedir; tamamen tarayıcıda çalışır, verileri kayıt gerektirmeyen ücretsiz **TheSportsDB** kaynağından canlı olarak alır ve GitHub Pages ile yayınlanır.

| | `docs/` (canlı site) | `server/` + `public/` (tam sürüm) |
|---|---|---|
| Nasıl açılır | Link ile, doğrudan | `npm start` ile kendi bilgisayarında |
| Veri kaynağı | TheSportsDB (anahtarsız) | API-Football (ücretsiz API anahtarı gerekir) |
| Sınırlar | Lig başına günde en fazla 3 maç, puan tablosunda ilk 5 takım, dakika dakika canlı skor yok | Kadro, oyuncu istatistikleri, transferler, gol krallığı dahil |

Aşağıdaki kurulum adımları **tam sürüm** içindir.

---

Sitede **hiç sabit veya uydurma veri yoktur.** Bütün maç, takım ve oyuncu verileri her seferinde gerçek bir futbol API'sinden (API-Football) alınır. Veri alınamazsa site bunu açıkça söyler ve tahmini skor göstermez.

---

## 1. Kurulum (adım adım)

**Gerekenler:** [Node.js](https://nodejs.org) **22.13 veya daha yeni** bir sürüm. Kontrol etmek için terminalde `node -v` yazın.

1. **API anahtarı alın**
   - https://dashboard.api-football.com adresinden ücretsiz hesap açın (kredi kartı istenmez).
   - Sol menüden **Account → My Access** bölümüne gidin ve anahtarınızı kopyalayın.

2. **Proje klasöründe terminali açın ve paketleri kurun**
   ```bash
   npm install
   ```

3. **`.env` dosyasını oluşturun**
   - `.env.example` dosyasını kopyalayıp adını `.env` yapın.
   - `API_FOOTBALL_KEY=` satırına kendi anahtarınızı yapıştırın.

4. **Siteyi çalıştırın**
   ```bash
   npm start
   ```
   Tarayıcıda **http://localhost:3000** adresini açın.

5. **Testleri çalıştırın (isteğe bağlı)**
   ```bash
   npm test
   ```

---

## 2. ÖNEMLİ: API planı hakkında dürüst bilgi

| Konu | Durum |
|---|---|
| 6 lig, fikstür, canlı skor, puan durumu, logolar, oyuncu fotoğrafları, kadrolar, oyuncu istatistikleri, transferler, maç istatistikleri, H2H, stadyum | API-Football bunların hepsini sağlıyor. |
| **Ücretsiz planın sınırı** | Günde **100 istek**. Site bu yüzden güçlü bir önbellek kullanır (aşağıya bakın). |
| **Ücretsiz planın sezon erişimi** | API-Football geçmişte ücretsiz planda yalnızca bazı eski sezonlara izin veriyordu. Anahtarınız 2026 sezonuna erişemiyorsa site **"Kullanılan API planı bu sezona erişim vermiyor"** uyarısı gösterir. Bu durumda en ucuz ücretli plan (Pro) gerekir. |
| Haberler | API-Football haber vermez. Haberler Habertürk Spor ve BBC Sport'un **RSS akışlarından** alınır ve orijinal habere bağlantı verir. |
| Hakem bilgisi | API yalnızca hakemin **adını** verir; hakem istatistikleri gösterilmez. |
| Maç bildirimleri | Tarayıcı bildirimi olarak çalışır; **site bir sekmede açıkken** favori takımların gol/başlama/bitiş anlarında bildirim gelir. |

---

## 3. Tarih sistemi nasıl çalışıyor? (projenin en önemli kısmı)

- "Bugün" **her istekte** Türkiye saatine (`Europe/Istanbul`) göre yeniden hesaplanır (`server/lib/time.js`). Kodda hiçbir yerde sabit tarih yoktur.
- Ana sayfa her açıldığında o günün maçlarını gösterir. 7 Aralık'ta 7 Aralık, 8 Aralık'ta 8 Aralık maçları.
- **Site açık kalırsa** tarayıcı her dakika sunucuya "bugün hangi gün?" diye sorar. Gece yarısı geçince sayfa **kendiliğinden** yeni güne geçer, dünün maçları **"Geçmiş Maçlar · Dün"** bölümüne iner.
- Önbellekte her günün verisi **kendi tarihiyle** saklanır, bu yüzden günler birbirine karışamaz.
- Gece yarısını geçen maçlar (örn. TSİ 02:30) Türkiye saatine göre doğru güne yerleştirilir.
- Fikstür şimdilik **1 Aralık 2026 – 31 Ocak 2027** ile sınırlıdır (`.env` içinden `FIXTURE_FROM` / `FIXTURE_TO` ile değiştirilebilir).

### Önbellek (API limitini korumak için)

| Veri | Ne kadar süre saklanır |
|---|---|
| Bugünün maçları (canlı maç varken) | `LIVE_TTL` saniye (varsayılan 60; ücretsiz planda 300 önerilir) |
| Bugünün maçları (canlı maç yokken) | 30 dakika |
| Dünün / geçmiş günlerin maçları | Bütün maçlar bitmişse kalıcı, bitmemiş maç varsa 10 dk |
| Puan durumu | 30 dk **veya** o ligde yeni bir maç biter bitmez yenilenir |
| Kadrolar / takım bilgisi / transferler | 12–24 saat |

Veri sağlayıcısına ulaşılamazsa elimizdeki son veri **sarı bir uyarıyla** ("Güncel veri alınamadı… X dakika önce alınmıştır") gösterilir; asla güncelmiş gibi gösterilmez.

### Otomatik test

`npm test` şunları kontrol eder (gerçek API'yi harcamadan, test sunucusuyla):
- 7 Aralık → 7 Aralık maçları, 8 Aralık → 8 Aralık maçları, 9 Aralık → 9 Aralık maçları
- Dünün maçlarının skorlarıyla "geçmiş" olarak durması
- Gece yarısını geçen maçın doğru güne konması
- Önbelleğin API limitini koruması
- Aralık dışı tarihlerin reddedilmesi
- API çökerse sahte veri gösterilmemesi
- API anahtarının ön yüz dosyalarında olmaması

---

## 4. Klasör yapısı

```
league-tracker/
├── server/                  ← BACKEND (Node.js + Express)
│   ├── server.js            ← Giriş noktası, siteyi yayınlar
│   ├── config.js            ← Ayarlar: ligler, sezon, önbellek süreleri
│   ├── routes/api.js        ← /api/... adresleri (fikstür, puan durumu, takım…)
│   └── lib/
│       ├── time.js          ← Türkiye saatine göre "bugün" hesabı
│       ├── db.js            ← SQLite veritabanı (önbellek + API kullanım sayacı)
│       ├── apiFootball.js   ← API-Football ile konuşan katman (anahtar SADECE burada)
│       └── news.js          ← RSS haber okuyucu
├── public/                  ← FRONTEND (HTML, CSS, JavaScript)
│   ├── index.html           ← Tek sayfa iskeleti + menü
│   ├── css/style.css        ← Bütün tasarım
│   ├── img/                 ← Logo
│   └── js/
│       ├── app.js           ← Sayfa yönlendirme + gün değişimi takibi
│       ├── api.js           ← Sunucuya istek atan fonksiyon
│       ├── components.js    ← Maç satırı, puan tablosu gibi tekrar eden parçalar
│       ├── store.js         ← Favoriler + bildirimler
│       ├── utils.js         ← Tarih biçimleme, güvenli HTML, görsel yedeği
│       └── pages/           ← Her sayfa ayrı dosya
│           ├── home.js  fixtures.js  standings.js  league.js  leagues.js
│           ├── teams.js  team.js  player.js  leaders.js  match.js
│           ├── transfers.js  news.js  favorites.js  compare.js
│           └── venue.js  search.js
├── tests/                   ← Otomatik testler (sahte API SADECE burada)
├── data/                    ← Veritabanı dosyası (otomatik oluşur)
├── .env.example             ← Ayar şablonu
└── package.json
```

### Bir istek nasıl akıyor?

```
Tarayıcı  →  /api/fixtures?date=2026-12-08  →  server/routes/api.js
                                                   ↓
                                    Önbellekte taze var mı? (SQLite)
                                      ├─ Evet → hemen döndür
                                      └─ Hayır → API-Football'a sor → kaydet → döndür
```

API anahtarı yalnızca sunucudadır. Tarayıcı API-Football'a doğrudan **hiç** bağlanmaz. Bu yüzden anahtar kimse tarafından görülemez.

---

## 5. Sayfalar

| Adres | Sayfa |
|---|---|
| `#/` | Ana sayfa: bugünün/canlı maçlar, puan durumu, haberler, gelecek maçlar, dünün sonuçları |
| `#/fikstur` | Günlük fikstür: önceki/sonraki gün, takvim, Bugüne Dön, lig ve durum filtreleri |
| `#/puan-durumu/203` | 6 ligin puan tabloları (son 5 maç formu dahil) |
| `#/lig/39` | Lig sayfası: tablo, Aralık/Ocak fikstürü, gol ve asist krallığı |
| `#/takimlar`, `#/takim/611` | Takım listesi ve profili (kadro, teknik direktör, istatistik, maçlar, transferler) |
| `#/oyuncular`, `#/oyuncu/ID` | Gol/asist krallığı ve oyuncu profili |
| `#/mac/ID` | Maç merkezi: özet, istatistikler, ilk 11 + saha dizilişi + yedekler, H2H |
| `#/transferler` | Transfer merkezi (gelen/giden oyuncular) |
| `#/haberler` | Haberler (favori takıma göre filtrelenebilir) |
| `#/favoriler` | Favori takımlar/ligler + bildirim ayarı |
| `#/karsilastir/takim`, `#/karsilastir/oyuncu` | Karşılaştırma ekranları |
| `#/stadyum/ID`, `#/ara?q=...` | Stadyum bilgisi, arama |

Kırık bir logo veya fotoğraf otomatik olarak takımın/oyuncunun **baş harflerinden** oluşan bir rozete dönüşür.

---

## 6. Sık karşılaşılan sorunlar

- **"API anahtarı tanımlı değil"** → `.env` dosyası yok ya da adı yanlış (`.env.example` değil `.env` olmalı). Sunucuyu yeniden başlatın.
- **"Kullanılan API planı bu sezona erişim vermiyor"** → Anahtarınızın planı 2026 sezonunu kapsamıyor. API panelinizden kontrol edin.
- **"İstek limiti doldu"** → Ücretsiz planda günlük 100 istek bitti. Sayaç her gün 03:00'te (TSİ) sıfırlanır. `.env` içinde `LIVE_TTL=300` yapın.
- **`node:sqlite` hatası** → Node.js sürümünüz eski. 22.13 veya üstünü kurun.
