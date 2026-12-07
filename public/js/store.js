// store.js — Favoriler ve bildirim ayarları (tarayıcının localStorage'ında saklanır)
const KEY = 'lt-favorites-v1';

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { teams: [], leagues: [] }; }
  catch { return { teams: [], leagues: [] }; }
}
function save(f) {
  try { localStorage.setItem(KEY, JSON.stringify(f)); } catch { /* gizli sekme vb. */ }
  window.dispatchEvent(new CustomEvent('favchange'));
}

export const favorites = {
  get: load,
  isTeam: id => load().teams.some(t => t.id === id),
  isLeague: id => load().leagues.includes(id),
  toggleTeam(team) {
    const f = load();
    const i = f.teams.findIndex(t => t.id === team.id);
    if (i >= 0) f.teams.splice(i, 1); else f.teams.push({ id: team.id, name: team.name, logo: team.logo });
    save(f);
    return i < 0;
  },
  toggleLeague(id) {
    const f = load();
    const i = f.leagues.indexOf(id);
    if (i >= 0) f.leagues.splice(i, 1); else f.leagues.push(id);
    save(f);
    return i < 0;
  },
};

// ---- Maç bildirimleri ----
// Site açıkken favori takımların maçlarında gol / başlama / bitiş olursa
// tarayıcı bildirimi gösterilir.
const seen = new Map(); // fixtureId → "durum|skor"

export const notifications = {
  supported: () => 'Notification' in window,
  enabled: () => 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem('lt-notify') === '1',
  async enable() {
    if (!('Notification' in window)) return false;
    const p = await Notification.requestPermission();
    if (p === 'granted') localStorage.setItem('lt-notify', '1');
    return p === 'granted';
  },
  disable() { localStorage.setItem('lt-notify', '0'); },

  // Her fikstür yenilemesinde çağrılır
  check(fixtures) {
    const favIds = new Set(load().teams.map(t => t.id));
    for (const f of fixtures) {
      if (!favIds.has(f.home.id) && !favIds.has(f.away.id)) continue;
      const sig = `${f.status.group}|${f.goals.home}-${f.goals.away}`;
      const prev = seen.get(f.id);
      seen.set(f.id, sig);
      if (prev === undefined || prev === sig || !this.enabled()) continue;
      const [pGroup] = prev.split('|');
      let title = 'Skor değişti';
      if (pGroup === 'scheduled' && f.status.group === 'live') title = 'Maç başladı';
      else if (f.status.group === 'finished' && pGroup !== 'finished') title = 'Maç bitti';
      else if (sig.split('|')[1] !== prev.split('|')[1]) title = 'GOL!';
      try {
        new Notification(`${title} — ${f.league.name}`, {
          body: `${f.home.name} ${f.goals.home ?? 0} - ${f.goals.away ?? 0} ${f.away.name}`,
          icon: f.home.logo, tag: 'lt-' + f.id,
        });
      } catch { /* bazı mobil tarayıcılar desteklemez */ }
    }
  },
};
