// pages/fixtures.js — Fikstür: gün gün maç listesi, takvim, filtreler.
// Adres örnekleri: #/fikstur  (bugün)   #/fikstur?tarih=2026-12-20&lig=203&durum=canli
import { api } from '../api.js';
import { state, addTimer } from '../state.js';
import { esc, img, longDate, addDays, qs } from '../utils.js';
import { matchRow, loader, errorBox, freshness, icon } from '../components.js';
import { notifications } from '../store.js';

const STATUS = { canli: 'live', baslamadi: 'scheduled', bitti: 'finished' };

export async function render(el, _p, query) {
  const { today, range, leagues } = state.meta;
  let date = query.tarih || today;
  if (date < range.from || date > range.to) {
    if (!query.tarih) date = today < range.from ? range.from : range.to;
  }
  const lig = query.lig ? Number(query.lig) : null;
  const durum = query.durum || '';
  const go = (o) => { location.hash = '#/fikstur' + qs({ tarih: o.tarih === today ? null : o.tarih, lig: o.lig, durum: o.durum }); };
  const cur = { tarih: date, lig, durum };

  const days = [];
  for (let i = -3; i <= 3; i++) { const d = addDays(date, i); if (d >= range.from && d <= range.to) days.push(d); }

  el.innerHTML = `
    <div class="page-h"><div><h1>Fikstür</h1><p>${esc(longDate(date))}${date === today ? ' · <b style="color:var(--pink)">Bugün</b>' : date < today ? ' · Geçmiş maçlar' : ' · Gelecek maçlar'}</p></div>
      <span class="fresh-note" id="fx-fresh"></span></div>
    ${!query.tarih && today !== date ? `<div class="info-note">Bugün (${esc(longDate(today))}) fikstür gösterim aralığında değil. Şimdilik ${esc(range.from)} – ${esc(range.to)} arası gösteriliyor.</div>` : ''}
    <div class="toolbar">
      <div class="date-nav">
        <button data-d="${addDays(date, -1)}" ${date <= range.from ? 'disabled' : ''} aria-label="Önceki gün">${icon.left}</button>
        <span class="cur">${esc(longDate(date))}</span>
        <button data-d="${addDays(date, 1)}" ${date >= range.to ? 'disabled' : ''} aria-label="Sonraki gün">${icon.right}</button>
        <label title="Tarih seç" aria-label="Takvimden tarih seç">${icon.cal}<input type="date" id="fx-cal" min="${range.from}" max="${range.to}" value="${date}"></label>
      </div>
      ${date !== today ? `<button class="btn sm" id="fx-today">Bugüne Dön</button>` : ''}
    </div>
    <div class="days-strip">${days.map(d => {
      const [, m, dd] = d.split('-');
      const wd = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
      return `<button class="day-pill ${d === date ? 'on' : ''} ${d === today ? 'today' : ''}" data-d="${d}">${d === today ? 'Bugün' : esc(wd)}<b>${Number(dd)}.${m}</b></button>`;
    }).join('')}</div>
    <div class="toolbar">
      <div class="chips" id="fx-leagues"><button class="chip ${!lig ? 'on' : ''}" data-lig="">Tüm Ligler</button>
        ${leagues.map(l => `<button class="chip ${lig === l.id ? 'on' : ''}" data-lig="${l.id}">${esc(l.name)}<span class="n" data-count="${l.id}"></span></button>`).join('')}</div>
    </div>
    <div class="toolbar"><div class="chips">
      ${[['', 'Tümü'], ['canli', 'Canlı'], ['baslamadi', 'Başlamamış'], ['bitti', 'Tamamlanan']].map(([k, t]) =>
        `<button class="chip ${durum === k ? 'on' : ''}" data-durum="${k}">${t}<span class="n" data-scount="${k}"></span></button>`).join('')}
    </div></div>
    <div id="fx-list">${loader()}</div>`;

  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => go({ ...cur, tarih: b.dataset.d }));
  el.querySelector('#fx-cal').onchange = e => e.target.value && go({ ...cur, tarih: e.target.value });
  el.querySelector('#fx-today')?.addEventListener('click', () => go({ ...cur, tarih: today }));
  el.querySelectorAll('[data-lig]').forEach(b => b.onclick = () => go({ ...cur, lig: b.dataset.lig || null }));
  el.querySelectorAll('[data-durum]').forEach(b => b.onclick = () => go({ ...cur, durum: b.dataset.durum || null }));

  const load = async (silent) => {
    const box = el.querySelector('#fx-list');
    if (!box) return;
    try {
      const r = await api(`/fixtures?date=${date}`);
      if (r.isToday) notifications.check(r.fixtures);
      el.querySelector('#fx-fresh').innerHTML = r.stale ? '' : freshness(r);
      // sayaçlar
      leagues.forEach(l => { const n = r.fixtures.filter(f => f.league.id === l.id).length; const s = el.querySelector(`[data-count="${l.id}"]`); if (s) s.textContent = n ? `(${n})` : ''; });
      const byLeague = lig ? r.fixtures.filter(f => f.league.id === lig) : r.fixtures;
      Object.entries({ '': null, ...STATUS }).forEach(([k, g]) => { const s = el.querySelector(`[data-scount="${k}"]`); if (s) s.textContent = `(${g ? byLeague.filter(f => f.status.group === g).length : byLeague.length})`; });
      let list = byLeague;
      if (STATUS[durum]) list = list.filter(f => f.status.group === STATUS[durum]);

      if (!list.length) {
        box.innerHTML = (r.stale ? freshness(r) : '') + `<section class="panel"><div class="empty">${r.fixtures.length ? 'Seçilen filtreye uygun maç yok.' : 'Bu tarihte takip edilen 6 ligde maç yok.'}</div></section>`;
        return;
      }
      const groups = leagues.map(l => [l, list.filter(f => f.league.id === l.id)]).filter(([, fs]) => fs.length);
      box.innerHTML = (r.stale ? freshness(r) : '') + groups.map(([l, fs]) => `<section class="panel no-league" style="margin-bottom:16px">
        <a class="group-h" href="#/lig/${l.id}">${img(fs[0].league.logo, l.name, 'lg-logo')}${esc(l.name)} <span class="muted small">· ${esc(l.country)}</span></a>
        ${fs.map(f => matchRow(f, { showLeague: false })).join('')}</section>`).join('');
    } catch (err) {
      if (!silent) box.innerHTML = errorBox(err);
    }
  };
  await load(false);
  if (date === today) addTimer(setInterval(() => load(true), Math.max(30, state.meta.liveRefreshSeconds) * 1000));
}
