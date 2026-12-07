// app.js — Sayfa yönlendirme (router), tarih takibi ve ortak olaylar.
// Bu sürüm tamamen tarayıcıda çalışır (sunucu gerekmez), bu yüzden
// GitHub Pages üzerinden doğrudan açılabilir.
import { state, clearTimers } from './state.js';
import { longDate, esc, istanbulYmd } from './utils.js';
import { favorites } from './store.js';
import { errorBox, loader } from './components.js';
import { LEAGUES, cancelPending } from './data.js';

const routes = [
  [/^\/$/, 'home'],
  [/^\/fikstur$/, 'fixtures'],
  [/^\/puan-durumu(?:\/(\d+))?$/, 'standings'],
  [/^\/takimlar$/, 'teams'],
  [/^\/takim\/(\d+)$/, 'team'],
  [/^\/oyuncu\/(\d+)$/, 'player'],
  [/^\/mac\/(\d+)$/, 'match'],
  [/^\/favoriler$/, 'favorites'],
];

const main = document.getElementById('main');
let currentPath = null;

// "Bugün" her zaman Türkiye saatine göre, sayfa her açıldığında yeniden hesaplanır.
function buildMeta() {
  return {
    today: istanbulYmd(),
    range: { from: '2026-12-01', to: '2027-01-31' },
    leagues: LEAGUES,
    seasonLabel: '2026/2027',
    liveRefreshSeconds: 120,
  };
}

function parseHash() {
  const raw = location.hash.slice(1) || '/';
  const [path, q = ''] = raw.split('?');
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(q)) };
}

async function render() {
  clearTimers();
  cancelPending(); // önceki sayfanın bekleyen isteklerini iptal et
  const { path, query } = parseHash();
  const match = routes.map(([re, name]) => [path.match(re), name]).find(([m]) => m);
  document.querySelectorAll('.nav a').forEach(a => {
    const href = a.getAttribute('href').slice(1);
    a.classList.toggle('active', href === '/' ? path === '/' : path.startsWith(href));
  });
  document.body.classList.remove('nav-open');
  if (path !== currentPath) window.scrollTo(0, 0);
  currentPath = path;
  if (!match) { main.innerHTML = '<div class="page"><h1>Sayfa bulunamadı</h1><a class="btn" href="#/">Ana sayfaya dön</a></div>'; return; }
  const [m, name] = match;
  main.innerHTML = loader();
  try {
    const mod = await import(`./pages/${name}.js`);
    await mod.render(main, m.slice(1), query);
  } catch (err) {
    console.error(err);
    main.innerHTML = `<div class="page">${errorBox(err)}</div>`;
  }
}

function paintToday() {
  document.getElementById('today-label').innerHTML =
    `<b>Bugün</b> ${esc(longDate(state.meta.today))} · <span class="muted">Türkiye saati</span>`;
}

// Site açık kalırsa her dakika tarih kontrol edilir; gece yarısı geçince
// ana sayfa ve fikstür kendiliğinden yeni güne geçer.
function checkDay() {
  const t = istanbulYmd();
  if (t === state.meta.today) return;
  state.meta.today = t;
  paintToday();
  const { path, query } = parseHash();
  if (path === '/' || (path === '/fikstur' && !query.tarih)) render();
}

// Kırık logo/fotoğraf → kısaltma rozeti
document.addEventListener('error', e => {
  const t = e.target;
  if (t.tagName === 'IMG' && t.dataset.fallback !== undefined) {
    const span = document.createElement('span');
    span.className = t.className + ' fallback';
    span.textContent = t.dataset.fallback;
    span.setAttribute('aria-label', t.alt);
    t.replaceWith(span);
  }
}, true);

document.addEventListener('click', e => {
  const fav = e.target.closest('[data-fav-team]');
  if (fav) {
    e.preventDefault();
    const on = favorites.toggleTeam(JSON.parse(fav.dataset.favTeam));
    fav.classList.toggle('on', on);
    fav.setAttribute('aria-pressed', on);
    const s = fav.querySelector('span'); if (s) s.textContent = on ? 'Favorilerde' : 'Favorilere ekle';
    return;
  }
  if (e.target.closest('[data-action="retry"]')) render();
  if (e.target.closest('.menu-toggle')) document.body.classList.toggle('nav-open');
});

window.addEventListener('hashchange', render);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });

state.meta = buildMeta();
paintToday();
setInterval(checkDay, 60 * 1000);
render();
