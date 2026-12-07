// components.js — Sayfalarda tekrar kullanılan arayüz parçaları
import { esc, img, hhmm, ago, shortDate, dateOfTs } from './utils.js';
import { favorites } from './store.js';
import { state } from './state.js';

export const icon = {
  star: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
  bell: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>',
  search: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  left: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m15 6-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 6 6 6-6 6"/></svg>',
  cal: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
  news: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/></svg>',
  clock: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
};

export const loader = (text = 'Yükleniyor…') => `<div class="loader"><span class="spinner"></span>${esc(text)}</div>`;

export function errorBox(err, retry = true) {
  const hint = {
    NO_API_KEY: 'Sunucuda API anahtarı tanımlı değil. Kurulum adımları için README.md dosyasına bakın.',
    PLAN_RESTRICTION: 'Kullanılan API planı bu sezona erişim vermiyor olabilir. API panelinizden planınızı kontrol edin.',
    RATE_LIMIT: 'Günlük/dakikalık istek limiti doldu. Önbellekteki veri yoksa bir süre sonra tekrar deneyin.',
    NETWORK: 'Bağlantı sorunu.',
    OUT_OF_RANGE: '',
  }[err.code] || '';
  return `<div class="error-box" role="alert">
    <strong>Veri alınamadı.</strong>
    <p>${esc(err.message)}</p>${hint ? `<p class="muted">${esc(hint)}</p>` : ''}
    <p class="muted small">Güncel veri alınamadığı için bu bölümde tahmini ya da örnek skor gösterilmez.</p>
    ${retry ? '<button class="btn ghost" data-action="retry">Tekrar dene</button>' : ''}
  </div>`;
}

// Verinin ne zaman alındığını ve eskiyse uyarısını gösterir
export function freshness(r) {
  if (!r || !r.fetchedAt) return '';
  if (r.stale) {
    return `<div class="stale-note">⚠ Güncel veri alınamadı (${esc(r.warning || '')}). Gösterilen bilgi ${ago(r.fetchedAt)} alınmıştır.</div>`;
  }
  return `<span class="fresh-note">${icon.clock} Son güncelleme: ${ago(r.fetchedAt)}</span>`;
}

export function statusBadge(f) {
  const g = f.status.group;
  if (g === 'live') {
    const label = f.status.short === 'HT' ? 'D.ARASI' : `CANLI ${f.status.elapsed ? f.status.elapsed + "'" : ''}`;
    return `<span class="badge live"><i></i>${label}</span>`;
  }
  if (g === 'finished') return `<span class="badge done">MS</span>`;
  if (g === 'scheduled') return `<span class="badge">Başlamadı</span>`;
  const tr = { PST: 'Ertelendi', CANC: 'İptal', ABD: 'Yarıda kaldı', AWD: 'Hükmen', WO: 'Hükmen', TBD: 'Saat belli değil' };
  return `<span class="badge warn">${tr[f.status.short] || esc(f.status.long)}</span>`;
}

function score(f) {
  if (f.status.group === 'scheduled' || f.goals.home == null) return '<span class="vs">-</span>';
  return `<span class="sc ${f.status.group === 'live' ? 'live' : ''}">${f.goals.home} - ${f.goals.away}</span>`;
}

const leagueLogo = id => (state.meta?.leagues || []).find(l => l.id === id);

// Ana liste satırı (görseldeki "Canlı Maçlar" listesi gibi)
export function matchRow(f, { showDate = false, showLeague = true } = {}) {
  const lg = leagueLogo(f.league.id);
  return `<a class="match-row" href="#/mac/${f.id}">
    ${showLeague ? `<span class="m-league">${img(f.league.logo, f.league.name, 'lg-logo')}<span>${esc(lg?.name || f.league.name)}</span></span>` : ''}
    <span class="m-time">${showDate ? `<small>${shortDate(dateOfTs(f.timestamp))}</small>` : ''}${hhmm(f.timestamp)}</span>
    <span class="m-team home"><span class="tn">${esc(f.home.name)}</span>${img(f.home.logo, f.home.name)}</span>
    <span class="m-score">${score(f)}</span>
    <span class="m-team away">${img(f.away.logo, f.away.name)}<span class="tn">${esc(f.away.name)}</span></span>
    <span class="m-status">${statusBadge(f)}</span>
  </a>`;
}

