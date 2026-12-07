// pages/match.js — Maç merkezi: skor, istatistikler, kadrolar, goller/kartlar
// (Dakika dakika anlatım ve görsel maç analizi bilerek EKLENMEDİ.)
import { state, addTimer } from '../state.js';
import { esc, img, hhmm, longDate, dateOfTs } from '../utils.js';
import { loader, errorBox, freshness, statusBadge } from '../components.js';
import { event, eventStats, eventLineup, eventTimeline } from '../data.js';

const STAT_TR = {
  'Ball Possession': 'Topla oynama', 'Total Shots': 'Toplam şut', 'Shots on Goal': 'İsabetli şut',
  'Shots off Goal': 'İsabetsiz şut', 'Blocked Shots': 'Engellenen şut', 'Corner Kicks': 'Korner',
  'Offsides': 'Ofsayt', 'Fouls': 'Faul', 'Yellow Cards': 'Sarı kart', 'Red Cards': 'Kırmızı kart',
  'Goalkeeper Saves': 'Kaleci kurtarışı', 'Total passes': 'Pas', 'Passes %': 'Pas isabeti', 'expected_goals': 'Beklenen gol (xG)',
};
const big = url => (url ? url.replace(/\/tiny$/, '') + '/small' : null);

export async function render(el, [id], query) {
  const tab = query.sekme || 'ozet';
  el.innerHTML = loader('Maç bilgileri alınıyor…');
  const draw = async (silent) => {
    let r;
    try { r = await event(id); } catch (err) { if (!silent) el.innerHTML = errorBox(err); return; }
    if (!r) { el.innerHTML = '<section class="panel"><div class="empty">Maç bulunamadı.</div></section>'; return; }
    const f = r.fixture;
    const hasScore = f.goals.home != null && f.status.group !== 'scheduled';
    el.innerHTML = `
      <div class="mc-head">
        <a class="mc-team" href="#/takim/${f.home.id}">${img(big(f.home.logo), f.home.name, 'logo-xl')}${esc(f.home.name)}</a>
        <div class="mc-mid">
          <a class="mc-info" href="#/puan-durumu/${f.league.id}">${esc(f.league.name)}${f.league.round ? ' · ' + esc(f.league.round) + '. Hafta' : ''}</a>
          <div class="mc-score">${hasScore ? `${f.goals.home} - ${f.goals.away}` : hhmm(f.timestamp)}</div>
          ${statusBadge(f)}
          <span class="mc-info">${esc(longDate(dateOfTs(f.timestamp)))} · ${hhmm(f.timestamp)} (TSİ)</span>
        </div>
        <a class="mc-team" href="#/takim/${f.away.id}">${img(big(f.away.logo), f.away.name, 'logo-xl')}${esc(f.away.name)}</a>
      </div>
      ${r.stale ? freshness(r) : ''}
      <section class="panel">
        <nav class="tabs">${[['ozet', 'Özet'], ['istatistik', 'İstatistikler'], ['kadro', 'Kadrolar']].map(([k, t]) =>
          `<a href="#/mac/${id}?sekme=${k}"><button class="${tab === k ? 'on' : ''}">${t}</button></a>`).join('')}</nav>
        <div id="mc-body">${loader()}</div>
      </section>`;
    const body = el.querySelector('#mc-body');
    try {
      if (tab === 'ozet') body.innerHTML = summary(f, await eventTimeline(id).catch(() => []));
      else if (tab === 'istatistik') body.innerHTML = stats(await eventStats(id));
      else body.innerHTML = lineups(f, await eventLineup(id));
    } catch (err) { body.innerHTML = errorBox(err, false); }
    if (f.status.group === 'live' && !silent) addTimer(setInterval(() => draw(true), state.meta.liveRefreshSeconds * 1000));
  };
  await draw(false);
}

