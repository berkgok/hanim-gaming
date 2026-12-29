# Hanım Gaming

Kullanıcının eşi için yapılan, tarayıcıdan (özellikle telefondan) oynanan oyunların sitesi.
Site ve oyunların dili Türkçe.

## Yapı

- `index.html`, `assets/` — oyun listesi (ana sayfa). Oyunlar `assets/js/games.js` içindeki listeden çizilir.
- `games/<slug>/` — her oyun kendi klasöründe, kendi `index.html`'i ile bağımsız çalışır.
- `tools/serve.py` — yerel sunucu (`.claude/launch.json` → `hanim-gaming`, port 5173). `--lan` ile aynı Wi-Fi'daki telefondan açılır.
- `.claude/skills/` — oyun geliştirme skill'leri (Apache-2.0, `gamedev-skills/awesome-gamedev-agent-skills`). Yeni oyun ya da oyun işi öncesi `router` skill'inden başla.

## Yayın

- GitHub Pages, `main` dalının kökünden yayınlar: `main`'e push edilen her değişiklik birkaç dakikada canlıya çıkar.
- `.nojekyll` dosyası kalmalı (dosyalar olduğu gibi sunulsun diye).
- `tools/build_site.py` yalnızca sürükle-bırak barındırmalar (Netlify, Cloudflare) için temiz bir `yayin/` klasörü üretir; GitHub Pages için gerekmez.
- Netlify'ın ücretsiz planı sayfaya kapatılamayan bir rozet ekliyor ve telefonda parmak alanını kapatıyor; bu yüzden kullanılmıyor.

## Kurallar

- Build adımı ve bağımlılık yok: düz HTML/CSS/ES modülleri. Statik barındırmaya (alt klasörde bile) uysun diye bütün yollar göreli.
- Dışarıdan font, script ya da görsel yüklenmez; sesler Web Audio ile üretilir.
- Önce telefon: dik ekran, dokunmatik, `touch-action`, güvenli alan boşlukları, en az 44px dokunma hedefleri.
- Kayıtlar `localStorage`'da `hanim-gaming:<slug>:v<n>` anahtarıyla tutulur; ana sayfa en iyi skoru oradan okur.
- Yeni oyun eklemek: `games/<slug>/` klasörünü oluştur, `assets/js/games.js`'e kayıt ekle.
- Var olan bir oyunun adını, karakterlerini, bölümlerini ya da görünümünü kopyalama; tür ve mekanik serbest, kimlik özgün olmalı.

## Test

Simülasyon mantığı çizimden ayrı tutulur (`games/pirilti/js/world.js` gibi), böylece tarayıcı konsolunda
hızlandırılmış bot ile bütün bölümler denenebilir. Sonra gerçek fare/dokunma/klavye olaylarıyla,
masaüstü ve 375×812 görünümde oynayarak doğrula. Tarayıcı paneli gizliyken sayfa yavaşlar; fps ölçümü için paneli göster.
