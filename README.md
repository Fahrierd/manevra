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
