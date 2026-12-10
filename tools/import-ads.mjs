#!/usr/bin/env node
// Chifche Cars broker import: copies car ads you have agreed to sell into your Chifche account.
// Runs on your own computer (Node 18 or newer, no installs). Full guide: tools/IMPORT.md
//
//   1. Collect:  node tools/import-ads.mjs collect --list "https://site/cars?page={page}" --pages 3 --match "/ad/"
//                node tools/import-ads.mjs collect --urls my-ads.txt
//      → reads each ad and writes imports/ads.json. Open it, fix anything marked in "problems",
//        delete ads you don't have the owner's OK for (or leave them: they won't go live until you approve).
//   2. Upload:   node tools/import-ads.mjs upload
//      → uploads photos and sends each ad to your account. They wait in Admin > Listings > Waiting.
//   3. Check:    node tools/import-ads.mjs check
//      → opens each original ad again and lists the ones that are gone (probably sold).
//
// Settings come from tools/import.env (copy tools/import.env.example) or the command line:
//   SITE=https://chifche-cars.vercel.app   IMPORT_KEY=...   (the same IMPORT_KEY as in Vercel)

import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_MAKES } from '../lib/cars.js';

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const OUT_DIR = path.resolve(process.cwd(), 'imports');
const ADS_FILE = path.join(OUT_DIR, 'ads.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';

// ---------- settings ----------
function loadEnv() {
  const env = { ...process.env };
  for (const f of [path.join(HERE, 'import.env'), path.resolve('import.env')]) {
    if (!fs.existsSync(f)) continue;
    for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m && !line.trim().startsWith('#')) env[m[1]] ??= m[2].replace(/^["']|["']$/g, '');
    }
  }
  return env;
}
function args() {
  const [cmd, ...rest] = process.argv.slice(2);
  const o = { cmd };
  for (let i = 0; i < rest.length; i++) {
    if (rest[i].startsWith('--')) { const k = rest[i].slice(2); o[k] = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true; }
  }
  return o;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- reading pages ----------
async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*' }, redirect: 'follow' });
      return { status: r.status, url: r.url, text: r.ok ? await r.text() : '' };
    } catch (e) {
      if (i >= tries) return { status: 0, url, text: '', error: e.message };
      await sleep(1500 * i);
    }
  }
}
const decode = (s) => String(s || '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const absolute = (href, base) => { try { return new URL(decode(href), base).href.split('#')[0]; } catch { return null; } };
const meta = (html, name) => [...html.matchAll(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, 'gi'))]
  .map((m) => decode((/content=["']([^"']*)["']/i.exec(m[0]) || [])[1])).filter(Boolean);
const visibleText = (html) => decode(html
  .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ')
  .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' '))
  .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

function jsonLd(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (x) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) return x.forEach(walk); out.push(x); if (x['@graph']) walk(x['@graph']); };
      walk(JSON.parse(m[1].trim()));
    } catch { /* broken JSON-LD */ }
  }
  return out;
}

// ---------- understanding an ad ----------
const MAKES = [...DEFAULT_MAKES, 'Lexus', 'Audi', 'Jeep', 'Chevrolet', 'Renault', 'Subaru', 'Daihatsu', 'Opel', 'Changan', 'JAC', 'Great Wall', 'Haval', 'Jetour', 'Tata', 'Foton', 'FAW', 'Sino', 'Kinglong', 'Volvo', 'Porsche', 'Skoda', 'Fiat', 'Mini']
  .sort((a, b) => b.length - a.length);
