// pages/compare.js — Takım ve oyuncu karşılaştırma
// #/karsilastir/takim?a=611&b=645   #/karsilastir/oyuncu?a=..&b=..
import { api } from '../api.js';
import { state } from '../state.js';
import { esc, img, qs, posTr } from '../utils.js';
import { panel, loader, errorBox, formDots } from '../components.js';

export async function render(el, [kind], query) {
  const isTeam = kind === 'takim';
  const a = Number(query.a) || null, b = Number(query.b) || null;
  el.innerHTML = `<div class="page-h"><div><h1>${isTeam ? 'Takım' : 'Oyuncu'} Karşılaştırma</h1><p>İki ${isTeam ? 'takım' : 'oyuncu'} seç (en az 3 harf yazarak ara).</p></div>
      <div class="chips"><a class="chip ${isTeam ? 'on' : ''}" href="#/karsilastir/takim">Takım</a><a class="chip ${!isTeam ? 'on' : ''}" href="#/karsilastir/oyuncu">Oyuncu</a></div></div>
    <div class="cmp-pickers"><div class="picker" data-slot="a"></div><span class="cmp-vs">VS</span><div class="picker" data-slot="b"></div></div>
    <div id="cmp-out"></div>`;

  const setSlot = (slot, id) => { const p = { a, b }; p[slot] = id; location.hash = `#/karsilastir/${kind}` + qs(p); };
  el.querySelectorAll('.picker').forEach(pk => {
    const slot = pk.dataset.slot;
    pk.innerHTML = `<input class="input" placeholder="${isTeam ? 'Takım adı…' : 'Oyuncu adı…'}" aria-label="${slot === 'a' ? 'Birinci' : 'İkinci'} seçim"><div class="results" hidden></div><div class="chosen-box"></div>`;
    const input = pk.querySelector('input'), res = pk.querySelector('.results');
    let t;
    input.oninput = () => {
      clearTimeout(t);
      const q = input.value.trim();
      if (q.length < 3) { res.hidden = true; return; }
      t = setTimeout(async () => {
        try {
          const r = await api('/search' + qs({ q }));
          const items = isTeam ? r.teams : r.players;
          res.innerHTML = items.length ? items.map(x => `<button data-id="${x.id}">${img(isTeam ? x.logo : x.photo, x.name, isTeam ? 'logo' : 'photo', 28)}<span>${esc(x.name)}${isTeam ? ` <span class="muted small">${esc(x.country || '')}</span>` : ''}</span></button>`).join('') : '<div class="pad muted">Sonuç yok</div>';
          res.hidden = false;
          res.querySelectorAll('[data-id]').forEach(btn => btn.onclick = () => setSlot(slot, Number(btn.dataset.id)));
        } catch (err) { res.innerHTML = `<div class="pad muted">${esc(err.message)}</div>`; res.hidden = false; }
      }, 350);
    };
  });

  const out = el.querySelector('#cmp-out');
  if (!a && !b) { out.innerHTML = ''; return; }
  out.innerHTML = loader();
  try {
    if (isTeam) await compareTeams(el, out, a, b);
    else await comparePlayers(el, out, a, b);
  } catch (err) { out.innerHTML = errorBox(err); }
}

function chosen(el, slot, html) { el.querySelector(`[data-slot="${slot}"] .chosen-box`).innerHTML = `<div class="chosen">${html}</div>`; }

function table(rows) {
  return `<div class="table-wrap"><table class="cmp-table"><tbody>${rows.map(([label, x, y, higherBetter = true]) => {
    const nx = parseFloat(x), ny = parseFloat(y);
    const win = higherBetter !== null && !isNaN(nx) && !isNaN(ny) && nx !== ny ? ((nx > ny) === higherBetter ? 'x' : 'y') : '';
    return `<tr><td class="${win === 'x' ? 'win' : ''}">${esc(x ?? '—')}</td><td>${esc(label)}</td><td class="${win === 'y' ? 'win' : ''}">${esc(y ?? '—')}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}

async function teamData(id) {
  const info = await api(`/teams/${id}`);
  let stats = null, row = null;
  if (info.league) {
    [stats, row] = await Promise.all([
      api(`/teams/${id}/stats?league=${info.league.id}`).catch(() => null),
      api(`/standings/${info.league.id}`).then(r => r.table.find(x => x.team.id === id)).catch(() => null),
    ]);
  }
  return { ...info, stats, row };
}

