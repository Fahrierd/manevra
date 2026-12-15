# Manevra

Günlük manevra oyunları. Her gün herkes aynı parkuru oynar, gece yarısı yenisi gelir.
Telefona uygulama gibi kurulur (PWA) ve ilk açılıştan sonra **tamamen internetsiz** çalışır.

| Oyun | Ne yapıyorsun |
|---|---|
| **Viraj** | Her gün üretilen parkurda kontrol noktalarından geçip en iyi süreyi yap (asfalt/toprak/buz, rampa, hayalet araç). |
| **Geri Geri** | Kamyonetle römorku geri geri park et: kamp alanı, tekne rampası, yükleme peronu, ahır. |
| **Pist** | Rüzgar, türbülans ve sis altında uçağı PAPI ışıklarına bakarak yumuşak indir. |
| **Vinç** | Sallanan konteynerleri gemide doğru yuvaya yerleştir. |
| **Feribot** | Araçları şeritlere yükle, gemiyi yan yatırmadan hepsini sığdır. |
| **Rota** | Nehir ve köprüleri olan haritada en kısa dağıtım rotasını bul (optimale göre puan). |
| **Tempo** | Yokuşlu, rüzgarlı parkurda enerjini yönet, sabit tempolu tavşanı geç. |
| **Forklift** | Arkadan dönen forkliftle paletleri dar raflara yerleştir. |

## Telefona kurma
- **iPhone (Safari):** siteyi aç → Paylaş → *Ana Ekrana Ekle*.
- **Android (Chrome):** siteyi aç → menü → *Uygulamayı yükle* / *Ana ekrana ekle*.

Kurduktan sonra bir kez açman yeterli, sonra uçak modunda da oynanır.

## Yerelde çalıştırma
Derleme adımı yok, düz HTML + JS modülleri:
```bash
python3 -m http.server 8000
# http://localhost:8000
```

## Bir dosyayı değiştirince
Service worker'ın yeni sürümü telefona dağıtması için:
```bash
python3 build.py   # sw.js içindeki dosya listesini ve sürümü yeniler
git commit -am "..." && git push
```

## Yapı
```
index.html, css/style.css
js/core.js        günlük tohum (seed), RNG, kayıt, seri, istatistik
js/app.js         hub, oyun kartları, sonuç ekranı, paylaşım
js/controls.js    dokunmatik direksiyon / pedal / kol kontrolleri + klavye
js/three-kit.js   3B low-poly yardımcılar (Three.js)
js/lot-kit.js     manevra oyunları için çarpışma ve sahne parçaları
js/canvas-kit.js  2B oyun yardımcıları
games/*.js        her oyun tek dosya: scenario(seed) + create(root, ctx)
js/registry.js    oyun listesi
vendor/           three.js (yerel kopya, internetsiz çalışsın diye)
```

Yeni oyun eklemek: `games/` altına aynı arayüzde bir dosya yaz, `js/registry.js`'e ekle, `python3 build.py` çalıştır.

## Mağazaya çıkarmak (ileride)
Aynı kod [Capacitor](https://capacitorjs.com) ile App Store / Play Store paketine çevrilebilir:
```bash
npm i @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
npx cap init Manevra com.fahri.manevra --web-dir .
npx cap add ios && npx cap add android
```

## Günlük bulmacalar nasıl değişiyor?
Sunucu yok. Her cihaz bugünün tarihinden bir gün numarası hesaplar (13 Aralık 2026 = #1) ve
`oyun adı + gün numarası`ndan bir tohum (seed) üretir. Oyunların üreticileri (parkur, senaryo, rüzgar,
kuyruk...) bu tohumla çalışan sabit bir rastgele sayı üreteci kullanır; bu yüzden herkesin telefonunda,
internetsiz bile, aynı gün birebir aynı bulmaca çıkar. Gece yarısı (cihazın saatine göre) numara artar.

## Online skor tablosu (Supabase, ücretsiz)
1. supabase.com'da yeni proje aç.
2. SQL Editor'da şunu çalıştır:
```sql
create table public.scores (
  id bigint generated always as identity primary key,
  game text not null check (char_length(game) <= 20),
  day int not null check (day between 1 and 100000),
  name text not null check (char_length(name) between 1 and 16),
  device text not null check (char_length(device) <= 40),
  score double precision not null,
  headline text check (char_length(headline) <= 30),
  created_at timestamptz default now()
);
alter table public.scores enable row level security;
create policy "herkes okur" on public.scores for select using (true);
create policy "herkes ekler" on public.scores for insert with check (true);
create index scores_game_day on public.scores (game, day);
```
3. Project Settings → API Keys'ten **Project URL** ve **publishable** anahtarı `js/config.js` içine yaz
   (şu an bağlı proje: `krobsmjhxxdhkhmuezia`),
   `python3 build.py` çalıştır, push et.
