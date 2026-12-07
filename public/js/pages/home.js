// pages/home.js — Ana sayfa
// Açıldığında Türkiye saatine göre BUGÜNÜN maçlarını gösterir.
// Dünün maçları "Geçmiş Maçlar" bölümüne, yarının maçları "Gelecek Maçlar"a gider.
import { api } from '../api.js';
import { state, addTimer } from '../state.js';
import { esc, img, longDate, shortDate, hhmm, addDays, dateOfTs, ago } from '../utils.js';
import { matchRow, standingsTable, panel, icon, loader, errorBox, freshness, leagueTabs } from '../components.js';
import { notifications, favorites } from '../store.js';

const BALL = `<svg viewBox="0 0 200 200" aria-hidden="true"><defs>
  <radialGradient id="bg" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#f4f2ff"/><stop offset=".55" stop-color="#b9b2e8"/><stop offset="1" stop-color="#3b2f86"/></radialGradient></defs>
  <circle cx="100" cy="100" r="92" fill="url(#bg)"/>
  <g fill="#2a2166" opacity=".85"><path d="M100 62l24 17-9 28H85l-9-28z"/><path d="M38 70l22-6 14 22-10 22-25-4c-6-11-6-23-1-34z"/>
  <path d="M162 70c5 11 5 23-1 34l-25 4-10-22 14-22z"/><path d="M72 150l13-24h30l13 24c-17 12-39 12-56 0z"/><path d="M84 12c11-3 21-3 32 0l-4 20H88z"/></g>
  <g stroke="#2a2166" stroke-width="2" opacity=".5" fill="none"><path d="M88 32l-12 47M112 32l12 47M60 64L40 40M140 64l20-24M64 108l8 42M136 108l-8 42M39 104l-20 10M161 104l20 10"/></g>
</svg>`;

export async function render(el, _params, query) {
  const today = state.meta.today;
  const inRange = d => d >= state.meta.range.from && d <= state.meta.range.to;
  const favLeague = favorites.get().leagues[0];
  const leagueId = Number(query.lig) || favLeague || state.meta.leagues[0].id;

  el.innerHTML = `
    <section class="hero">
      <div class="hero-ball">${BALL}</div>
      <div class="today-big">${icon.cal}<span>${esc(longDate(today))}</span></div>
      <h1>Futbolun Nabzı<span>Burada Atıyor!</span></h1>
      <p>Güncel skorlar, fikstürler ve daha fazlası — ${esc(state.meta.seasonLabel)} sezonu.</p>
      <a class="btn" href="#/fikstur?durum=canli">Canlı Maçları Gör ${icon.arrow}</a>
    </section>
    ${leagueTabs(leagueId, l => `#/?lig=${l.id}`)}
    <div class="grid g-home">
      <div id="today-panel"></div>
      <div id="standings-panel"></div>
    </div>
    <div class="grid g-home" style="margin-top:22px">
      <div id="news-panel"></div>
      <div id="upcoming-panel"></div>
    </div>
    <div style="margin-top:22px" id="past-panel"></div>`;

  if (!inRange(today)) {
    el.querySelector('#today-panel').innerHTML = panel('Bugünün Maçları',
      `<div class="empty">Bugün (${esc(longDate(today))}) fikstür gösterim aralığının dışında. Şu an ${esc(state.meta.range.from)} – ${esc(state.meta.range.to)} arası gösteriliyor.</div>`);
  } else {
    loadToday(el, today);
    // Canlı skorlar: sunucu önbelleği belirlediği aralıkta API'ye gider;
    // biz her 60 sn'de sunucuya soruyoruz (API limitini sunucu korur).
    addTimer(setInterval(() => loadToday(el, today, true), Math.max(30, state.meta.liveRefreshSeconds) * 1000));
  }
  loadStandings(el, leagueId);
  loadNews(el);
  loadUpcoming(el, today, inRange);
  loadPast(el, today, inRange);
}

async function loadToday(el, today, silent = false) {
  const box = el.querySelector('#today-panel');
  if (!box) return;
  if (!silent) box.innerHTML = panel('Bugünün Maçları', loader());
  try {
    const r = await api(`/fixtures?date=${today}`);
    if (r.date !== state.meta.today) return; // gün bu arada değiştiyse app.js yeniden çizer
    notifications.check(r.fixtures);
    const live = r.fixtures.filter(f => f.status.group === 'live');
    const order = { live: 0, scheduled: 1, other: 2, finished: 3 };
    const list = [...r.fixtures].sort((a, b) => order[a.status.group] - order[b.status.group] || a.timestamp - b.timestamp);
    const title = live.length ? `Canlı Maçlar (${live.length}) · Bugün` : 'Bugünün Maçları';
    box.innerHTML = panel(title,
      (r.stale ? freshness(r) : '') +
      (list.length ? list.slice(0, 12).map(f => matchRow(f)).join('') : `<div class="empty">Bugün takip edilen 6 ligde maç yok.</div>`),
      { iconHtml: '<span class="live-dot"></span>', link: { href: '#/fikstur', text: `Tüm Maçları Gör (${list.length})` }, extra: r.stale ? '' : freshness(r) });
  } catch (err) {
    if (!silent) box.innerHTML = panel('Bugünün Maçları', errorBox(err));
  }
}

async function loadStandings(el, leagueId) {
  const box = el.querySelector('#standings-panel');
  box.innerHTML = panel('Puan Durumu', loader());
  try {
    const r = await api(`/standings/${leagueId}`);
    box.innerHTML = panel(`Puan Durumu`, `<div class="group-h">${img(`https://media.api-sports.io/football/leagues/${leagueId}.png`, r.league.name, 'lg-logo')}${esc(r.league.name)}</div>` +
      freshness(r).replace('fresh-note', 'fresh-note pad') + standingsTable(r.table.slice(0, 8), { compact: true, highlight: favorites.get().teams.map(t => t.id) }),
      { iconHtml: icon.trophy, link: { href: `#/puan-durumu/${leagueId}`, text: 'Tüm Tabloyu Gör' } });
  } catch (err) {
    box.innerHTML = panel('Puan Durumu', errorBox(err));
  }
}