async function compareTeams(el, out, a, b) {
  const [A, B] = await Promise.all([a ? teamData(a) : null, b ? teamData(b) : null]);
  if (A) chosen(el, 'a', `${img(A.team.logo, A.team.name, 'logo', 40)}<a href="#/takim/${A.team.id}">${esc(A.team.name)}</a>`);
  if (B) chosen(el, 'b', `${img(B.team.logo, B.team.name, 'logo', 40)}<a href="#/takim/${B.team.id}">${esc(B.team.name)}</a>`);
  if (!A || !B) { out.innerHTML = '<section class="panel"><div class="empty">Karşılaştırmak için ikinci takımı da seç.</div></section>'; return; }
  const s = x => x.stats?.fixtures || {};
  const rows = [
    ['Lig', A.league?.name, B.league?.name, null],
    ['Sıralama', A.row?.rank, B.row?.rank, false],
    ['Puan', A.row?.points, B.row?.points],
    ['Oynanan', s(A).played?.total, s(B).played?.total, null],
    ['Galibiyet', s(A).wins?.total, s(B).wins?.total],
    ['Beraberlik', s(A).draws?.total, s(B).draws?.total, null],
    ['Mağlubiyet', s(A).loses?.total, s(B).loses?.total, false],
    ['Atılan gol', A.stats?.goals?.for?.total, B.stats?.goals?.for?.total],
    ['Yenilen gol', A.stats?.goals?.against?.total, B.stats?.goals?.against?.total, false],
    ['Averaj', A.row?.goalsDiff, B.row?.goalsDiff],
    ['Gol yemediği maç', A.stats?.cleanSheet?.total, B.stats?.cleanSheet?.total],
    ['Teknik direktör', A.coach?.name, B.coach?.name, null],
    ['Stadyum', A.venue?.name, B.venue?.name, null],
  ];
  let h2hHtml = '';
  try {
    const h = await api(`/h2h?a=${a}&b=${b}`);
    const fin = h.matches.filter(m => m.status.group === 'finished');
    let wa = 0, wb = 0, d = 0;
    fin.forEach(m => { const ga = m.home.id === a ? m.goals.home : m.goals.away, gb = m.home.id === a ? m.goals.away : m.goals.home; ga > gb ? wa++ : gb > ga ? wb++ : d++; });
    h2hHtml = panel('Aralarındaki Son Maçlar (H2H)', table([['Galibiyet', wa, wb], ['Beraberlik', d, d, null]]));
  } catch { /* H2H opsiyonel */ }
  out.innerHTML = `<div class="grid">${panel('Karşılaştırma · 2026/27', table(rows) + `<div class="pad" style="display:flex;justify-content:space-between">${formDots(A.stats?.form)}<span class="muted small">Son 5 maç</span>${formDots(B.stats?.form)}</div>`)}${h2hHtml}</div>`;
}

async function comparePlayers(el, out, a, b) {
  const [A, B] = await Promise.all([a ? api(`/players/${a}`) : null, b ? api(`/players/${b}`) : null]);
  const head = P => `${img(P.player.photo, P.player.name, 'photo', 44)}<div><a href="#/oyuncu/${P.player.id}">${esc(P.player.name)}</a><div class="muted small">${esc(P.team?.name || '')} · ${esc(posTr(P.position))}</div></div>`;
  if (A) chosen(el, 'a', head(A));
  if (B) chosen(el, 'b', head(B));
  if (!A || !B) { out.innerHTML = '<section class="panel"><div class="empty">Karşılaştırmak için ikinci oyuncuyu da seç.</div></section>'; return; }
  const t = x => x.totals;
  const per90 = (v, m) => (m ? ((v / m) * 90).toFixed(2) : '0');
  out.innerHTML = panel('Sezon karşılaştırması · 2026/27 (tüm turnuvalar)', table([
    ['Takım', A.team?.name, B.team?.name, null],
    ['Mevki', posTr(A.position), posTr(B.position), null],
    ['Yaş', A.player.age, B.player.age, null],
    ['Maç', t(A).appearances, t(B).appearances],
    ['Dakika', t(A).minutes, t(B).minutes],
    ['Gol', t(A).goals, t(B).goals],
    ['Asist', t(A).assists, t(B).assists],
    ['90 dk başına gol', per90(t(A).goals, t(A).minutes), per90(t(B).goals, t(B).minutes)],
    ['Şut / isabetli', `${t(A).shots} / ${t(A).shotsOn}`, `${t(B).shots} / ${t(B).shotsOn}`, null],
    ['Kilit pas', t(A).keyPasses, t(B).keyPasses],
    ['Sarı kart', t(A).yellow, t(B).yellow, false],
    ['Kırmızı kart', t(A).red, t(B).red, false],
    ['Ort. performans puanı', t(A).rating, t(B).rating],
  ]));
}
