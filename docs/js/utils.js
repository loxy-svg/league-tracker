// utils.js — küçük yardımcı fonksiyonlar (tarih biçimleme, güvenli HTML, görsel yedeği)
export const TZ = 'Europe/Istanbul';

// Kullanıcıdan/API'den gelen metni HTML'e güvenle koymak için
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function istanbulYmd(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// "2026-12-07" → "7 Aralık 2026 Pazartesi"
export function longDate(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' })
    .format(new Date(Date.UTC(y, m - 1, d)));
}
export function shortDate(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  // Bugünden 90 günden uzak tarihlerde (örn. eski H2H maçları) yılı da göster
  const far = Math.abs(Date.UTC(y, m - 1, d) - Date.parse(istanbulYmd() + 'T00:00:00Z')) > 90 * 864e5;
  return new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(far ? { year: 'numeric' } : { weekday: 'short' }) })
    .format(new Date(Date.UTC(y, m - 1, d)));
}

// Maç saatini her zaman Türkiye saatine göre göster
export function hhmm(ts) {
  return new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(ts * 1000));
}
export function dateOfTs(ts) { return istanbulYmd(new Date(ts * 1000)); }

// Cihaz saati yanlış olsa bile 'kaç dk önce' doğru çıksın diye sunucu saatine göre düzeltme
let clockOffset = 0;
export function setServerTime(iso) { clockOffset = Date.parse(iso) - Date.now(); }

export function ago(ms) {
  const s = Math.round((Date.now() + clockOffset - ms) / 1000);
  if (s < 60) return 'az önce';
  if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
  if (s < 86400) return `${Math.floor(s / 3600)} saat önce`;
  return `${Math.floor(s / 86400)} gün önce`;
}

export function initials(name = '?') {
  return name.replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter(Boolean).slice(0, 3).map(w => w[0]).join('').toUpperCase() || '?';
}

// Görsel: kırık bağlantıda otomatik olarak kısaltma rozetine dönüşür (bkz. app.js)
// size: piksel olarak genişlik/yükseklik (isteğe bağlı)
export function img(src, name, cls = 'logo', size = null) {
  const st = size ? ` style="width:${size}px;height:${size}px"` : '';
  if (!src) return `<span class="${cls} fallback"${st} aria-label="${esc(name)}">${esc(initials(name))}</span>`;
  return `<img class="${cls}"${st} src="${esc(src)}" alt="${esc(name)}" loading="lazy" data-fallback="${esc(initials(name))}">`;
}

export function qs(params) {
  const u = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v != null && v !== '' && u.set(k, v));
  const s = u.toString();
  return s ? '?' + s : '';
}

export const POS_TR = { Goalkeeper: 'Kaleci', Defender: 'Defans', Midfielder: 'Orta Saha', Attacker: 'Forvet', G: 'Kaleci', D: 'Defans', M: 'Orta Saha', F: 'Forvet' };
export const posTr = p => POS_TR[p] || p || '—';
