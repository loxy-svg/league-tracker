// pages/team.js — Takım profili
import { api } from '../api.js';
import { esc, img, posTr, longDate } from '../utils.js';
import { panel, loader, errorBox, freshness, matchRow, standingsTable, favButton, formDots, icon } from '../components.js';

export async function render(el, [id]) {
  id = Number(id);
  el.innerHTML = loader('Takım bilgileri alınıyor…');
  let info;
  try { info = await api(`/teams/${id}`); } catch (err) { el.innerHTML = errorBox(err); return; }
  const { team, venue, league, coach } = info;

  el.innerHTML = `<div class="profile-h">
      ${img(team.logo, team.name, 'logo-xl')}
      <div class="info"><h1>${esc(team.name)}</h1>
        <div class="meta">
          ${league ? `<a href="#/lig/${league.id}">${esc(league.name)}</a>` : ''}
          ${team.country ? `<span>${esc(team.country)}</span>` : ''}
          ${team.founded ? `<span>Kuruluş: ${team.founded}</span>` : ''}
          ${venue?.id ? `<a href="#/stadyum/${venue.id}">🏟 ${esc(venue.name)}</a>` : ''}
        </div>
        <div class="meta">${coach ? `<span>Teknik direktör: <b>${esc(coach.name)}</b></span>` : '<span class="muted">Teknik direktör bilgisi yok</span>'}</div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">${favButton(team)}<a class="btn ghost sm" href="#/karsilastir/takim?a=${team.id}">Karşılaştır</a></div>
    </div>
    <div class="grid g-side">
      <div class="grid" style="align-content:start">
        <div id="t-stats"></div>
        <div id="t-matches"></div>
        <div id="t-squad"></div>
        <div id="t-transfers"></div>
      </div>
      <div class="grid" style="align-content:start">
        <div id="t-table"></div>
        ${coach ? panel('Teknik Direktör', `<div class="p-card" style="margin:12px 18px">${img(coach.photo, coach.name, 'photo', 56)}<div><div class="nm">${esc(coach.name)}</div><div class="sub">${esc(coach.nationality || '')}${coach.age ? ' · ' + coach.age + ' yaş' : ''}</div></div></div>`) : ''}
        ${venue?.name ? panel('Stadyum', `<dl class="kv"><dt>Ad</dt><dd>${esc(venue.name)}</dd><dt>Şehir</dt><dd>${esc(venue.city || '—')}</dd><dt>Kapasite</dt><dd>${venue.capacity ? venue.capacity.toLocaleString('tr-TR') : '—'}</dd><dt>Zemin</dt><dd>${esc(venue.surface || '—')}</dd></dl>`, { link: venue.id ? { href: `#/stadyum/${venue.id}`, text: 'Detay' } : null }) : ''}
      </div>
    </div>`;

  const set = (sel, html) => { const b = el.querySelector(sel); if (b) b.innerHTML = html; };
  set('#t-stats', panel('Sezon İstatistikleri', loader()));
  set('#t-matches', panel('Son ve Gelecek Maçlar', loader()));
  set('#t-squad', panel('Güncel Kadro', loader()));
  set('#t-transfers', panel('Transferler', loader()));
  set('#t-table', panel('Puan Durumu', loader()));

  if (league) {
    api(`/teams/${id}/stats?league=${league.id}`).then(s => {
      const f = s.fixtures || {};
      set('#t-stats', panel('Sezon İstatistikleri', `<div class="stat-grid">
        <div class="stat"><b>${f.played?.total ?? '—'}</b><span>Oynanan</span></div>
        <div class="stat hot"><b>${f.wins?.total ?? '—'}</b><span>Galibiyet</span></div>
        <div class="stat"><b>${f.draws?.total ?? '—'}</b><span>Beraberlik</span></div>
        <div class="stat"><b>${f.loses?.total ?? '—'}</b><span>Mağlubiyet</span></div>
        <div class="stat hot"><b>${s.goals?.for?.total ?? '—'}</b><span>Atılan gol (ort. ${s.goals?.avgFor?.total ?? '—'})</span></div>
        <div class="stat"><b>${s.goals?.against?.total ?? '—'}</b><span>Yenilen gol (ort. ${s.goals?.avgAgainst?.total ?? '—'})</span></div>
        <div class="stat"><b>${s.cleanSheet?.total ?? '—'}</b><span>Gol yemediği maç</span></div>
        <div class="stat"><b>${s.lineups?.[0]?.formation ?? '—'}</b><span>En çok kullanılan diziliş</span></div>
      </div><div class="pad" style="padding-top:0">Form: ${formDots(s.form)}</div>`, { extra: freshness(s) }));
    }).catch(err => set('#t-stats', panel('Sezon İstatistikleri', errorBox(err, false))));

    api(`/standings/${league.id}`).then(r => {
      const i = r.table.findIndex(x => x.team.id === id);
      const from = Math.max(0, Math.min(i - 3, r.table.length - 7));
      set('#t-table', panel('Puan Durumu', standingsTable(r.table.slice(from, from + 7), { compact: true, highlight: [id] }), { link: { href: `#/puan-durumu/${league.id}`, text: 'Tümü' } }));
    }).catch(err => set('#t-table', panel('Puan Durumu', errorBox(err, false))));
  } else {
    set('#t-stats', panel('Sezon İstatistikleri', '<div class="empty">Bu takım takip edilen 6 ligde değil.</div>'));
    set('#t-table', '');
  }

  api(`/teams/${id}/matches`).then(m => {
    set('#t-matches', panel('Son ve Gelecek Maçlar',
      `<div class="group-h">Son maçlar</div>${m.last.length ? [...m.last].sort((a, b) => b.timestamp - a.timestamp).map(f => matchRow(f, { showDate: true })).join('') : '<div class="empty">Maç yok</div>'}
       <div class="group-h">Gelecek maçlar</div>${m.next.length ? m.next.map(f => matchRow(f, { showDate: true })).join('') : '<div class="empty">Planlanmış maç yok</div>'}`));
  }).catch(err => set('#t-matches', panel('Son ve Gelecek Maçlar', errorBox(err, false))));

  api(`/teams/${id}/squad`).then(s => {
    const groups = ['Goalkeeper', 'Defender', 'Midfielder', 'Attacker'];
    set('#t-squad', panel(`Güncel Kadro (${s.players.length})`, s.players.length ? groups.map(g => {
      const ps = s.players.filter(p => p.position === g);
      return ps.length ? `<div class="squad-group"><h3>${posTr(g)}</h3><div class="squad">${ps.map(p => `<a class="p-card" href="#/oyuncu/${p.id}">
        ${img(p.photo, p.name, 'photo')}<div><div class="nm">${esc(p.name)}</div><div class="sub">${posTr(p.position)}${p.age ? ' · ' + p.age + ' yaş' : ''}</div></div>
        ${p.number ? `<span class="num">${p.number}</span>` : ''}</a>`).join('')}</div></div>` : '';
    }).join('') : '<div class="empty">Kadro bilgisi yok.</div>', { extra: freshness(s) }));
  }).catch(err => set('#t-squad', panel('Güncel Kadro', errorBox(err, false))));

  api(`/teams/${id}/transfers`).then(t => set('#t-transfers', panel('Transferler (2026/27 dönemi)', transferLists(t), { extra: freshness(t) })))
    .catch(err => set('#t-transfers', panel('Transferler', errorBox(err, false))));
}