export function formDots(form = '') {
  return `<span class="form">${(form || '').slice(-5).split('').map(c =>
    `<i class="f-${c}" title="${{ W: 'Galibiyet', D: 'Beraberlik', L: 'Mağlubiyet' }[c] || ''}"></i>`).join('')}</span>`;
}

export function standingsTable(rows, { compact = false, highlight = [] } = {}) {
  if (!rows.length) return '<p class="muted pad">Bu lig için henüz puan durumu yayımlanmadı.</p>';
  return `<div class="table-wrap"><table class="standings ${compact ? 'compact' : ''}">
    <thead><tr><th>#</th><th class="l">Takım</th><th title="Oynanan">O</th>
      ${compact ? '' : '<th title="Galibiyet">G</th><th title="Beraberlik">B</th><th title="Mağlubiyet">M</th><th title="Atılan gol">AG</th><th title="Yenilen gol">YG</th>'}
      <th title="Averaj">AV</th><th title="Puan">P</th><th class="hide-sm">Son 5</th></tr></thead>
    <tbody>${rows.map(r => `<tr class="${highlight.includes(r.team.id) ? 'hl' : ''} ${zone(r.description)}">
      <td>${r.rank}</td>
      <td class="l"><a href="#/takim/${r.team.id}" class="t-cell">${img(r.team.logo, r.team.name)}<span>${esc(r.team.name)}</span></a></td>
      <td>${r.played}</td>
      ${compact ? '' : `<td>${r.win}</td><td>${r.draw}</td><td>${r.lose}</td><td>${r.goalsFor}</td><td>${r.goalsAgainst}</td>`}
      <td>${r.goalsDiff > 0 ? '+' : ''}${r.goalsDiff}</td><td class="pts">${r.points}</td>
      <td class="hide-sm">${formDots(r.form)}</td></tr>`).join('')}</tbody></table></div>`;
}
function zone(desc = '') {
  if (!desc) return '';
  if (/Champions League/i.test(desc)) return 'z-ucl';
  if (/Europa League/i.test(desc)) return 'z-uel';
  if (/Conference/i.test(desc)) return 'z-uecl';
  if (/Relegation/i.test(desc)) return 'z-rel';
  return '';
}

export function favButton(team) {
  const on = favorites.isTeam(team.id);
  return `<button class="fav-btn ${on ? 'on' : ''}" data-fav-team='${esc(JSON.stringify({ id: team.id, name: team.name, logo: team.logo }))}' aria-pressed="${on}">
    ${icon.star}<span>${on ? 'Favorilerde' : 'Favorilere ekle'}</span></button>`;
}

export function leagueTabs(active, hrefFor) {
  return `<nav class="league-tabs" aria-label="Ligler">${state.meta.leagues.map(l => `
    <a class="lt-tab ${l.id === active ? 'active' : ''}" href="${hrefFor(l)}">
      ${img(`https://media.api-sports.io/football/leagues/${l.id}.png`, l.name, 'lg-logo')}<span>${esc(l.name)}</span></a>`).join('')}</nav>`;
}

export function panel(title, body, { iconHtml = '', link = null, extra = '' } = {}) {
  return `<section class="panel">
    <header class="panel-h"><h2>${iconHtml}${esc(title)}</h2>${extra}${link ? `<a class="more" href="${link.href}">${esc(link.text)} ${icon.arrow}</a>` : ''}</header>
    <div class="panel-b">${body}</div></section>`;
}
