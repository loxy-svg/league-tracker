// pages/transfers.js — Transfer merkezi: lig → takım seç → gelen/giden oyuncular
import { api } from '../api.js';
import { state } from '../state.js';
import { esc, img, qs } from '../utils.js';
import { loader, errorBox, freshness, leagueTabs, panel } from '../components.js';
import { favorites } from '../store.js';
import { transferLists } from './team.js';

export async function render(el, _p, query) {
  const leagueId = Number(query.lig) || state.meta.leagues[0].id;
  el.innerHTML = `<div class="page-h"><div><h1>Transfer Merkezi</h1><p>${esc(state.meta.season)} yaz döneminden bu yana yapılan transferler (kaynak: API-Football).</p></div></div>
    ${leagueTabs(leagueId, l => '#/transferler' + qs({ lig: l.id }))}
    <div id="tr-teams">${loader()}</div><div id="tr-body" style="margin-top:18px"></div>`;
  let table;
  try { table = (await api(`/standings/${leagueId}`)).table; }
  catch (err) { el.querySelector('#tr-teams').innerHTML = errorBox(err); return; }
  const teams = table.map(r => r.team).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const favInLeague = favorites.get().teams.find(t => teams.some(x => x.id === t.id));
  const teamId = Number(query.takim) || favInLeague?.id || teams[0]?.id;

  el.querySelector('#tr-teams').innerHTML = `<div class="chips">${teams.map(t => `<a class="chip ${t.id === teamId ? 'on' : ''}" href="#/transferler${qs({ lig: leagueId, takim: t.id })}" style="display:inline-flex;align-items:center;gap:8px">${img(t.logo, t.name, 'logo', 20)}${esc(t.name)}</a>`).join('')}</div>`;
  if (!teamId) return;
  const team = teams.find(t => t.id === teamId) || { name: '' };
  const box = el.querySelector('#tr-body');
  box.innerHTML = panel(team.name, loader());
  try {
    const t = await api(`/teams/${teamId}/transfers`);
    box.innerHTML = panel(`${team.name} · Transferler`, transferLists(t), { extra: freshness(t), link: { href: `#/takim/${teamId}`, text: 'Takım profili' } });
  } catch (err) { box.innerHTML = panel(team.name, errorBox(err)); }
}
