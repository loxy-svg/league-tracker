// pages/home.js — Ana sayfa
// Türkiye saatine göre BUGÜNÜN maçları; dünün maçları "Geçmiş Maçlar"a,
// yarının maçları "Gelecek Maçlar"a gider.
import { state, addTimer } from '../state.js';
import { esc, img, longDate, shortDate, hhmm, addDays, dateOfTs } from '../utils.js';
import { matchRow, standingsTable, panel, icon, loader, errorBox, freshness, leagueTabs } from '../components.js';
import { notifications, favorites } from '../store.js';
import { LEAGUES, CUPS, leagueDay, cupDay, standings } from '../data.js';

const BALL = `<svg viewBox="0 0 200 200" aria-hidden="true"><defs>
  <radialGradient id="bg" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#f4f2ff"/><stop offset=".55" stop-color="#b9b2e8"/><stop offset="1" stop-color="#3b2f86"/></radialGradient></defs>
  <circle cx="100" cy="100" r="92" fill="url(#bg)"/>
  <g fill="#2a2166" opacity=".85"><path d="M100 62l24 17-9 28H85l-9-28z"/><path d="M38 70l22-6 14 22-10 22-25-4c-6-11-6-23-1-34z"/>
  <path d="M162 70c5 11 5 23-1 34l-25 4-10-22 14-22z"/><path d="M72 150l13-24h30l13 24c-17 12-39 12-56 0z"/><path d="M84 12c11-3 21-3 32 0l-4 20H88z"/></g>
  <g stroke="#2a2166" stroke-width="2" opacity=".5" fill="none"><path d="M88 32l-12 47M112 32l12 47M60 64L40 40M140 64l20-24M64 108l8 42M136 108l-8 42M39 104l-20 10M161 104l20 10"/></g>
</svg>`;

// Bir günün 6 ligdeki maçlarını sırayla yükler; her lig gelince onUpdate çağrılır.
export function loadDay(date, onUpdate) {
  const results = new Map();
  let errors = 0, lastErr = null;
  const sources = [...LEAGUES.map(l => [l.id, () => leagueDay(l.id, date)]), ['kupa', () => cupDay(date)]];
  const all = sources.map(([key, fn]) => fn()
    .then(r => { results.set(key, r); })
    .catch(e => { errors++; lastErr = e; })
    .finally(() => {
      const fixtures = [...LEAGUES.flatMap(x => results.get(x.id)?.fixtures || []), ...(results.get('kupa')?.fixtures || [])];
      const stale = [...results.values()].find(r => r.stale);
      const fetchedAt = Math.min(...[...results.values()].map(r => r.fetchedAt), Date.now());
      onUpdate({ fixtures, done: results.size + errors, total: sources.length, errors, lastErr, stale, fetchedAt });
    }));
  return Promise.all(all);
}

