import { games } from './games.js';

const grid = document.getElementById('games');
const fmt = new Intl.NumberFormat('tr-TR');

function bestScore(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null');
    return data && Number.isFinite(data.best) && data.best > 0 ? data.best : 0;
  } catch {
    return 0;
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
  body.append(el('p', 'card-desc', game.desc));

  const foot = el('div', 'card-foot');
  const best = bestScore(game.saveKey);
  foot.append(el('span', 'card-best', best ? `En iyi skor: ${fmt.format(best)}` : 'Henüz oynanmadı'));
  foot.append(el('span', 'card-play', 'Oyna'));
  body.append(foot);

  card.append(art, body);
  grid.append(card);
}

const soon = el('div', 'card card-soon');
const soonBody = el('div', 'card-body');
soonBody.append(el('p', 'card-genre', 'Yakında'));
soonBody.append(el('h3', 'card-title', 'Sıradaki oyun'));
soonBody.append(el('p', 'card-desc', 'Canın ne oynamak isterse söyle, buraya eklensin.'));
soon.append(soonBody);
grid.append(soon);
