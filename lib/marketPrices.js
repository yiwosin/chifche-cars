// Market prices from the web, refreshed automatically every week (Admin → Features → Market prices).
// Sources:
//  • telegram: a public Telegram channel's web preview (t.me/s/<channel>) — posts are read with lib/postParser.js
//  • web:      a listing page on a website (e.g. Jiji, mekina.net) — cards next to listing links, or schema.org data
//  • dealer:   new-car prices typed in by an admin (dealer price lists)
// Only the numbers are kept (make, model, year, price, mileage); never the text, photos or contacts.
// Before reading any page the job checks that site's robots.txt and skips pages the site asks bots not to read.
// Each night the daily cron refreshes the sources that are due (not read for 7 days), within a time budget.
import crypto from 'node:crypto';
import { parsePost } from './postParser.js';

export const UA = 'Mekina360PriceBot/1.0 (+https://mekina360 price guide; weekly, low volume)';
const WEEK = 7 * 864e5;
const RENT_RE = /for\s?rent|rental|per\s?day|\/day|daily\s?rate|ኪራይ|ይከራያል|በቀን|ለኪራይ/i;
const WANTED_RE = /\bwanted\b|looking\s?for|እንፈልጋለን|እፈልጋለሁ|የሚፈልግ/i;
const median = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : Math.round((s[n / 2 - 1] + s[n / 2]) / 2)) : null; };
const quant = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))] : null; };

// ---------- robots.txt ----------
export function robotsAllows(txt, path, agent = 'mekina360pricebot') {
  const groups = [];
  let cur = null, lastWasAgent = false;
  for (const raw of String(txt || '').split('\n')) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); lastWasAgent = true; continue; }
    lastWasAgent = false;
    if (cur && (k === 'allow' || k === 'disallow')) cur.rules.push([k === 'allow', v]);
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && agent.includes(a)));
  const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  let best = null;
  for (const [allow, pat] of rules) {
    if (!pat) { if (!allow) continue; }
    const re = new RegExp(`^${pat.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')}`);
    if (re.test(path) && (!best || pat.length > best[1].length || (pat.length === best[1].length && allow))) best = [allow, pat];
  }
  return best ? best[0] : true;
}
async function robotsFor(origin, cache) {
  if (cache.has(origin)) return cache.get(origin);
  let txt = '';
  try {
    const r = await fetch(`${origin}/robots.txt`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(6000) });
    if (r.status >= 500) txt = 'User-agent: *\nDisallow: /';   // site error: don't read it this time
    else if (r.ok) txt = await r.text();
  } catch { txt = 'User-agent: *\nDisallow: /'; }
  cache.set(origin, txt);
  return txt;
}
async function politeGet(url, cache) {
  const u = new URL(url);
  if (!robotsAllows(await robotsFor(u.origin, cache), u.pathname + u.search)) { const e = new Error('blocked_by_robots_txt'); e.robots = true; throw e; }
  const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'en' }, signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error(`http_${r.status}`);
  return r.text();
}

// ---------- reading pages ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };
export const htmlText = (h) => String(h || '')
  .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m))
  .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

// Telegram channel web preview: one item per post. Returns { items, oldest }.
export function readTelegram(html) {
  const items = [];
  let oldest = null;
  const parts = String(html).split('data-post="').slice(1);
  for (const p of parts) {
    const id = p.slice(0, p.indexOf('"'));
    const n = +id.split('/').pop();
    if (n && (!oldest || n < oldest)) oldest = n;
    const t = /<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(p);
    if (!t) continue;
    const when = /<time[^>]*datetime="([^"]+)"/.exec(p)?.[1] || null;
    items.push({ ext: id, text: htmlText(t[1]), when });
  }
  return { items, oldest };
}
// schema.org data (Car / Product / Offer / ItemList) if the page has it.
function readJsonLd(html, base) {
  const out = [];
  for (const m of String(html).matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const walk = (x) => {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) return x.forEach(walk);
      if (x['@graph']) walk(x['@graph']);
      if (x.itemListElement) walk(x.itemListElement.map((e) => e.item || e));
      const type = [].concat(x['@type'] || []).join(' ');
      const offer = [].concat(x.offers || [])[0];
      const price = Number(offer?.price || offer?.lowPrice || x.price);
      if (/car|vehicle|product|offer/i.test(type) && x.name && price) {
        const bits = [x.name, x.brand?.name || x.brand, x.model, x.vehicleModelDate || x.productionDate, x.mileageFromOdometer?.value && `${x.mileageFromOdometer.value} km`, x.fuelType, `${price} birr`];
        out.push({ ext: new URL(x.url || offer?.url || `#${x.name}-${price}`, base).href, text: bits.filter(Boolean).join('\n') });
      }
    };
    walk(data);
  }
  return out;
}
// Listing cards: the text from each link to a listing up to the next one.
export function readCards(html, base, linkRe) {
  const ld = readJsonLd(html, base);
  if (ld.length >= 3) return ld;
  const body = String(html).replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ');
  const re = new RegExp(`<a\\b[^>]*href="([^"]*(?:${linkRe}))"`, 'gi');
  const hits = [...body.matchAll(re)];
  const seen = new Map();
  hits.forEach((h, i) => {
    const href = new URL(h[1].replace(/&amp;/g, '&'), base).href;
    if (seen.has(href)) return;   // the same ad linked twice (photo and title)
    const end = hits.slice(i + 1).find((x) => new URL(x[1].replace(/&amp;/g, '&'), base).href !== href)?.index ?? h.index + 4000;
    const chunk = htmlText(body.slice(h.index, Math.min(end, h.index + 4000)));
    seen.set(href, chunk);
  });
  return [...seen.entries()].map(([ext, text]) => ({ ext, text: text.trim() })).filter((x) => x.text.length > 10);
}