export async function render(el, _params, query) {
  const today = state.meta.today;
  const inRange = d => d >= state.meta.range.from && d <= state.meta.range.to;
  const favLeague = favorites.get().leagues[0];
  const leagueId = Number(query.lig) || favLeague || LEAGUES[0].id;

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
      <div id="past-panel"></div>
      <div id="upcoming-panel"></div>
    </div>`;

  const box = sel => el.querySelector(sel);
  const alive = () => document.body.contains(el) && box('#today-panel');

  // 1) Bugün (önce bunlar yüklenir)
  if (!inRange(today)) {
    box('#today-panel').innerHTML = panel('Bugünün Maçları', `<div class="empty">Şimdilik ${esc(state.meta.range.from)} – ${esc(state.meta.range.to)} arası gösteriliyor.</div>`);
  } else {
    box('#today-panel').innerHTML = panel('Bugünün Maçları', loader('Bugünün maçları yükleniyor…'), { iconHtml: '<span class="live-dot"></span>' });
    const paintToday = (u) => {
      if (!alive() || state.meta.today !== today) return;
      notifications.check(u.fixtures);
      const live = u.fixtures.filter(f => f.status.group === 'live');
      const order = { live: 0, scheduled: 1, other: 2, finished: 3 };
      const list = [...u.fixtures].sort((a, b) => order[a.status.group] - order[b.status.group] || a.timestamp - b.timestamp);
      const loading = u.done < u.total ? `<div class="loader small" style="padding:14px">${'<span class="spinner"></span>'} Diğer ligler yükleniyor (${u.done}/${u.total})…</div>` : '';
      const body = list.length ? list.map(f => matchRow(f)).join('')
        : u.done < u.total ? '' : u.errors === u.total ? errorBox(u.lastErr) : '<div class="empty">Bugün takip edilen 6 ligde maç yok.</div>';
      box('#today-panel').innerHTML = panel(live.length ? `Canlı Maçlar (${live.length}) · Bugün` : 'Bugünün Maçları',
        (u.stale ? freshness(u) : '') + body + loading,
        { iconHtml: '<span class="live-dot"></span>', link: { href: '#/fikstur', text: 'Tüm Maçları Gör' }, extra: u.done === u.total && !u.stale ? freshness(u) : '' });
    };
    loadDay(today, paintToday);
    // canlı skorlar: 2 dakikada bir yenile
    addTimer(setInterval(() => loadDay(today, paintToday), state.meta.liveRefreshSeconds * 1000));
  }

  // 2) Puan durumu
  box('#standings-panel').innerHTML = panel('Puan Durumu', loader());
  const lg = LEAGUES.find(l => l.id === leagueId) || LEAGUES[0];
  standings(lg.id).then(r => {
    if (!alive()) return;
    box('#standings-panel').innerHTML = panel('Puan Durumu', `<div class="group-h">${esc(lg.name)}</div>` +
      standingsTable(r.table, { compact: true, highlight: favorites.get().teams.map(t => String(t.id)) }),
      { iconHtml: icon.trophy, link: { href: `#/puan-durumu/${lg.id}`, text: 'Tüm Tabloyu Gör' } });
  }).catch(err => alive() && (box('#standings-panel').innerHTML = panel('Puan Durumu', errorBox(err))));

  // 3) Dün → Geçmiş Maçlar
  const y = addDays(today, -1);
  if (inRange(y)) {
    box('#past-panel').innerHTML = panel('Geçmiş Maçlar', loader(), { iconHtml: icon.clock });
    loadDay(y, u => {
      if (!alive()) return;
      const body = u.fixtures.length ? u.fixtures.map(f => matchRow(f)).join('')
        : u.done < u.total ? loader() : u.errors === u.total ? errorBox(u.lastErr) : '<div class="empty">Dün takip edilen liglerde maç oynanmadı.</div>';
      box('#past-panel').innerHTML = panel(`Geçmiş Maçlar · Dün (${longDate(y)})`, body,
        { iconHtml: icon.clock, link: { href: `#/fikstur?tarih=${y}`, text: 'Önceki günler' } });
    });
  }

  // 4) Yarın → Gelecek Maçlar
  const t1 = addDays(today, 1);
  if (inRange(t1)) {
    box('#upcoming-panel').innerHTML = panel('Gelecek Maçlar', loader(), { iconHtml: icon.cal });
    loadDay(t1, u => {
      if (!alive()) return;
      const list = u.fixtures.sort((a, b) => a.timestamp - b.timestamp);
      const body = list.length ? list.map(f => `<a class="up-row" href="#/mac/${f.id}">
          <span class="up-date">${esc(shortDate(dateOfTs(f.timestamp)))}<b>${hhmm(f.timestamp)}</b></span>
          <span class="up-team">${img(f.home.logo, f.home.name)}<span>${esc(f.home.name)}</span></span>
          <span class="muted">-</span>
          <span class="up-team">${img(f.away.logo, f.away.name)}<span>${esc(f.away.name)}</span></span></a>`).join('')
        : u.done < u.total ? loader() : u.errors === u.total ? errorBox(u.lastErr) : '<div class="empty">Yarın maç yok.</div>';
      box('#upcoming-panel').innerHTML = panel('Gelecek Maçlar', body, { iconHtml: icon.cal, link: { href: `#/fikstur?tarih=${t1}`, text: 'Tüm Fikstürü Gör' } });
    });
  }
}
