// ------------------------------------------------------------
// time.js — Tarih/saat yardımcıları (Europe/Istanbul).
// "Bugün" her istekte yeniden hesaplanır; hiçbir yerde sabit tarih yok.
// ------------------------------------------------------------
const config = require('../config');

let testOffsetMs = 0; // sadece testlerde kullanılır

function now() {
  return new Date(Date.now() + testOffsetMs);
}

// Testlerde "saati ileri al" (örn. 7 Aralık → 8 Aralık) için.
function setTestNow(isoString) {
  if (!config.isTest) throw new Error('Saat sadece test modunda değiştirilebilir');
  testOffsetMs = isoString ? new Date(isoString).getTime() - Date.now() : 0;
}

// Verilen anın İstanbul'daki tarihini YYYY-MM-DD olarak döndürür.
function istanbulDate(d = now()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: config.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d);
}

function todayIstanbul() {
  return istanbulDate(now());
}

function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

function isValidYmd(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'));
}

function inFixtureRange(ymd) {
  return ymd >= config.fixtureRange.from && ymd <= config.fixtureRange.to;
}

module.exports = { now, setTestNow, istanbulDate, todayIstanbul, addDays, isValidYmd, inFixtureRange };
