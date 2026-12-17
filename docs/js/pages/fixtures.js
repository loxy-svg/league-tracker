// pages/fixtures.js — Fikstür: gün gün maç listesi, takvim, filtreler.
// #/fikstur (bugün)   #/fikstur?tarih=2026-12-20&lig=4339&durum=canli
import { state, addTimer } from '../state.js';
import { esc, img, longDate, addDays, qs } from '../utils.js';
import { matchRow, loader, errorBox, freshness, icon } from '../components.js';
import { notifications } from '../store.js';
import { LEAGUES, CUPS, leagueDay } from '../data.js';
import { loadDay } from './home.js';

const STATUS = { canli: 'live', baslamadi: 'scheduled', bitti: 'finished' };

export async function render(el, _p, query) {
  const { today, range } = state.meta;
  let date = query.tarih || today;
  if (date < range.from) date = range.from;
  if (date > range.to) date = range.to;
  const lig = query.lig === 'kupa' ? 'kupa' : query.lig ? Number(query.lig) : null;
  const durum = query.durum || '';
  const cur = { tarih: date, lig, durum };
  const go = o => { location.hash = '#/fikstur' + qs({ tarih: o.tarih === today ? null : o.tarih, lig: o.lig, durum: o.durum }); };

  const days = [];
  for (let i = -3; i <= 3; i++) { const d = addDays(date, i); if (d >= range.from && d <= range.to) days.push(d); }

  el.innerHTML = `
    <div class="page-h"><div><h1>Fikstür</h1><p>${esc(longDate(date))}${date === today ? ' · <b style="color:var(--pink)">Bugün</b>' : date < today ? ' · Geçmiş maçlar' : ' · Gelecek maçlar'}</p></div>
      <span class="fresh-note" id="fx-fresh"></span></div>
    <div class="toolbar">
      <div class="date-nav">
        <button data-d="${addDays(date, -1)}" ${date <= range.from ? 'disabled' : ''} aria-label="Önceki gün">${icon.left}</button>
        <span class="cur">${esc(longDate(date))}</span>
        <button data-d="${addDays(date, 1)}" ${date >= range.to ? 'disabled' : ''} aria-label="Sonraki gün">${icon.right}</button>
        <label title="Tarih seç" aria-label="Takvimden tarih seç">${icon.cal}<input type="date" id="fx-cal" min="${range.from}" max="${range.to}" value="${date}"></label>
      </div>
      ${date !== today ? '<button class="btn sm" id="fx-today">Bugüne Dön</button>' : ''}
    </div>
    <div class="days-strip">${days.map(d => {
      const [, m, dd] = d.split('-');
      const wd = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
      return `<button class="day-pill ${d === date ? 'on' : ''} ${d === today ? 'today' : ''}" data-d="${d}">${d === today ? 'Bugün' : esc(wd)}<b>${Number(dd)}.${m}</b></button>`;
    }).join('')}</div>
    <div class="toolbar"><div class="chips"><button class="chip ${!lig ? 'on' : ''}" data-lig="">Tüm Ligler</button>
      ${LEAGUES.map(l => `<button class="chip ${lig === l.id ? 'on' : ''}" data-lig="${l.id}">${esc(l.name)}</button>`).join('')}
      <button class="chip ${lig === 'kupa' ? 'on' : ''}" data-lig="kupa">Avrupa ve Kupalar</button></div></div>
    <div class="toolbar"><div class="chips">
      ${[['', 'Tümü'], ['canli', 'Canlı'], ['baslamadi', 'Başlamamış'], ['bitti', 'Tamamlanan']].map(([k, t]) =>
        `<button class="chip ${durum === k ? 'on' : ''}" data-durum="${k}">${t}</button>`).join('')}
    </div></div>
    <div id="fx-list">${loader()}</div>`;

  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => go({ ...cur, tarih: b.dataset.d }));
  el.querySelector('#fx-cal').onchange = e => e.target.value && go({ ...cur, tarih: e.target.value });
  el.querySelector('#fx-today')?.addEventListener('click', () => go({ ...cur, tarih: today }));
  el.querySelectorAll('[data-lig]').forEach(b => b.onclick = () => go({ ...cur, lig: b.dataset.lig || null }));
  el.querySelectorAll('[data-durum]').forEach(b => b.onclick = () => go({ ...cur, durum: b.dataset.durum || null }));

  const paint = (u) => {
    const box = el.querySelector('#fx-list');
    if (!box) return;
    if (date === today) notifications.check(u.fixtures);
    let list = u.fixtures;
    if (STATUS[durum]) list = list.filter(f => f.status.group === STATUS[durum]);
    const leagues = lig === 'kupa' ? CUPS : lig ? LEAGUES.filter(l => l.id === lig) : [...LEAGUES, ...CUPS];
    const groups = leagues.map(l => [l, list.filter(f => f.league.id === l.id)]).filter(([, fs]) => fs.length);
    const loading = u.done < u.total ? `<div class="loader small"><span class="spinner"></span>Ligler yükleniyor (${u.done}/${u.total})…</div>` : '';
    if (!groups.length) {
      box.innerHTML = loading || (u.errors === u.total ? errorBox(u.lastErr)
        : `<section class="panel"><div class="empty">${u.fixtures.length ? 'Seçilen filtreye uygun maç yok.' : 'Bu tarihte takip edilen liglerde maç yok.'}</div></section>`);
      return;
    }
    el.querySelector('#fx-fresh').innerHTML = u.done === u.total ? freshness(u) : '';
    box.innerHTML = (u.stale ? freshness(u) : '') + groups.map(([l, fs]) => `<section class="panel no-league" style="margin-bottom:16px">
      <a class="group-h" href="${CUPS.some(c => c.id === l.id) ? '#/fikstur?lig=kupa' : `#/puan-durumu/${l.id}`}">${img(fs[0].league.logo, l.short, 'lg-logo')}${esc(l.name)} <span class="muted small">· ${esc(l.country)}</span></a>
      ${fs.map(f => matchRow(f, { showLeague: false })).join('')}</section>`).join('') + loading;
  };

  const load = () => {
    if (lig && lig !== 'kupa') {
      return leagueDay(lig, date)
        .then(r => paint({ ...r, done: 1, total: 1, errors: 0 }))
        .catch(e => paint({ fixtures: [], done: 1, total: 1, errors: 1, lastErr: e }));
    }
    return loadDay(date, paint);
  };
  await load();
  if (date === today) addTimer(setInterval(load, state.meta.liveRefreshSeconds * 1000));
}