const ALIAS = { benz: 'Mercedes-Benz', mercedes: 'Mercedes-Benz', vw: 'Volkswagen', landcruiser: 'Toyota', 'land cruiser': 'Toyota', hilux: 'Toyota', vitz: 'Toyota', yaris: 'Toyota', corolla: 'Toyota', dzire: 'Suzuki', 'range rover': 'Land Rover' };
const CATEGORY_BY_WORD = [
  [/\b(pick ?up|hilux|d-?max|navara|ranger|l200|single cab|double cab)\b/i, 'Pickups'],
  [/\b(suv|land ?cruiser|prado|rav ?4|fortuner|rush|tucson|santa fe|sportage|x-?trail|cr-?v|range rover|pajero|vitara|creta|4x4)\b/i, 'SUVs'],
  [/\b(minibus|hiace|van|coaster|bus|h-?1|noah|voxy)\b/i, 'Minibuses & vans'],
  [/\b(truck|isuzu npr|fsr|canter|dump|tipper)\b/i, 'Trucks'],
  [/\b(hatch ?back|vitz|yaris|swift|i10|i20|picanto|fit|march|celerio|alto|wagon ?r|atoz|kona)\b/i, 'Hatchbacks'],
  [/\b(motor ?cycle|motorbike|tvs|yamaha|boxer)\b/i, 'Motorcycles'],
  [/\b(bajaj|three.?wheeler|tuk.?tuk)\b/i, 'Bajaj/three-wheelers'],
  [/\b(sedan|corolla|camry|dzire|elantra|accent|sunny|ciaz|axio|premio|allion|mark ?(ii|x))\b/i, 'Sedans'],
];

function findMake(text) {
  const low = ` ${text.toLowerCase()} `;
  for (const m of MAKES) if (low.includes(` ${m.toLowerCase()} `) || low.includes(` ${m.toLowerCase()},`)) return m;
  for (const [k, v] of Object.entries(ALIAS)) if (low.includes(` ${k} `)) return v;
  return '';
}
function findModel(title, make) {
  if (!make) return '';
  const re = new RegExp(`${make.replace(/[-]/g, '[- ]?')}\\s+([A-Za-z0-9][\\w\\-]*(?:\\s+(?!\\d{4}\\b)[A-Za-z][\\w\\-]*)?)`, 'i');
  const m = re.exec(title);
  if (!m) return '';
  return m[1].replace(/\b(for|sale|automatic|manual|model|year)\b.*$/i, '').trim().slice(0, 40);
}
// "1,850,000 birr", "1.85 million", "ETB 1850000", "2.4M"
function findPrice(text) {
  const t = text.replace(/ /g, ' ');
  const mil = /(\d+(?:[.,]\d+)?)\s*(?:million|mil\b|m\b|ሚሊዮን)/i.exec(t);
  const birr = /(?:etb|birr|br\.?|ብር)\s*([\d][\d,.\s]{4,})|([\d][\d,.]{4,})\s*(?:etb|birr|br\b|ብር)/i.exec(t);
  if (birr) { const v = parseInt((birr[1] || birr[2]).replace(/[^\d]/g, ''), 10); if (v >= 50000 && v < 500_000_000) return v; }
  if (mil) { const v = Math.round(parseFloat(mil[1].replace(',', '.')) * 1e6); if (v >= 100000 && v < 500_000_000) return v; }
  return null;
}
const findYear = (text) => { const now = new Date().getFullYear(); const ys = [...text.matchAll(/\b(19[89]\d|20[0-3]\d)\b/g)].map((m) => +m[1]).filter((y) => y <= now + 1); return ys[0] || null; };
const findKm = (text) => { const m = /([\d][\d,.\s]{0,9})\s*(?:km|kms|kilometers?|ኪ\.?ሜ)\b/i.exec(text); if (!m) return null; const v = parseInt(m[1].replace(/[^\d]/g, ''), 10); return v >= 0 && v < 3_000_000 ? v : null; };
const findGear = (text) => (/\bautomatic|\bauto\b|አውቶማቲክ/i.test(text) ? 'automatic' : /\bmanual\b|ማንዋል/i.test(text) ? 'manual' : null);
const findFuel = (text) => (/\belectric\b|\bev\b|ኤሌክትሪክ/i.test(text) ? 'electric' : /\bhybrid\b/i.test(text) ? 'hybrid' : /\bdiesel\b|ናፍጣ/i.test(text) ? 'diesel' : /\b(petrol|benzine?|gasoline)\b|ቤንዚን/i.test(text) ? 'petrol' : null);
// Owners' phone numbers never go into a broker listing: buyers should call the broker.
const stripPhones = (s) => String(s || '').replace(/(?:\+?251|\b0)[\s-]?[79](?:[\s-]?\d){8}\b/g, '[phone removed]').replace(/@\w{4,}/g, '').trim();