function summary(f, tl) {
  const info = `<dl class="kv">
    <dt>Stadyum</dt><dd>${esc(f.venue?.name || '—')}${f.venue?.city ? ', ' + esc(f.venue.city) : ''}</dd>
    <dt>Hakem</dt><dd>${esc(f.referee || 'Bilgi yok')}</dd></dl>`;
  const ev = tl.filter(e => /goal|card|subst/i.test(e.strTimeline || ''));
  if (!ev.length) return info + `<div class="empty">${f.status.group === 'scheduled' ? 'Maç henüz başlamadı.' : 'Gol, kart ve oyuncu değişikliği bilgisi yok.'}</div>`;
  const line = e => {
    const home = e.strHome === 'Yes';
    let what;
    if (/goal/i.test(e.strTimeline)) what = `⚽ <b>${esc(e.strPlayer)}</b>${e.strAssist ? ` <span class="muted">(asist: ${esc(e.strAssist)})</span>` : ''}${/pen/i.test(e.strTimelineDetail || '') ? ' (P)' : /own/i.test(e.strTimelineDetail || '') ? ' (KK)' : ''}`;
    else if (/card/i.test(e.strTimeline)) what = `<span class="${/red/i.test(e.strTimelineDetail || '') ? 'card-r' : 'card-y'}"></span> ${esc(e.strPlayer)}`;
    else what = `🔄 <span style="color:#8ff0bb">${esc(e.strAssist || '')}</span> ↔ <span style="color:#ff9aa5">${esc(e.strPlayer || '')}</span>`;
    return `<div class="ev"><span class="l">${home ? what : ''}</span><span class="min">${esc(e.intTime)}'</span><span class="r">${home ? '' : what}</span></div>`;
  };
  return info + '<div class="group-h">Goller, kartlar ve oyuncu değişiklikleri</div>' + ev.sort((a, b) => a.intTime - b.intTime).map(line).join('');
}

function stats(list) {
  if (!list.length) return '<div class="empty">Bu maç için istatistik yayımlanmadı.</div>';
  return '<div style="padding:10px 0">' + list.map(s => {
    const hn = parseFloat(s.intHome) || 0, an = parseFloat(s.intAway) || 0, tot = hn + an || 1;
    return `<div class="stat-bar"><div class="lbl"><b>${esc(s.intHome ?? 0)}</b><span>${esc(STAT_TR[s.strStat] || s.strStat)}</span><b>${esc(s.intAway ?? 0)}</b></div>
      <div class="bar"><i style="width:${(hn / tot) * 100}%"></i><i style="width:${(an / tot) * 100}%"></i></div></div>`;
  }).join('') + '</div>';
}

function lineups(f, list) {
  if (!list.length) return '<div class="empty">Kadrolar henüz açıklanmadı (genellikle maçtan yaklaşık 1 saat önce açıklanır).</div>';
  const side = (home) => {
    const ps = list.filter(p => (p.strHome === 'Yes') === home);
    const xi = ps.filter(p => p.strSubstitute !== 'Yes'), subs = ps.filter(p => p.strSubstitute === 'Yes');
    const t = home ? f.home : f.away;
    const li = p => `<li><span class="n">${esc(p.intSquadNumber || '')}</span><a href="#/oyuncu/${p.idPlayer}">${esc(p.strPlayer)}</a><span class="muted small" style="margin-left:auto">${esc(p.strPositionShort || p.strPosition || '')}</span></li>`;
    return `<div class="lineup-list"><h3 style="display:flex;align-items:center;gap:10px;margin:10px 0">${img(t.logo, t.name, 'logo')} ${esc(t.name)} <span class="muted small">${esc(ps[0]?.strFormation || '')}</span></h3>
      <h4>İlk 11</h4><ul>${xi.map(li).join('')}</ul><h4>Yedekler</h4><ul>${subs.map(li).join('') || '<li class="muted">—</li>'}</ul></div>`;
  };
  return `<div class="grid g-2">${side(true)}${side(false)}</div>`;
}
