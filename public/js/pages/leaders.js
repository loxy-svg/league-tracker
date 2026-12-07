// pages/leaders.js — Oyuncular: gol krallığı ve asist krallığı (6 lig)
import { api } from '../api.js';
import { state } from '../state.js';
import { esc, qs } from '../utils.js';
import { loader, errorBox, freshness, leagueTabs, panel } from '../components.js';
import { leadersTable } from './league.js';

export async function render(el, _p, query) {
  const leagueId = Number(query.lig) || state.meta.leagues[0].id;
  el.innerHTML = `<div class="page-h"><div><h1>Oyuncular</h1><p>Gol ve asist krallığı · oyuncuya tıklayınca profil açılır. Karşılaştırma için <a href="#/karsilastir/oyuncu" style="color:#a8b6ff">Oyuncu Karşılaştır</a>.</p></div></div>
    ${leagueTabs(leagueId, l => '#/oyuncular' + qs({ lig: l.id }))}
    <div class="grid g-2"><div id="gk"></div><div id="ak"></div></div>`;
  const load = async (sel, kind, title, key) => {
    const box = el.querySelector(sel);
    box.innerHTML = panel(title, loader());
    try {
      const r = await api(`/leagues/${leagueId}/${kind}`);
      box.innerHTML = panel(title, leadersTable(r.players, key), { extra: freshness(r) });
    } catch (err) { box.innerHTML = panel(title, errorBox(err)); }
  };
  load('#gk', 'topscorers', 'Gol Krallığı', 'goals');
  load('#ak', 'topassists', 'Asist Krallığı', 'assists');
}