function photosFrom(html, base, ld) {
  const urls = [];
  const add = (u) => { const a = absolute(u, base); if (a && /^https?:/.test(a) && !urls.includes(a)) urls.push(a); };
  for (const x of ld) [].concat(x.image || []).forEach((i) => add(typeof i === 'string' ? i : i?.url || i?.contentUrl));
  meta(html, 'og:image').forEach(add);
  for (const m of html.matchAll(/<img[^>]+>/gi)) {
    const tag = m[0];
    const src = (/(?:data-src|data-lazy-src|data-original|src)=["']([^"']+)["']/i.exec(tag) || [])[1];
    if (src && !/logo|icon|avatar|sprite|placeholder|banner|\.svg|\.gif|data:/i.test(src)) add(src);
  }
  return urls.slice(0, 12);
}

function parseAd(html, url) {
  const ld = jsonLd(html);
  const car = ld.find((x) => /car|vehicle|product|motorizedbicycle/i.test([].concat(x['@type']).join(' '))) || {};
  const offer = [].concat(car.offers || [])[0] || {};
  const title = decode(car.name || meta(html, 'og:title')[0] || (/<title>([^<]*)<\/title>/i.exec(html) || [])[1] || '').replace(/\s*[|–-]\s*[^|–-]*$/, '').trim();
  const text = visibleText(html);
  const descr = decode(car.description || meta(html, 'og:description')[0] || meta(html, 'description')[0] || '');
  const all = `${title}\n${descr}\n${text}`;
  const brand = (typeof car.brand === 'string' ? car.brand : car.brand?.name) || findMake(`${title} ${descr}`) || findMake(text.slice(0, 3000));
  const model = car.model?.name || (typeof car.model === 'string' ? car.model : '') || findModel(title, brand) || findModel(descr, brand);
  const year = parseInt(car.vehicleModelDate || car.modelDate || car.productionDate || '', 10) || findYear(`${title} ${descr}`) || findYear(text.slice(0, 4000));
  const mileage = parseInt(car.mileageFromOdometer?.value ?? car.mileageFromOdometer ?? '', 10);
  const price = parseInt(String(offer.price || '').replace(/[^\d]/g, ''), 10) || findPrice(`${title}\n${descr}`) || findPrice(text.slice(0, 6000));
  const category = (CATEGORY_BY_WORD.find(([re]) => re.test(`${title} ${model} ${car.bodyType || ''} ${descr}`)) || [])[1] || '';
  const ad = {
    source_url: url,
    owner_note: '',
    category,
    brand: brand || '',
    model: model || '',
    year: year || null,
    mileage: Number.isFinite(mileage) ? mileage : findKm(all),
    transmission: /manual/i.test(car.vehicleTransmission || '') ? 'manual' : /auto/i.test(car.vehicleTransmission || '') ? 'automatic' : findGear(all),
    fuel: findFuel(`${car.fuelType || ''} ${title} ${descr}`) || findFuel(text),
    price: price || null,
    negotiable: !/fixed price|not negotiable|ዋጋ ቁርጥ/i.test(all),
    city: /addis|አዲስ/i.test(all) ? 'Addis Ababa' : '',
    descr: stripPhones(descr).slice(0, 1800),
    photo_urls: photosFrom(html, url, ld),
    original_title: title,
  };
  ad.problems = problems(ad);
  return ad;
}

function problems(ad) {
  const p = [];
  if (!ad.brand) p.push('brand: make not found');
  if (!ad.model) p.push('model: model not found');
  if (!ad.year) p.push('year: not found');
  if (ad.mileage === null || ad.mileage === undefined) p.push('mileage: km not found');
  if (!ad.transmission && !/Motorcycles|Bajaj/.test(ad.category)) p.push('transmission: write "automatic" or "manual"');
  if (!ad.fuel) p.push('fuel: write "petrol", "diesel", "hybrid" or "electric"');
  if (!ad.price) p.push('price: not found (birr, numbers only)');
  if (!ad.category) p.push('category: write one of Sedans, SUVs, Pickups, Hatchbacks, Minibuses & vans, Trucks, Motorcycles, Bajaj/three-wheelers, Electric');
  if (!ad.photo_urls.length) p.push('photo_urls: no photos found');
  return p;
}

