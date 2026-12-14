// Market prices: robots.txt, Telegram and website readers, the weekly job and the numbers.
import { db, call } from '../../scripts/fakedb.mjs';
import { robotsAllows, readTelegram, readCards, toPoint } from '../lib/marketPrices.js';
import { DEFAULT_MAKES } from '../lib/cars.js';
let fails = 0;
const ok = (c, l) => { if (!c) fails++; console.log(c ? '  ✓' : '  ✗ FAIL', l); };
const s = { makes: DEFAULT_MAKES };

console.log('robots.txt');
const R = 'User-agent: *\nDisallow: /search\nDisallow: /cars/\nAllow: /cars/list\n\nUser-agent: Googlebot\nDisallow:';
ok(robotsAllows(R, '/electric-cars') === true, 'allowed page');
ok(robotsAllows(R, '/cars/123') === false, 'disallowed page');
ok(robotsAllows(R, '/cars/list?page=2') === true, 'longer Allow wins');
ok(robotsAllows('User-agent: *\nDisallow: /', '/s/x') === false, 'whole site blocked');
ok(robotsAllows('User-agent: mekina360pricebot\nDisallow: /\nUser-agent: *\nAllow: /', '/x') === false, 'rules for our bot by name');
ok(robotsAllows('', '/x') === true, 'no robots.txt');

console.log('Readers');
const tgHtml = (posts) => posts.map(([id, text]) => `<div class="tgme_widget_message_wrap"><div class="tgme_widget_message" data-post="testcars/${id}"><div class="tgme_widget_message_text js-message_text" dir="auto">${text}</div><time datetime="2026-12-10T10:00:00+00:00"></time></div></div>`).join('');
const html = tgHtml([[101, 'Make:BYD<br/>Model:Yuan Up<br/>Year:2025<br/>Mileage:11,000 Kms<br/>Price: 4.9M'], [102, 'Toyota Vitz 2014 98,000 km 1.45 ሚሊዮን'], [103, 'Land Cruiser V8 for rent per day 15,000 birr'], [104, 'Join our channel!']]);
const t = readTelegram(html);
ok(t.items.length === 4 && t.oldest === 101, `telegram posts read (${t.items.length}, oldest ${t.oldest})`);
const pts = t.items.map((i) => toPoint(i.text, s)).filter(Boolean);
ok(pts.length === 2 && pts[0].model === 'Yuan Up' && pts[0].price === 4900000 && pts[1].price === 1450000, `prices from posts, rentals skipped (${pts.map((p) => `${p.model} ${p.price}`).join(', ')})`);
const web = `<html><body><div class="card"><a href="/cars/byd-seagull-2025-1.html"><img></a><a href="/cars/byd-seagull-2025-1.html">BYD Seagull 2025</a><div>ETB 3,600,000</div><span>Brand New · Automatic</span></div>
<div class="card"><a href="/cars/vw-id6-2022-2.html">Volkswagen ID.6 Crozz 2022</a><div>ETB 6,500,000</div><span>20000 km</span></div><a href="/about">About</a></body></html>`;
const cards = readCards(web, 'https://example.et/electric', '/cars/[^"]+\\.html');
const wp = cards.map((c) => toPoint(c.text, s)).filter(Boolean);
ok(cards.length === 2 && wp.length === 2 && wp[0].model === 'Seagull' && wp[0].price === 3600000 && wp[0].condition === 'new' && wp[1].model === 'ID.6' && wp[1].mileage === 20000, `website cards (${wp.map((p) => `${p.model} ${p.price} ${p.condition}`).join(', ')})`);
const ld = `<script type="application/ld+json">{"@type":"ItemList","itemListElement":[${[1, 2, 3].map((i) => `{"@type":"Car","name":"BYD Dolphin 202${i}","url":"/c/${i}","offers":{"price":"${4000000 + i}"}}`).join(',')}]}</script>`;
const lp = readCards(ld, 'https://x.et/', 'zzz').map((c) => toPoint(c.text, s)).filter(Boolean);
ok(lp.length === 3 && lp[0].model === 'Dolphin' && lp[0].year === 2021, 'schema.org data read');

console.log('Weekly job');
db.settings.push({ key: 'require_channel', value: false });
db.market_sources = [
  { id: 1, kind: 'telegram', name: 'Test cars', url: '@testcars', active: true },
  { id: 2, kind: 'web', name: 'Blocked site', url: 'https://blocked.et/cars', link_re: '/cars/', active: true },
  { id: 3, kind: 'web', name: 'Off site', url: 'https://off.et/cars', active: false },
];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url));
  if (u.hostname === 't.me' && u.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /a/', { status: 200 });
  if (u.hostname === 't.me') return new Response(u.search ? '' : html + tgHtml([[105, 'BYD Yuan Up 2025, 4.7M'], [106, 'Yuan Up 2024 4,800,000 birr'], [107, 'Seagull 2025 3.5 ሚሊዮን']]), { status: 200 });
  if (u.hostname === 'blocked.et' && u.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /cars', { status: 200 });
  if (u.hostname === 'blocked.et') throw new Error('should not fetch blocked page');
  return realFetch(url, init);
};
let r = await call('POST', 'admin/market/run', { headers: { authorization: 'Bearer x' } });
ok(r.status === 401 || r.status === 403, 'admins only');
const crypto = await import('node:crypto');
const key = crypto.createHash('sha256').update('mekina360-session:1:a').digest();
const sess = (uid) => { const b = `${uid}.${Math.floor(Date.now() / 1000) + 3600}`; return `${b}.${crypto.createHmac('sha256', key).update(b).digest('base64url')}`; };
const A = { authorization: `Bearer ${sess(99)}` };
r = await call('POST', 'admin/market/run', { headers: A });
const rep = r.out.report || [];
ok(rep.find((x) => x.id === 1)?.found === 5, `Telegram source read: ${JSON.stringify(rep.find((x) => x.id === 1))}`);
ok(/robots/.test(rep.find((x) => x.id === 2)?.error || ''), 'blocked site skipped because of robots.txt');
ok(!rep.find((x) => x.id === 3), 'switched-off source not read');
ok(db.market_prices.length === 5 && db.market_prices.every((p) => !p.text && p.brand && p.price), 'only numbers stored');
await call('POST', 'admin/market/run', { headers: A });
ok(db.market_prices.length === 5, 'same posts are not counted twice');
r = await call('POST', 'admin/market/dealer', { headers: A, body: { dealer: 'MOENCO', make: 'BYD', model: 'Yuan Up', year: 2026, price: 5200000 } });
ok(r.status === 200, 'dealer price added');
r = await call('GET', 'value', { headers: A, query: { brand: 'BYD', model: 'Yuan Up', year: '2025' } });
ok(r.out.market?.asking?.count === 3 && r.out.market?.new_price?.price === 5200000 && r.out.estimate?.basis === 'asking_web', `valuation uses web prices: ${JSON.stringify(r.out.market)} ${r.out.estimate?.basis}`);
r = await call('GET', 'price-guide', { headers: A, query: {} });
ok(r.out.market?.some((g) => g.model === 'Yuan Up' && !g.dealer && g.count === 3) && r.out.market?.some((g) => g.dealer), 'price guide shows web and dealer prices');
db.market_sources[0].last_run = new Date().toISOString();
r = await call('GET', 'cron');
ok(!r.out.market?.some?.((x) => x.id === 1), 'nightly job skips sources read this week');
console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
