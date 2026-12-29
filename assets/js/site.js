import { games } from './games.js';

const grid = document.getElementById('games');
const fmt = new Intl.NumberFormat('tr-TR');

/** Oyunun kaydından ana sayfada gösterilecek özet: en iyi skor ve (varsa) toplanan çiçekler. */
function progress(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null');
    if (!data || typeof data !== 'object') return '';
    const parts = [];
    let flowers = 0;
    if (data.stars && typeof data.stars === 'object') {
      for (const n of Object.values(data.stars)) if (Number.isInteger(n) && n > 0) flowers += n;
    }
    if (flowers > 0) parts.push(`${fmt.format(flowers)} çiçek`);
    if (Number.isFinite(data.best) && data.best > 0) parts.push(fmt.format(data.best));
    return parts.join(' · ');
  } catch {
    return '';
  }
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

for (const game of games) {
  const card = el('a', 'card');
  card.href = game.url;

  const art = el('div', 'card-art');
  const img = el('img');
  img.src = game.thumb;
  img.alt = '';
  img.loading = 'lazy';
  art.append(img);
  if (game.badge) art.append(el('span', 'badge', game.badge));

  const body = el('div', 'card-body');
  body.append(el('p', 'card-genre', game.genre));
  body.append(el('h3', 'card-title', game.title));
  if (game.desc) body.append(el('p', 'card-desc', game.desc));

  const foot = el('div', 'card-foot');
  foot.append(el('span', 'card-best', progress(game.saveKey) || (game.oldSaveKey ? progress(game.oldSaveKey) : '')));
  foot.append(el('span', 'card-play', 'Oyna'));
  body.append(foot);

  card.append(art, body);
  grid.append(card);
}