// Turns an item's text into a price point, or null.
export function toPoint(text, s) {
  if (!text || RENT_RE.test(text) || WANTED_RE.test(text)) return null;
  const f = parsePost(text, s);
  if (!f.brand || !f.model || !f.year || !f.price) return null;
  if (f.price < 100_000 || f.price > 300_000_000) return null;
  const isNew = f.mileage === 0 || /brand\s?new|\bnew\b|አዲስ|ዜሮ\s?ኪ/i.test(text);
  return { brand: f.brand, model: f.model, year: f.year, price: f.price, mileage: f.mileage ?? null, fuel: f.fuel || null, condition: isNew ? 'new' : 'used' };
}

// ---------- the weekly job ----------
async function readSource(src, s, cache) {
  const points = [];
  if (src.kind === 'telegram') {
    const ch = String(src.url).replace(/^https?:\/\/t\.me\/(s\/)?/, '').replace(/^@/, '').split(/[/?]/)[0];
    let before = null;
    for (let page = 0; page < 3; page++) {
      const html = await politeGet(`https://t.me/s/${ch}${before ? `?before=${before}` : ''}`, cache);
      const { items, oldest } = readTelegram(html);
      for (const it of items) { const p = toPoint(it.text, s); if (p) points.push({ ...p, ext: it.ext, posted_at: it.when }); }
      if (!oldest || oldest === before || items.length < 5) break;
      before = oldest;
      await new Promise((r) => setTimeout(r, 800));
    }
  } else if (src.kind === 'web') {
    const urls = String(src.url).split(/\s+/).filter((u) => /^https?:\/\//.test(u)).slice(0, 4);
    for (const url of urls) {
      const html = await politeGet(url, cache);
      for (const it of readCards(html, url, src.link_re || '/[a-z0-9-]*\\d[a-z0-9-]*(?:\\.html)?')) {
        const p = toPoint(it.text, s);
        if (p) points.push({ ...p, ext: it.ext, posted_at: null });
      }
      await new Promise((r) => setTimeout(r, 800));
    }
  }
  return points;
}

export async function runMarket(C, { force = false, sourceId = null, budgetMs = 40000 } = {}) {
  const { sb, run } = C;
  const s = await C.settings();
  const started = Date.now();
  let q = sb.from('market_sources').select('*').eq('active', true).neq('kind', 'dealer');
  if (sourceId) q = sb.from('market_sources').select('*').eq('id', sourceId);
  const sources = (await run(q)).filter((x) => force || sourceId || !x.last_run || Date.now() - new Date(x.last_run) > WEEK - 36e5)
    .sort((a, b) => String(a.last_run || '').localeCompare(String(b.last_run || '')));
  const cache = new Map();
  const report = [];
  for (const src of sources) {
    if (Date.now() - started > budgetMs) { report.push({ id: src.id, name: src.name, skipped: 'time' }); continue; }
    try {
      const points = await readSource(src, s, cache);
      for (const p of points) {
        const ext = crypto.createHash('sha1').update(`${src.id}|${p.ext}`).digest('hex').slice(0, 24);
        const { ext: _drop, ...row } = p;
        await run(sb.from('market_prices').upsert({ ...row, source_id: src.id, ext_id: ext, seen_at: C.now() }, { onConflict: 'ext_id' }));
      }
      await run(sb.from('market_sources').update({ last_run: C.now(), last_found: points.length, last_error: null }).eq('id', src.id));
      report.push({ id: src.id, name: src.name, found: points.length });
    } catch (e) {
      const msg = e.robots ? 'Skipped: the site’s robots.txt asks bots not to read this page.' : String(e.message || e).slice(0, 200);
      await run(sb.from('market_sources').update({ last_run: C.now(), last_found: 0, last_error: msg }).eq('id', src.id));
      report.push({ id: src.id, name: src.name, error: msg });
    }
  }
  await run(sb.from('market_prices').delete().lt('seen_at', C.ago(180)).neq('condition', 'dealer'));
  return report;
}

// ---------- using the numbers ----------
// Asking prices seen in the last 60 days for a model and years around it, with outliers trimmed.
export async function marketFor(C, { brand, model, year, span = 1 }) {
  const { sb, run } = C;
  if (!brand || !model) return null;
  let q = sb.from('market_prices').select('price,mileage,year,condition,source_id,seen_at').ilike('brand', brand).ilike('model', `%${model}%`).gte('seen_at', C.ago(60)).limit(1000);
  if (year) q = q.gte('year', year - span).lte('year', year + span);
  let dq = sb.from('market_prices').select('price,year').eq('condition', 'dealer').ilike('brand', brand).ilike('model', `%${model}%`).limit(50);
  if (year) dq = dq.gte('year', year - span).lte('year', year + span);
  const [rows, dealer] = await Promise.all([run(q), run(dq)]);
  const used = rows.filter((r) => r.condition !== 'dealer');
  const out = {};
  if (used.length >= 3) {
    const m = median(used.map((r) => r.price));
    const kept = used.filter((r) => r.price > m / 2.5 && r.price < m * 2.5);
    const prices = kept.map((r) => r.price);
    out.asking = { prices, count: kept.length, sources: new Set(kept.map((r) => r.source_id)).size, low: quant(prices, 0.2), median: median(prices), high: quant(prices, 0.8), mileages: kept.map((r) => r.mileage).filter((x) => x != null) };
  }
  if (dealer.length) out.new_price = { price: median(dealer.map((r) => r.price)), count: dealer.length };
  return Object.keys(out).length ? out : null;
}

// Model groups for the price guide and the weekly index.
export async function marketGroups(C, { q = '', days = 60, min = 3 } = {}) {
  const { sb, run } = C;
  let qq = sb.from('market_prices').select('brand,model,year,price,condition,seen_at').gte('seen_at', C.ago(days)).limit(20000);
  if (q) qq = qq.or(`brand.ilike.%${q}%,model.ilike.%${q}%`);
  let dq = sb.from('market_prices').select('brand,model,year,price,condition,seen_at').eq('condition', 'dealer').limit(2000);
  if (q) dq = dq.or(`brand.ilike.%${q}%,model.ilike.%${q}%`);
  const [web, dealer] = await Promise.all([run(qq), run(dq)]);
  const rows = [...web.filter((r) => r.condition !== 'dealer'), ...dealer];
  const g = new Map();
  for (const r of rows) {
    const band = r.year >= 2023 ? '2023+' : r.year >= 2019 ? '2019–2022' : r.year >= 2015 ? '2015–2018' : r.year >= 2010 ? '2010–2014' : 'Before 2010';
    const k = `${r.brand}|${r.model}|${r.condition === 'dealer' ? 'dealer' : band}`;
    if (!g.has(k)) g.set(k, { brand: r.brand, model: r.model, years: r.condition === 'dealer' ? 'New, dealer price' : band, dealer: r.condition === 'dealer', prices: [], recent: [], older: [] });
    const x = g.get(k);
    x.prices.push(r.price);
    (new Date(r.seen_at) > Date.now() - 30 * 864e5 ? x.recent : x.older).push(r.price);
  }
  return [...g.values()].filter((x) => x.dealer || x.prices.length >= min).map((x) => {
    const m = median(x.prices);
    const kept = x.prices.filter((p) => p > m / 2.5 && p < m * 2.5);
    return { brand: x.brand, model: x.model, years: x.years, dealer: x.dealer, count: kept.length, low: quant(kept, 0.2), median: median(kept), high: quant(kept, 0.8),
      change: x.recent.length >= 3 && x.older.length >= 3 ? Math.round(((median(x.recent) - median(x.older)) / median(x.older)) * 100) : null };
  }).sort((a, b) => b.count - a.count);
}
