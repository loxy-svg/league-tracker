// pages/player.js — Oyuncu profili
import { api } from '../api.js';
import { esc, img, posTr } from '../utils.js';
import { panel, loader, errorBox, freshness } from '../components.js';

export async function render(el, [id]) {
  el.innerHTML = loader('Oyuncu bilgileri alınıyor…');
  let r;
  try { r = await api(`/players/${id}`); } catch (err) { el.innerHTML = errorBox(err); return; }
  const { player: p, team, league, totals: t } = r;
  const full = [p.firstname, p.lastname].filter(Boolean).join(' ') || p.name;

  el.innerHTML = `<div class="profile-h">
      ${img(p.photo, p.name, 'photo-xl')}
      <div class="info"><h1>${esc(p.name)}</h1>
        <div class="meta"><span>${esc(full)}</span>${p.nationality ? `<span>${esc(p.nationality)}</span>` : ''}${p.age ? `<span>${p.age} yaş</span>` : ''}</div>
        <div class="meta">
          ${team ? `<a class="t-cell" href="#/takim/${team.id}">${img(team.logo, team.name, 'logo', 22)} ${esc(team.name)}</a>` : ''}
          <span>Mevki: <b>${esc(posTr(r.position))}</b></span>
          <span>Forma no: <b>${r.number ?? '—'}</b></span>
          ${p.height ? `<span>Boy: ${esc(p.height)}</span>` : ''}
        </div>
      </div>
      <a class="btn ghost sm" href="#/karsilastir/oyuncu?a=${p.id}">Karşılaştır</a>
    </div>
    ${r.stale ? freshness(r) : ''}
    ${panel('2026/27 Sezon İstatistikleri (tüm turnuvalar)', `<div class="stat-grid">
      <div class="stat"><b>${t.appearances}</b><span>Maç</span></div>
      <div class="stat"><b>${t.minutes.toLocaleString('tr-TR')}</b><span>Dakika</span></div>
      <div class="stat hot"><b>${t.goals}</b><span>Gol</span></div>
      <div class="stat hot"><b>${t.assists}</b><span>Asist</span></div>
      <div class="stat"><b><span class="card-y"></span> ${t.yellow}</b><span>Sarı kart</span></div>
      <div class="stat"><b><span class="card-r"></span> ${t.red}</b><span>Kırmızı kart</span></div>
      <div class="stat"><b>${t.shots}</b><span>Şut (${t.shotsOn} isabetli)</span></div>
      <div class="stat"><b>${t.keyPasses}</b><span>Kilit pas</span></div>
      ${t.rating ? `<div class="stat hot"><b>${t.rating}</b><span>Ortalama performans puanı</span></div>` : ''}
    </div>`, { extra: r.stale ? '' : freshness(r) })}
    <div style="margin-top:22px">${panel('Turnuvalara Göre', `<div class="table-wrap"><table><thead><tr><th class="l">Turnuva</th><th class="l hide-sm">Takım</th><th>Maç</th><th>Dk</th><th>Gol</th><th>Asist</th><th>SK</th><th>KK</th><th>Puan</th></tr></thead>
      <tbody>${r.competitions.map(c => `<tr><td class="l"><span class="t-cell">${img(c.league.logo, c.league.name, 'logo', 22)}<span>${esc(c.league.name)}</span></span></td>
        <td class="l hide-sm">${esc(c.team.name)}</td><td>${c.appearances}</td><td>${c.minutes}</td><td class="pts">${c.goals}</td><td>${c.assists}</td><td>${c.yellow}</td><td>${c.red}</td><td>${c.rating ?? '—'}</td></tr>`).join('')}</tbody></table></div>`)}</div>`;
}
