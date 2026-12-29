// Sitedeki oyunların listesi. Yeni oyun eklemek için buraya bir kayıt ekle
// ve oyunu games/<slug>/ klasörüne koy.
export const games = [
  {
    slug: 'flowers',
    title: 'Flowers',
    genre: 'Tuğla kırma',
    url: 'games/flowers/',
    thumb: 'games/flowers/thumb.svg',
    saveKey: 'hanim-gaming:flowers:v1',
    oldSaveKey: 'hanim-gaming:pirilti:v1', // oyunun eski adı; oyun açılınca yeni anahtara taşınır
  },
];
