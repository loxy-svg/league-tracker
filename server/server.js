// ------------------------------------------------------------
// server.js — Uygulamanın giriş noktası.
// Çalıştırmak için:  npm start   →  http://localhost:3000
// ------------------------------------------------------------
const path = require('path');
const express = require('express');
const config = require('./config');
const apiRoutes = require('./routes/api');

const app = express();
app.disable('x-powered-by');

// Basit güvenlik başlıkları
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// API cevapları tarayıcıda önbelleğe alınmasın (bayat veri riskini önler)
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, apiRoutes);

// Ön yüz dosyaları (HTML, CSS, JS)
app.use(express.static(path.join(__dirname, '..', 'public'), {
  setHeaders: (res, file) => { if (file.endsWith('.html')) res.set('Cache-Control', 'no-cache'); },
}));

app.get('/{*path}', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

if (require.main === module) {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) {
    console.error(`\nHATA: Node.js sürümünüz çok eski (${process.versions.node}). https://nodejs.org adresinden LTS sürümünü kurun.\n`);
    process.exit(1);
  }
  const server = app.listen(config.port, () => {
    console.log('\n==============================================');
    console.log('  League Tracker çalışıyor!');
    console.log(`  Tarayıcıda şu adresi açın:  http://localhost:${config.port}`);
    console.log('  (Bu pencereyi KAPATMAYIN — kapatırsanız site de kapanır)');
    console.log('==============================================\n');
    if (!config.apiKey) console.warn('UYARI: API_FOOTBALL_KEY tanımlı değil → .env dosyasını oluşturun (README.md, Kurulum 3. adım).\n');
  });
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\nHATA: ${config.port} numaralı port kullanımda. Site zaten başka bir pencerede açık olabilir.`);
      console.error('Diğer pencereyi kapatın ya da .env dosyasına PORT=3001 yazıp tekrar deneyin.\n');
    } else console.error('Sunucu başlatılamadı:', err.message);
    process.exit(1);
  });
}

module.exports = app;
