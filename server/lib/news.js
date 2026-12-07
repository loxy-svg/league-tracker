// ------------------------------------------------------------
// news.js — Haberler. API-Football haber VERMEZ, bu yüzden haberleri
// gerçek haber sitelerinin RSS akışlarından alıyoruz (config.newsFeeds).
// Her haber, orijinal kaynağına bağlantı verir.
// ------------------------------------------------------------
const config = require('../config');
const db = require('./db');
const time = require('./time');

function decode(s = '') {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();
}

function tag(xml, name) {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]) : '';
}

function parseRss(xml, source) {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  return items.map(it => {
    const img = (it.match(/<(?:media:content|media:thumbnail|enclosure)[^>]+url="([^"]+)"/i) || [])[1] || null;
    return {
      title: tag(it, 'title'),
      link: tag(it, 'link'),
      summary: tag(it, 'description').slice(0, 220),
      date: tag(it, 'pubDate') ? new Date(tag(it, 'pubDate')).toISOString() : null,
      image: img,
      source,
    };
  }).filter(n => n.title && n.link);
}

async function fetchFeed(url) {
  const key = 'rss:' + url;
  const hit = db.cacheGet(key);
  const nowMs = time.now().getTime();
  if (hit && nowMs - hit.fetchedAt < config.ttl.news * 1000) return hit.data;
  try {
    const res = await fetch(url, { headers: { 'user-agent': 'LeagueTracker/1.0 (student project)' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const xml = await res.text();
    const source = new URL(url).hostname.replace(/^www\.|^feeds\./, '');
    const items = parseRss(xml, source);
    db.cachePut(key, items, nowMs);
    return items;
  } catch (e) {
    if (hit) return hit.data;
    return [];
  }
}

async function getNews({ q, limit = 30 } = {}) {
  const lists = await Promise.all(config.newsFeeds.map(fetchFeed));
  let all = lists.flat();
  if (q) {
    const needle = q.toLocaleLowerCase('tr');
    all = all.filter(n => (n.title + ' ' + n.summary).toLocaleLowerCase('tr').includes(needle));
  }
  all.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return all.slice(0, limit);
}

module.exports = { getNews, parseRss };
