// app.js — Uygulamanın beyni: sayfa yönlendirme (router), üst menü,
// tarih takibi (gece yarısı gün değişimi), görsel yedekleri, favori düğmeleri.
import { api } from './api.js';
import { state, clearTimers } from './state.js';
import { longDate, esc, setServerTime } from './utils.js';
import { favorites } from './store.js';
import { errorBox, loader } from './components.js';

// Adres → sayfa modülü eşlemesi (hash tabanlı: #/takim/611 gibi)
const routes = [
  [/^\/$/, 'home'],
  [/^\/fikstur$/, 'fixtures'],
  [/^\/ligler$/, 'leagues'],
  [/^\/lig\/(\d+)$/, 'league'],
  [/^\/puan-durumu(?:\/(\d+))?$/, 'standings'],
  [/^\/takimlar$/, 'teams'],
  [/^\/takim\/(\d+)$/, 'team'],
  [/^\/oyuncular$/, 'leaders'],
  [/^\/oyuncu\/(\d+)$/, 'player'],
  [/^\/mac\/(\d+)$/, 'match'],
  [/^\/transferler$/, 'transfers'],
  [/^\/haberler$/, 'news'],
  [/^\/favoriler$/, 'favorites'],
  [/^\/karsilastir\/(takim|oyuncu)$/, 'compare'],
  [/^\/stadyum\/(\d+)$/, 'venue'],
  [/^\/ara$/, 'search'],
];

const main = document.getElementById('main');
let currentPath = null;

function parseHash() {
  const raw = location.hash.slice(1) || '/';
  const [path, q = ''] = raw.split('?');
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(q)) };
}

async function render() {
  clearTimers();
  const { path, query } = parseHash();
  const match = routes.map(([re, name]) => [path.match(re), name]).find(([m]) => m);
  setActiveNav(path);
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

function setActiveNav(path) {
  document.querySelectorAll('.nav a').forEach(a => {
    const href = a.getAttribute('href').slice(1);
    a.classList.toggle('active', href === '/' ? path === '/' : path.startsWith(href));
  });
  document.body.classList.remove('nav-open');
}

function paintToday() {
  const el = document.getElementById('today-label');
  if (el && state.meta) el.innerHTML = `<b>Bugün</b> ${esc(longDate(state.meta.today))} · <span class="muted">Türkiye saati</span>`;
}

// ---- Gün değişimi takibi ----
// Sunucu her istekte "bugün"ü Türkiye saatine göre yeniden hesaplar.
// Site açık kalırsa her dakika kontrol ederiz; gece yarısı geçince
// sayfa kendiliğinden yeni günün maçlarına geçer.
async function refreshMeta() {
  try {
    const meta = await api('/meta');
    const changed = state.meta && meta.today !== state.meta.today;
    state.meta = meta;
    setServerTime(meta.serverTime);
    paintToday();
    if (changed) {
      window.dispatchEvent(new CustomEvent('daychange', { detail: meta.today }));
      const { path, query } = parseHash();
      // Kullanıcı belirli bir tarih seçmediyse "bugün" görünümünü yenile
      if (path === '/' || (path === '/fikstur' && !query.tarih)) render();
    }
  } catch { /* bir sonraki denemede tekrar */ }
}

// ---- Global olaylar ----
// Kırık logo/fotoğraf → takım/oyuncu kısaltmasıyla değiştir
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

document.getElementById('search-form').addEventListener('submit', e => {
  e.preventDefault();
  const q = e.target.q.value.trim();
  if (q) location.hash = '#/ara?q=' + encodeURIComponent(q);
});

window.addEventListener('hashchange', render);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshMeta(); });

(async function start() {
  try {
    state.meta = await api('/meta');
    setServerTime(state.meta.serverTime);
  } catch (err) {
    main.innerHTML = `<div class="page">${errorBox(err)}</div>`;
    return;
  }
  paintToday();
  if (!state.meta.hasKey) document.getElementById('setup-banner').hidden = false;
  setInterval(refreshMeta, 60 * 1000);
  render();
})();