async function loadNews(el) {
  const box = el.querySelector('#news-panel');
  box.innerHTML = panel('Son Dakika Haberleri', loader());
  try {
    const r = await api('/news?limit=6');
    if (!r.items.length) { box.innerHTML = panel('Son Dakika Haberleri', '<div class="empty">Haber kaynaklarına şu an ulaşılamadı.</div>', { iconHtml: icon.news }); return; }
    const [first, ...rest] = r.items;
    box.innerHTML = panel('Son Dakika Haberleri', `<div class="news-feature">
      <a class="news-hero" href="${esc(first.link)}" target="_blank" rel="noopener">${first.image ? `<img src="${esc(first.image)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span>${esc(first.title)}</span></a>
      <div class="news-list">${rest.map(n => `<a href="${esc(n.link)}" target="_blank" rel="noopener">${icon.clock}<span class="t">${esc(n.title)}</span><span class="src">${n.date ? ago(Date.parse(n.date)) : esc(n.source)}</span></a>`).join('')}</div>
    </div>`, { iconHtml: icon.news, link: { href: '#/haberler', text: 'Tüm Haberler' } });
  } catch (err) {
    box.innerHTML = panel('Son Dakika Haberleri', errorBox(err), { iconHtml: icon.news });
  }
}

async function loadUpcoming(el, today, inRange) {
  const box = el.querySelector('#upcoming-panel');
  box.innerHTML = panel('Gelecek Maçlar', loader());
  const days = [1, 2].map(n => addDays(today, n)).filter(inRange);
  if (!days.length) { box.innerHTML = panel('Gelecek Maçlar', '<div class="empty">Gösterim aralığında gelecek gün yok.</div>', { iconHtml: icon.cal }); return; }
  try {
    const res = await Promise.all(days.map(d => api(`/fixtures?date=${d}`)));
    const list = res.flatMap(r => r.fixtures).filter(f => f.status.group === 'scheduled' || f.status.group === 'other').slice(0, 8);
    box.innerHTML = panel('Gelecek Maçlar', list.length ? list.map(f => `<a class="up-row" href="#/mac/${f.id}">
        <span class="up-date">${esc(shortDate(dateOfTs(f.timestamp)))}<b>${hhmm(f.timestamp)}</b></span>
        <span class="up-team">${img(f.home.logo, f.home.name)}<span>${esc(f.home.name)}</span></span>
        <span class="muted">-</span>
        <span class="up-team">${img(f.away.logo, f.away.name)}<span>${esc(f.away.name)}</span></span></a>`).join('')
      : '<div class="empty">Önümüzdeki 2 günde maç yok.</div>',
      { iconHtml: icon.cal, link: { href: `#/fikstur?tarih=${days[0]}`, text: 'Tüm Fikstürü Gör' } });
  } catch (err) {
    box.innerHTML = panel('Gelecek Maçlar', errorBox(err), { iconHtml: icon.cal });
  }
}

async function loadPast(el, today, inRange) {
  const box = el.querySelector('#past-panel');
  const y = addDays(today, -1);
  if (!inRange(y)) { box.innerHTML = ''; return; }
  box.innerHTML = panel('Geçmiş Maçlar', loader());
  try {
    const r = await api(`/fixtures?date=${y}`);
    box.innerHTML = panel(`Geçmiş Maçlar · Dün (${longDate(y)})`,
      (r.stale ? freshness(r) : '') + (r.fixtures.length ? r.fixtures.map(f => matchRow(f)).join('') : '<div class="empty">Dün takip edilen liglerde maç oynanmadı.</div>'),
      { iconHtml: icon.clock, link: { href: `#/fikstur?tarih=${y}`, text: 'Önceki günler' } });
  } catch (err) {
    box.innerHTML = panel('Geçmiş Maçlar', errorBox(err));
  }
}
