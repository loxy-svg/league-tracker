// pages/league.js — Tek lig sayfası: puan durumu, aylık fikstür, gol ve asist krallığı
import { api } from '../api.js';
import { state } from '../state.js';
import { esc, img, qs } from '../utils.js';
import { standingsTable, matchRow, loader, errorBox, freshness } from '../components.js';
import { favorites } from '../store.js';

const MONTHS = [['2026-12', 'Aralık 2026'], ['2027-01', 'Ocak 2027']];

export async function render(el, [id], query) {
  const league = state.meta.leagues.find(l => l.id === Number(id));
  if (!league) { el.innerHTML = '<div class="page"><h1>Lig bulunamadı</h1></div>'; return; }
  const tab = query.sekme || 'tablo';
  const month = query.ay || (state.meta.today.slice(0, 7) === '2027-01' ? '2027-01' : '2026-12');
  const link = (o) => `#/lig/${league.id}` + qs({ sekme: o.sekme, ay: o.ay });

  el.innerHTML = `<div class="profile-h">
      ${img(`https://media.api-sports.io/football/leagues/${league.id}.png`, league.name, 'logo-xl on-white')}
      <div class="info"><h1>${esc(league.name)}</h1><div class="meta"><span>${esc(league.country)}</span><span>${esc(state.meta.seasonLabel)} sezonu</span></div></div>
    </div>
    <section class="panel">
      <nav class="tabs">${[['tablo', 'Puan Durumu'], ['fikstur', 'Fikstür'], ['gol', 'Gol Krallığı'], ['asist', 'Asist Krallığı']].map(([k, t]) =>
        `<a href="${link({ sekme: k, ay: k === 'fikstur' ? month : null })}"><button class="${tab === k ? 'on' : ''}">${t}</button></a>`).join('')}</nav>
      <div id="lg-body">${loader()}</div>
    </section>`;
  const box = el.querySelector('#lg-body');
  try {
    if (tab === 'tablo') {
      const r = await api(`/standings/${league.id}`);
      box.innerHTML = freshness(r).replace('fresh-note', 'fresh-note pad') + standingsTable(r.table, { highlight: favorites.get().teams.map(t => t.id) });
    } else if (tab === 'fikstur') {
      const r = await api(`/leagues/${league.id}/fixtures?month=${month}`);
      const byRound = {};
      r.fixtures.forEach(f => (byRound[f.league.round] ||= []).push(f));
      box.innerHTML = `<div class="toolbar pad" style="margin:0">${MONTHS.map(([m, t]) => `<a class="chip ${m === month ? 'on' : ''}" href="${link({ sekme: 'fikstur', ay: m })}">${t}</a>`).join('')} ${freshness(r)}</div>` +
        (r.fixtures.length ? Object.entries(byRound).map(([round, fs]) => `<div class="group-h">${esc(round.replace('Regular Season - ', '') + '. Hafta')}</div><div class="no-league">${fs.map(f => matchRow(f, { showDate: true, showLeague: false })).join('')}</div>`).join('')
          : '<div class="empty">Bu ay için maç bulunamadı.</div>');
    } else {
      const kind = tab === 'gol' ? 'topscorers' : 'topassists';
      const r = await api(`/leagues/${league.id}/${kind}`);
      box.innerHTML = leadersTable(r.players, tab === 'gol' ? 'goals' : 'assists') + `<div class="pad">${freshness(r)}</div>`;
    }
  } catch (err) {
    box.innerHTML = errorBox(err);
  }
}

export function leadersTable(players, key) {
  if (!players.length) return '<div class="empty">Henüz veri yok.</div>';
  return `<div class="table-wrap"><table><thead><tr><th>#</th><th class="l">Oyuncu</th><th class="l">Takım</th><th>Maç</th><th>${key === 'goals' ? 'Gol' : 'Asist'}</th><th>${key === 'goals' ? 'Asist' : 'Gol'}</th></tr></thead>
    <tbody>${players.map(p => `<tr><td>${p.rank}</td>
      <td class="l"><a class="t-cell" href="#/oyuncu/${p.id}">${img(p.photo, p.name, 'photo', 34)}<span>${esc(p.name)}</span></a></td>
      <td class="l"><a class="t-cell" href="#/takim/${p.team?.id}">${img(p.team?.logo, p.team?.name || '')}<span class="hide-sm">${esc(p.team?.name || '')}</span></a></td>
      <td>${p.appearances}</td><td class="pts">${p[key]}</td><td>${key === 'goals' ? p.assists : p.goals}</td></tr>`).join('')}</tbody></table></div>`;
}
