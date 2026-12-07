// ------------------------------------------------------------
// config.js — Projenin bütün ayarları tek yerde.
// Gizli bilgiler (API anahtarı) .env dosyasından okunur,
// ASLA bu dosyaya veya frontend koduna yazılmaz.
// ------------------------------------------------------------
require('dotenv').config({ quiet: true });

const config = {
  port: Number(process.env.PORT || 3000),

  // API-Football (api-sports.io) anahtarı — sadece sunucu tarafında kullanılır.
  apiKey: process.env.API_FOOTBALL_KEY || '',
  apiBase: process.env.API_FOOTBALL_BASE || 'https://v3.football.api-sports.io',

  // Türkiye saat dilimi: bütün "bugün" hesapları buna göre yapılır.
  timezone: 'Europe/Istanbul',

  // API-Football'da 2026/2027 sezonu "2026" olarak geçer.
  season: Number(process.env.SEASON || 2026),

  // Şimdilik sadece Aralık 2026 ve Ocak 2027 fikstürleri gösterilir.
  fixtureRange: {
    from: process.env.FIXTURE_FROM || '2026-12-01',
    to: process.env.FIXTURE_TO || '2027-01-31',
  },

  // Takip edilen 6 lig (API-Football lig ID'leri)
  leagues: [
    { id: 203, slug: 'super-lig', name: 'Trendyol Süper Lig', country: 'Türkiye' },
    { id: 39, slug: 'premier-league', name: 'Premier League', country: 'İngiltere' },
    { id: 140, slug: 'la-liga', name: 'La Liga', country: 'İspanya' },
    { id: 135, slug: 'serie-a', name: 'Serie A', country: 'İtalya' },
    { id: 78, slug: 'bundesliga', name: 'Bundesliga', country: 'Almanya' },
    { id: 61, slug: 'ligue-1', name: 'Ligue 1', country: 'Fransa' },
  ],

  // Önbellek süreleri (saniye). Ücretsiz planda günlük 100 istek var,
  // bu yüzden aynı veriyi her ziyaretçi için tekrar tekrar istemiyoruz.
  ttl: {
    live: Number(process.env.LIVE_TTL || 60),          // canlı maç varken bugünün maçları
    todayIdle: Number(process.env.TODAY_IDLE_TTL || 1800), // bugün ama canlı maç yokken
    future: 6 * 3600,        // gelecek günler
    pastUnfinished: 600,     // geçmiş gün ama bitmemiş/ertelenmiş maç var
    standings: Number(process.env.STANDINGS_TTL || 1800),
    team: 24 * 3600,
    squad: 12 * 3600,
    player: 6 * 3600,
    transfers: 12 * 3600,
    match: 120,              // maç detayı (bitmiş maçlar kalıcı saklanır)
    h2h: 24 * 3600,
    topscorers: 3600,
    news: 900,
    search: 24 * 3600,
  },

  // Haber kaynakları (RSS). İstediğin kaynağı .env dosyasından ekleyebilirsin.
  newsFeeds: (process.env.NEWS_FEEDS ||
    'https://www.haberturk.com/rss/spor.xml,https://feeds.bbci.co.uk/sport/football/rss.xml')
    .split(',').map(s => s.trim()).filter(Boolean),

  // Sadece otomatik testlerde saati değiştirmek için (NODE_ENV=test).
  isTest: process.env.NODE_ENV === 'test',
  dbFile: process.env.DB_FILE || require('path').join(__dirname, '..', 'data', 'league-tracker.db'),
};

config.leagueIds = config.leagues.map(l => l.id);
module.exports = config;