// ---------- commands ----------
async function collect(o) {
  let urls = [];
  if (o.urls) urls = fs.readFileSync(o.urls, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((s) => /^https?:\/\//.test(s));
  if (o.list) {
    const pages = Math.max(1, parseInt(o.pages || '1', 10));
    const match = o.match ? new RegExp(o.match) : null;
    for (let n = 1; n <= pages; n++) {
      const pageUrl = String(o.list).replace('{page}', n);
      const r = await get(pageUrl);
      if (!r.text) { console.log(`  ! list page ${pageUrl} → ${r.status || r.error}`); continue; }
      const host = new URL(r.url).host;
      const found = [...r.text.matchAll(/<a[^>]+href=["']([^"']+)["']/gi)].map((m) => absolute(m[1], r.url))
        .filter((u) => u && new URL(u).host === host && u !== r.url && (match ? match.test(u) : /\d{3,}/.test(new URL(u).pathname)));
      const fresh = [...new Set(found)].filter((u) => !urls.includes(u));
      console.log(`  list page ${n}: ${fresh.length} ad links`);
      urls.push(...fresh);
      if (!o.list.includes('{page}')) break;
      await sleep(1200);
    }
  }
  if (o.limit) urls = urls.slice(0, parseInt(o.limit, 10));
  if (!urls.length) { console.log('No ad links found. Check --list / --match, or put ad links in a text file and use --urls.'); return; }
  const old = fs.existsSync(ADS_FILE) ? JSON.parse(fs.readFileSync(ADS_FILE, 'utf8')) : [];
  const known = new Set(old.map((a) => a.source_url));
  const ads = [...old];
  let i = 0;
  for (const url of urls) {
    i++;
    if (known.has(url)) { console.log(`  [${i}/${urls.length}] already collected: ${url}`); continue; }
    const r = await get(url);
    if (!r.text) { console.log(`  [${i}/${urls.length}] ✗ ${url} → ${r.status || r.error}`); continue; }
    const ad = parseAd(r.text, r.url || url);
    ads.push(ad); known.add(url);
    console.log(`  [${i}/${urls.length}] ${ad.problems.length ? '⚠' : '✓'} ${[ad.year, ad.brand, ad.model].filter(Boolean).join(' ') || ad.original_title || url}${ad.price ? ` · ${ad.price.toLocaleString('en-US')} birr` : ''} · ${ad.photo_urls.length} photos${ad.problems.length ? ` · fix: ${ad.problems.map((p) => p.split(':')[0]).join(', ')}` : ''}`);
    await sleep(1000 + Math.random() * 1000); // be gentle with the site
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(ADS_FILE, JSON.stringify(ads, null, 2));
  const bad = ads.filter((a) => a.problems.length).length;
  console.log(`\nSaved ${ads.length} ads to ${ADS_FILE}. ${bad ? `${bad} need fixing: open the file, fill in the fields listed under "problems", then empty that list.` : 'All look complete.'}`);
  console.log('Remove any car whose owner hasn’t agreed, then run: node tools/import-ads.mjs upload');
}

async function api(env, p, body) {
  const r = await fetch(`${env.SITE.replace(/\/$/, '')}/api/${p}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', 'x-import-key': env.IMPORT_KEY },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { code: j.error });
  return j;
}

async function upload(o, env) {
  const who = await api(env, 'import/whoami');
  console.log(`Uploading to ${who.owner.name} (@${who.owner.username})${who.owner.has_phone ? '' : ' — note: this account has no phone number yet; share it with the bot first'}`);
  const ads = JSON.parse(fs.readFileSync(o.file || ADS_FILE, 'utf8'));
  let done = 0;
  for (const ad of ads) {
    const label = [ad.year, ad.brand, ad.model].filter(Boolean).join(' ') || ad.source_url;
    if (ad.uploaded_id) { console.log(`  = ${label}: already uploaded (#${ad.uploaded_id})`); continue; }
    if (ad.skip) { console.log(`  - ${label}: skipped`); continue; }
    const left = problems(ad);
    if (left.length && !o.force) { console.log(`  ⚠ ${label}: not uploaded, still missing ${left.map((p) => p.split(':')[0]).join(', ')}`); continue; }
    const photos = [];
    for (const u of ad.photo_urls.slice(0, 10)) {
      try {
        const r = await fetch(u, { headers: { 'user-agent': UA, referer: ad.source_url } });
        const type = (r.headers.get('content-type') || '').split(';')[0];
        if (!r.ok || !/image\/(jpeg|png|webp)/.test(type)) continue;
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length < 8000 || buf.length > 2_900_000) continue; // skip thumbnails and huge files
        photos.push((await api(env, 'import/photo', { data: `data:${type};base64,${buf.toString('base64')}` })).url);
      } catch (e) { /* skip this photo */ }
    }
    if (!photos.length) { console.log(`  ✗ ${label}: no photo could be downloaded`); continue; }
    try {
      const { photo_urls, problems: _p, original_title, uploaded_id, skip, ...fields } = ad;
      const r = await api(env, 'import/listing', { ...fields, photos });
      ad.uploaded_id = r.id;
      done++;
      console.log(`  ✓ ${label}: #${r.id}${r.duplicate ? ' (was already imported)' : ' waiting for your approval'} · ${photos.length} photos`);
    } catch (e) { console.log(`  ✗ ${label}: ${e.code || e.message}`); }
    fs.writeFileSync(o.file || ADS_FILE, JSON.stringify(ads, null, 2));
  }
  console.log(`\n${done} uploaded. Open Chifche Cars > Admin > Listings > Waiting, turn on “Only broker listings”, check each car and approve the ones whose owners agreed.`);
}

async function check(o, env) {
  const rows = await api(env, 'import/sources');
  console.log(`Checking ${rows.length} original ads…`);
  const gone = [];
  for (const r of rows) {
    const res = await get(r.url, 2);
    const soldWords = /\b(sold|no longer available|ad (has been )?removed|expired)\b|ተሽጧል/i.test(res.text.slice(0, 200000));
    if (res.status === 404 || res.status === 410 || (res.status >= 200 && res.status < 300 && soldWords)) gone.push(r);
    await sleep(800);
  }
  if (!gone.length) { console.log('All original ads are still up.'); return; }
  console.log(`\n${gone.length} may be sold or removed. Call the owners, then mark them sold or remove them in the app:`);
  for (const r of gone) console.log(`  #${r.listing.id} ${r.listing.title} (${r.listing.status}) · ${r.url}`);
}

const direct = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(HERE, 'import-ads.mjs');
const o = direct ? args() : { cmd: null };
const env = { ...loadEnv(), ...(o.site && { SITE: o.site }), ...(o.key && { IMPORT_KEY: o.key }) };
env.SITE ||= 'https://chifche-cars.vercel.app';
if (direct) try {
  if (o.cmd === 'collect') await collect(o);
  else if (o.cmd === 'upload' || o.cmd === 'check') {
    if (!env.IMPORT_KEY) throw new Error('Set IMPORT_KEY in tools/import.env (the same value as in Vercel).');
    await (o.cmd === 'upload' ? upload(o, env) : check(o, env));
  } else {
    console.log('Usage:\n  node tools/import-ads.mjs collect --list "https://site/cars?page={page}" --pages 3 [--match "/ad/"] [--limit 20]\n  node tools/import-ads.mjs collect --urls my-ads.txt\n  node tools/import-ads.mjs upload [--force]\n  node tools/import-ads.mjs check\nSee tools/IMPORT.md');
  }
} catch (e) { console.error(`Error: ${e.code || e.message}`); process.exitCode = 1; }

export { parseAd, stripPhones, findPrice }; // for tests
