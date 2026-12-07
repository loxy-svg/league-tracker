// pages/match.js — Maç merkezi: skor, istatistikler, kadrolar/diziliş, olaylar, H2H
// (Dakika dakika anlatım ve görsel maç analizi bilerek EKLENMEDİ.)
import { api } from '../api.js';
import { addTimer, state } from '../state.js';
import { esc, img, hhmm, longDate, dateOfTs, posTr } from '../utils.js';
import { panel, loader, errorBox, freshness, statusBadge, matchRow } from '../components.js';

const STAT_TR = [
  ['Ball Possession', 'Topla oynama'], ['Total Shots', 'Toplam şut'], ['Shots on Goal', 'İsabetli şut'],
  ['Shots off Goal', 'İsabetsiz şut'], ['Blocked Shots', 'Engellenen şut'], ['Corner Kicks', 'Korner'],
  ['Offsides', 'Ofsayt'], ['Fouls', 'Faul'], ['Yellow Cards', 'Sarı kart'], ['Red Cards', 'Kırmızı kart'],
  ['Goalkeeper Saves', 'Kaleci kurtarışı'], ['Total passes', 'Pas'], ['Passes %', 'Pas isabeti'], ['expected_goals', 'Beklenen gol (xG)'],
];

export async function render(el, [id], query) {
  const tab = query.sekme || 'ozet';
  el.innerHTML = loader('Maç bilgileri alınıyor…');
  const draw = async (silent) => {
    let r;
    try { r = await api(`/matches/${id}`); } catch (err) { if (!silent) el.innerHTML = errorBox(err); return; }
    const f = r.fixture;
    const hasScore = f.goals.home != null && f.status.group !== 'scheduled';
    el.innerHTML = `
      <div class="mc-head">
        <a class="mc-team" href="#/takim/${f.home.id}">${img(f.home.logo, f.home.name, 'logo-xl')}${esc(f.home.name)}</a>
        <div class="mc-mid">
          <a class="mc-info" href="#/lig/${f.league.id}">${esc(f.league.name)} · ${esc((f.league.round || '').replace('Regular Season - ', '') + '. Hafta')}</a>
          <div class="mc-score">${hasScore ? `${f.goals.home} - ${f.goals.away}` : hhmm(f.timestamp)}</div>
          ${statusBadge(f)}
          ${f.score?.halftime?.home != null ? `<span class="mc-info">İY: ${f.score.halftime.home} - ${f.score.halftime.away}</span>` : ''}
          <span class="mc-info">${esc(longDate(dateOfTs(f.timestamp)))} · ${hhmm(f.timestamp)} (TSİ)</span>
        </div>
        <a class="mc-team" href="#/takim/${f.away.id}">${img(f.away.logo, f.away.name, 'logo-xl')}${esc(f.away.name)}</a>
      </div>
      ${r.stale ? freshness(r) : ''}
      <section class="panel">
        <nav class="tabs">${[['ozet', 'Özet'], ['istatistik', 'İstatistikler'], ['kadro', 'Kadrolar'], ['h2h', 'H2H']].map(([k, t]) =>
          `<a href="#/mac/${id}?sekme=${k}"><button class="${tab === k ? 'on' : ''}">${t}</button></a>`).join('')}</nav>
        <div id="mc-body"></div>
      </section>`;
    const body = el.querySelector('#mc-body');
    if (tab === 'ozet') body.innerHTML = summary(r);
    else if (tab === 'istatistik') body.innerHTML = stats(r);
    else if (tab === 'kadro') body.innerHTML = lineups(r);
    else { body.innerHTML = loader(); h2h(body, f); }
    if (f.status.group === 'live' && !silent) addTimer(setInterval(() => draw(true), Math.max(30, state.meta.liveRefreshSeconds) * 1000));
  };
  await draw(false);
}

function summary(r) {
  const f = r.fixture;
  const ev = r.events;
  const info = `<dl class="kv">
    <dt>Stadyum</dt><dd>${f.venue?.id ? `<a href="#/stadyum/${f.venue.id}" style="color:#a8b6ff">${esc(f.venue.name)}</a>` : esc(f.venue?.name || '—')}${f.venue?.city ? ', ' + esc(f.venue.city) : ''}</dd>
    <dt>Hakem</dt><dd>${esc(f.referee || 'Henüz açıklanmadı')}</dd>
    <dt>Teknik direktörler</dt><dd>${r.lineups.length ? r.lineups.map(l => `${esc(l.coach?.name || '—')} <span class="muted">(${esc(l.team.name)})</span>`).join(' · ') : 'Kadrolar açıklanınca görünür'}</dd>
    <dt>Son güncelleme</dt><dd>${freshness(r)}</dd></dl>`;
  if (!ev.length) return info + `<div class="empty">${f.status.group === 'scheduled' ? 'Maç henüz başlamadı.' : 'Gol, kart veya oyuncu değişikliği bilgisi yok.'}</div>`;
  const line = e => {
    const home = e.teamId === f.home.id;
    let what;
    if (e.type === 'Goal') what = `⚽ <b>${esc(e.player?.name)}</b>${e.assist?.name ? ` <span class="muted">(asist: ${esc(e.assist.name)})</span>` : ''}${/Penalty/.test(e.detail) ? ' (P)' : /Own/.test(e.detail) ? ' (KK)' : ''}`;
    else if (e.type === 'Card') what = `<span class="${/Red|Second/.test(e.detail) ? 'card-r' : 'card-y'}"></span> ${esc(e.player?.name)}`;
    else what = `🔄 <span style="color:#8ff0bb">${esc(e.assist?.name || '')}</span> ↔ <span style="color:#ff9aa5">${esc(e.player?.name || '')}</span>`;
    return `<div class="ev"><span class="l">${home ? what : ''}</span><span class="min">${e.minute}'${e.extra ? '+' + e.extra : ''}</span><span class="r">${home ? '' : what}</span></div>`;
  };
  return info + `<div class="group-h">Goller, kartlar ve oyuncu değişiklikleri</div>` + ev.map(line).join('');
}