export function transferLists(t) {
  const row = (x, other) => `<tr><td class="l"><a class="t-cell" href="#/oyuncu/${x.player.id}">${img(`https://media.api-sports.io/football/players/${x.player.id}.png`, x.player.name, 'photo', 32)}<span>${esc(x.player.name)}</span></a></td>
    <td class="l"><a class="t-cell" href="#/takim/${other.id}">${img(other.logo, other.name || '', 'logo', 22)}<span class="hide-sm">${esc(other.name || '—')}</span></a></td>
    <td>${esc(trType(x.type))}</td><td class="hide-sm">${esc(longDate(x.date).split(' ').slice(0, 3).join(' '))}</td></tr>`;
  const table = (rows, dir) => rows.length ? `<div class="table-wrap"><table><thead><tr><th class="l">Oyuncu</th><th class="l">${dir === 'in' ? 'Geldiği takım' : 'Gittiği takım'}</th><th>Tür</th><th class="hide-sm">Tarih</th></tr></thead>
    <tbody>${rows.map(x => row(x, dir === 'in' ? x.out : x.in)).join('')}</tbody></table></div>` : '<div class="empty">Kayıt yok.</div>';
  return `<div class="group-h" style="color:#8ff0bb">↓ Gelen oyuncular (${t.incoming.length})</div>${table(t.incoming, 'in')}
    <div class="group-h" style="color:#ff9aa5">↑ Giden oyuncular (${t.outgoing.length})</div>${table(t.outgoing, 'out')}`;
}
function trType(t = '') {
  if (/loan/i.test(t)) return 'Kiralık';
  if (/free/i.test(t)) return 'Bonservissiz';
  if (/transfer/i.test(t)) return 'Transfer';
  if (/€|\d/.test(t)) return t;
  return t || '—';
}