function stats(r) {
  if (!r.statistics.length) return '<div class="empty">Maç istatistikleri maç başladıktan sonra yayımlanır.</div>';
  const [h, a] = r.statistics;
  return '<div style="padding:10px 0">' + STAT_TR.filter(([k]) => h.stats[k] != null || a?.stats[k] != null).map(([k, tr]) => {
    const hv = h.stats[k] ?? 0, av = a?.stats[k] ?? 0;
    const hn = parseFloat(hv) || 0, an = parseFloat(av) || 0;
    const tot = hn + an || 1;
    return `<div class="stat-bar"><div class="lbl"><b>${esc(hv)}</b><span>${tr}</span><b>${esc(av)}</b></div>
      <div class="bar"><i style="width:${(hn / tot) * 100}%"></i><i style="width:${(an / tot) * 100}%"></i></div></div>`;
  }).join('') + '</div>';
}

function lineups(r) {
  if (!r.lineups.length) return '<div class="empty">İlk 11\'ler genellikle maçtan yaklaşık 1 saat önce açıklanır.</div>';
  const [H, A] = r.lineups;
  const place = (L, side) => {
    const rows = {};
    L.startXI.forEach(p => { const [row] = (p.grid || '1:1').split(':').map(Number); (rows[row] ||= []).push(p); });
    const R = Math.max(...Object.keys(rows).map(Number));
    return Object.entries(rows).map(([row, ps]) => {
      ps.sort((x, y) => Number(x.grid?.split(':')[1]) - Number(y.grid?.split(':')[1]));
      const step = 36 / Math.max(1, R - 1);
      const y = side === 'h' ? 92 - (row - 1) * step : 8 + (row - 1) * step;
      return ps.map((p, i) => {
        const x = ((i + 1) / (ps.length + 1)) * 100;
        const short = (p.name || '').split(' ').slice(-1)[0];
        return `<a class="pl ${side}" href="#/oyuncu/${p.id}" style="left:${side === 'h' ? x : 100 - x}%;top:${y}%"><b>${p.number ?? ''}</b><span>${esc(short)}</span></a>`;
      }).join('');
    }).join('');
  };
  const hasGrid = H.startXI.every(p => p.grid);
  const list = L => `<div class="lineup-list"><h3 style="display:flex;align-items:center;gap:10px;margin:10px 0">${img(L.team.logo, L.team.name, 'logo')} ${esc(L.team.name)} <span class="muted small">${esc(L.formation || '')}</span></h3>
    <p class="muted small">Teknik direktör: ${esc(L.coach?.name || '—')}</p>
    <h4>İlk 11</h4><ul>${L.startXI.map(p => `<li><span class="n">${p.number ?? ''}</span><a href="#/oyuncu/${p.id}">${esc(p.name)}</a><span class="muted small" style="margin-left:auto">${esc(posTr(p.pos))}</span></li>`).join('')}</ul>
    <h4>Yedekler</h4><ul>${L.substitutes.map(p => `<li><span class="n">${p.number ?? ''}</span><a href="#/oyuncu/${p.id}">${esc(p.name)}</a><span class="muted small" style="margin-left:auto">${esc(posTr(p.pos))}</span></li>`).join('')}</ul></div>`;
  return `${hasGrid && A ? `<div class="group-h">Saha dizilişi · ${esc(H.team.name)} ${esc(H.formation || '')} — ${esc(A.team.name)} ${esc(A.formation || '')}</div>
    <div class="pitch">${place(H, 'h')}${place(A, 'a')}</div>` : ''}
    <div class="grid g-2">${list(H)}${A ? list(A) : ''}</div>`;
}

async function h2h(body, f) {
  try {
    const r = await api(`/h2h?a=${f.home.id}&b=${f.away.id}`);
    const past = r.matches.filter(m => m.status.group === 'finished');
    let hw = 0, aw = 0, d = 0;
    past.forEach(m => {
      const homeIsHome = m.home.id === f.home.id;
      const hg = homeIsHome ? m.goals.home : m.goals.away, ag = homeIsHome ? m.goals.away : m.goals.home;
      if (hg > ag) hw++; else if (ag > hg) aw++; else d++;
    });
    body.innerHTML = `<div class="stat-grid"><div class="stat hot"><b>${hw}</b><span>${esc(f.home.name)} galibiyeti</span></div>
      <div class="stat"><b>${d}</b><span>Beraberlik</span></div><div class="stat hot"><b>${aw}</b><span>${esc(f.away.name)} galibiyeti</span></div></div>
      <div class="group-h">Son karşılaşmalar</div>${past.length ? past.map(m => matchRow(m, { showDate: true })).join('') : '<div class="empty">Kayıtlı geçmiş karşılaşma yok.</div>'}`;
  } catch (err) { body.innerHTML = errorBox(err, false); }
}
