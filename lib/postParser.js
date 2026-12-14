// Reads a car-for-sale post (English, Amharic or mixed, as written on Ethiopian Telegram channels) into listing fields.
// How it works:
//  1. Clean the text: fancy Unicode letters → plain (𝗕𝗬𝗗 → BYD), phone numbers out, one line per fact.
//  2. Read “Label: value” lines first (Make:, Model:, Mileage:, Range:, Cash:, Bank:, ዋጋ:, ሞዴል: …) — the most reliable source.
//  3. Find the model anywhere with a dictionary of ~300 models and their spellings (lib/carModels.js), trying
//     4-word down to 1-word phrases, then near-misses (“Yunap” → Yuan Up). Short or common names (E2, Seal, 007)
//     only count when the make is also in the post. The model gives the make, body type and fuel when they are missing.
//  4. Sort every number by its unit and the words around it: mileage vs EV range vs top speed, battery kWh,
//     year vs Ethiopian-calendar year, price in birr / millions / thousands, and Cash + Bank splits.
import { MODEL_ROWS, MAKE_ALIASES, TRIM_WORDS, BODY, parseExtraModels } from './carModels.js';

const PHONE_RE = /(?:\+?251[\s-]?|\b0)[79](?:[\s-]?\d){8}\b/g;
const THIS_YEAR = new Date().getFullYear();

export const norm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[’'`]/g, '').replace(/[–—]/g, '-');
export const keyOf = (s) => norm(s).replace(/\+/g, 'plus').replace(/[\s.\-_/]+/g, '');
const COMMON = new Set(['box', 'ant', 'unit', 'rich', 'rush', 'fit', 'panda', 'revo', 'morning', 'desire', 'cross', 'seal', 'tang', 'han', 'qin', 'rio', 'polo', 'golf', 'ranger', 'crown', 'leaf', 'mona', 'aya', 'kona', 'star', 'bingo', 'ora', 'tank', 'smart', 'jazz', 'vigo', 'icecream', 'air', 'yep', 'ex2', 'eq5', 'starex', 'rapid', 'dreamer', 'cannon', 'everest', 'defender', 'patrol', 'mini', 'miniev', 'lumin', 'ens1', 'enp1']);
const isWeak = (k) => k.length <= 3 || /^\d+$/.test(k) || COMMON.has(k);

// ---------- model index (cached; rebuilt when the admin's extra list changes) ----------
let cache = { extra: null, index: null, keys: null };
function modelIndex(extraText = '') {
  if (cache.index && cache.extra === extraText) return cache;
  const index = new Map();
  const add = (k, row) => { if (!k) return; const list = index.get(k) || []; if (!list.includes(row)) list.push(row); index.set(k, list); };
  for (const row of [...parseExtraModels(extraText), ...MODEL_ROWS]) {
    const [, model, , , aliases] = row;
    add(keyOf(model), row);
    for (const a of aliases) add(keyOf(a), row);
  }
  cache = { extra: extraText, index, keys: [...index.keys()] };
  return cache;
}
// Edit distance with neighbour swaps (Damerau), stopping early past the limit.
function dist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let best = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      best = Math.min(best, d[i][j]);
    }
    if (best > max) return max + 1;
  }
  return d[a.length][b.length];
}
const TOKEN_RE = /[\p{L}\p{N}π#&+]+(?:[.\-][\p{L}\p{N}]+)*/gu;
const tokens = (s) => [...norm(s).matchAll(TOKEN_RE)].map((m) => ({ t: m[0], i: m.index, end: m.index + m[0].length }));

// Makes mentioned in the text (aliases include Amharic and sub-brands).
function findMakes(text, makes = []) {
  const t = norm(text);
  const found = new Map();
  const all = { ...Object.fromEntries(makes.map((m) => [m.toLowerCase(), m])), ...MAKE_ALIASES };
  for (const [alias, make] of Object.entries(all)) {
    const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u');
    const m = re.exec(t);
    if (m && (!found.has(make) || m.index < found.get(make))) found.set(make, m.index);
  }
  return [...found.entries()].sort((a, b) => a[1] - b[1]).map(([m]) => m);
}

// Best model match in a piece of text. Returns { row, trim, score } or null.
export function findModel(text, { makes = [], hint = [], extra = '', fuzzy = true } = {}) {
  const { index, keys } = modelIndex(extra);
  const tk = tokens(text);
  const mentioned = new Set([...findMakes(text, makes), ...hint]);
  let best = null;
  const consider = (row, n, k, exact, endTok) => {
    const makeHit = mentioned.has(row[0]);
    if (isWeak(k) && !makeHit) return;
    if (!exact && !makeHit && k.length < 6) return;
    const score = k.length * 10 + n * 5 + (exact ? 60 : 0) + (makeHit ? 120 : 0) + (row[3] ? 3 : 0);
    if (!best || score > best.score) best = { row, score, endTok, exact };
  };
  for (let i = 0; i < tk.length; i++) {
    for (let n = Math.min(4, tk.length - i); n >= 1; n--) {
      const k = keyOf(tk.slice(i, i + n).map((x) => x.t).join(''));
      if (k.length < 2) continue;
      const rows = index.get(k);
      if (rows) for (const row of rows) consider(row, n, k, true, i + n);
      else if (fuzzy && n <= 2 && k.length >= 5 && /[a-z]/.test(k)) {
        const max = k.length >= 9 ? 2 : 1;
        for (const cand of keys) if (cand.length >= 5 && Math.abs(cand.length - k.length) <= max && dist(k, cand, max) <= max) for (const row of index.get(cand)) consider(row, n, cand, false, i + n);
      }
    }
  }
  if (!best) return null;
  // Trim words right after the model: “Yuan Up Smart”, “ID.6 Crozz Pro”, “Leopard 3 Ultra Max”.
  const trim = [];
  for (let j = best.endTok; j < tk.length && trim.length < 3; j++) {
    const two = j + 1 < tk.length ? `${tk[j].t} ${tk[j + 1].t}` : '';
    if (TRIM_WORDS.includes(two)) { trim.push(two); j++; } else if (TRIM_WORDS.includes(tk[j].t)) trim.push(tk[j].t); else break;
  }
  const modelWords = new Set(norm(best.row[1]).split(/\s+/));
  best.trim = trim.filter((w) => !modelWords.has(w)).map((w) => (/^(awd|4wd|rwd|fwd|ev|gl|gls|xle|vx|gx|zx|dmi|dm-i|dm-p)$/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ');
  return best;
}

// ---------- labelled lines ----------
const LABELS = [
  ['make', /^(make|brand|manufacturer|ብራንድ|አምራች|ስሪት|የመኪናው\s?አይነት|የመኪና\s?አይነት|ዓይነት|አይነት)$/],
  ['model', /^(model|car\s?model|መኪና|ስም)$/],
  ['year', /^(year|model\s?year|year\s?made|year\s?of\s?(make|manufacture)|made|ሞዴል|ዓመት|አመት|የተሰራበት\s?ዓመት|የተመረተበት)$/],
  ['mileage', /^(mileage|milage|odometer|km|kms|kilometers?|driven|ኪ\.?ሜ|ኪሎ\s?ሜትር|የተጓዘው|የሄደው|ርቀት)$/],
  ['range', /^(range|driving\s?range|full\s?charge|cltc|nedc|wltp|የሚሄደው|ሙሉ\s?ቻርጅ)$/],
  ['battery', /^(battery|battery\s?capacity|battery\s?size|kwh|ባትሪ|የባትሪ\s?አቅም)$/],
  ['soh', /^(battery\s?health|soh|battery\s?soh|የባትሪ\s?ጤና)$/],
  ['price', /^(price|asking\s?price|selling\s?price|ዋጋ|ዋጋው|የመሸጫ\s?ዋጋ)$/],
  ['total', /^(total|totally|total\s?price|ጠቅላላ|ጠቅላላ\s?ዋጋ|በጠቅላላ)$/],
  ['cash', /^(cash|cash\s?price|kashe|kash|ካሽ|ጥሬ|ጥሬ\s?ገንዘብ|በካሽ)$/],
  ['bank', /^(bank|bank\s?price|bank\s?loan|loan|ባንክ|ብድር|የባንክ)$/],
  ['fuel', /^(fuel|fuel\s?type|engine\s?type|powertrain|energy|ነዳጅ|የነዳጅ\s?አይነት)$/],
  ['gear', /^(transmission|gear|gearbox|ማርሽ|ጊር)$/],
  ['drive', /^(drive|drive\s?type|drivetrain|traction)$/],
  ['color', /^(colou?r|ቀለም)$/],
  ['engine', /^(engine|engine\s?size|cc|ሞተር)$/],
  ['plate', /^(plate|plate\s?no|plate\s?number|ሰሌዳ|ታርጋ)$/],
  ['location', /^(location|address|area|city|ቦታ|አድራሻ|ሰፈር)$/],
  ['body', /^(body|body\s?type|type)$/],
  ['commission', /^(commission|ኮሚሽን|ኮሚሽኑ)$/],
];
function labelled(text) {
  const out = {};
  for (const raw of String(text).split(/\n|\s\|\s/)) {
    const line = raw.replace(/^[\s•*\-–>✅☑️✔️🔹🔸▪️➡️👉📌🚗🚙⚡️🔋💰💵🏷️📍🎨⛽️🛣️📆📅]+/u, '').trim();
    const m = /^([\p{L}][\p{L}\s?]{0,24}?)\s*(?:[:：=]+|\.{2,})\s*-?\s*(.+)$/u.exec(line) || /^([\p{L}][\p{L}\s]{0,24}?)\s+-\s+(.+)$/u.exec(line);
    if (!m) continue;
    const label = norm(m[1]).replace(/\.$/, '').trim();
    const hit = LABELS.find(([, re]) => re.test(label));
    if (hit && !out[hit[0]]) out[hit[0]] = m[2].trim();
  }
  return out;
}

// ---------- numbers ----------
const NUM_RE = /(\d{1,3}(?:[,.]\d{3})+(?![\d.,]\d)|\d+(?:[.,]\d+)?)\s*(km\/h|kmh|k\s?kms?|kms?|kw\s?\/?\s?h|ኪ\.?\s?ሜ|ኪሎ\s?ሜትር|kwh|kw|hp|cc|%|millions?|mil(?:lion|ion)?s?|m(?![a-z])|ሚሊዮን|ሚሊየን|ሚሊ|ሚ\.?|ሺህ|ሺ|k(?![a-z])|birr|br(?![a-z])|ብር|etb|l(?![a-z]))?/giu;
function toNumber(s) {
  const t = String(s).trim();
  if (/^\d{1,3}(?:[,.\s]\d{3})+$/.test(t)) return Number(t.replace(/[,.\s]/g, ''));
  return Number(t.replace(',', '.'));
}
const MONEY_CTX = /(price|ዋጋ|cash|kashe|kash|ካሽ|ጥሬ|bank|ባንክ|ብድር|loan|total|ጠቅላላ|birr|ብር|etb|negotiable|ድርድር|sale|ይሸጣል|ሽያጭ)/i;
function money(value, unit, ctx, rawNum = '') {
  const u = norm(unit || '');
  if (/\$|usd|dollar/.test(ctx)) return null;
  if (/^(million|millions|mil|m|ሚሊዮን|ሚሊየን|ሚሊ|ሚ\.?)$/.test(u)) {
    if (/^\d{1,3}[.,]\d{3}$/.test(rawNum)) return Math.round(Number(rawNum.replace(',', '.')) * 1e6);   // 8.290 Million
    return value >= 100000 ? Math.round(value) : Math.round(value * 1e6);                                // 6.000.000 Million
  }
  if (/^(ሺህ|ሺ|k)$/.test(u)) return Math.round(value * 1e3);
  if (/^(birr|br|ብር|etb)$/.test(u)) return value >= 20000 ? Math.round(value) : value < 100 ? Math.round(value * 1e6) : null;
  if (MONEY_CTX.test(ctx)) return value >= 20000 ? Math.round(value) : value > 0 && value < 100 ? Math.round(value * 1e6) : null;
  return null;
}

// ---------- everything else ----------
const has = (re, t) => re.test(t);
const COLORS = { white: 'White', black: 'Black', silver: 'Silver', grey: 'Grey', gray: 'Grey', red: 'Red', blue: 'Blue', green: 'Green', yellow: 'Yellow', brown: 'Brown', gold: 'Gold', beige: 'Beige', orange: 'Orange', purple: 'Purple', pink: 'Pink', 'ነጭ': 'White', 'ጥቁር': 'Black', 'ቀይ': 'Red', 'ሰማያዊ': 'Blue', 'ግራጫ': 'Grey', 'አረንጓዴ': 'Green', 'ቢጫ': 'Yellow', 'ቡናማ': 'Brown', 'ወርቃማ': 'Gold', 'ብርማ': 'Silver', 'ሲልቨር': 'Silver', 'ዋይት': 'White', 'ብላክ': 'Black' };
const AREAS = ['Bole', 'CMC', 'Summit', 'Ayat', 'Megenagna', 'Piassa', 'Kazanchis', 'Sarbet', 'Lebu', 'Gerji', 'Jemo', 'Kality', 'Mexico', 'Lideta', 'Saris', 'Kolfe', 'Gotera', 'Hayahulet', 'Haya Hulet', 'Lamberet', 'Figa', 'Tafo', 'Bulbula', 'Goro', 'Lafto', 'Torhailoch', 'Old Airport', 'Gofa', 'Kotebe', 'Yeka', 'Akaki', 'Merkato', 'Arat Kilo', 'Sidist Kilo', 'Bethel', 'Ayer Tena', 'Wello Sefer', 'Atlas', 'Nifas Silk', 'Kirkos', 'Gulele', 'Addis Ketema', 'Arada', 'Lemi Kura', 'Sheger'];
const AM_AREAS = { 'ቦሌ': 'Bole', 'ሲኤምሲ': 'CMC', 'ሰሚት': 'Summit', 'አያት': 'Ayat', 'መገናኛ': 'Megenagna', 'ፒያሳ': 'Piassa', 'ካዛንቺስ': 'Kazanchis', 'ሳርቤት': 'Sarbet', 'ለቡ': 'Lebu', 'ገርጂ': 'Gerji', 'ጀሞ': 'Jemo', 'ቃሊቲ': 'Kality', 'ሜክሲኮ': 'Mexico', 'ልደታ': 'Lideta', 'ሳሪስ': 'Saris', 'ኮልፌ': 'Kolfe', 'ጎተራ': 'Gotera', 'ሃያሁለት': 'Hayahulet', 'ሀያሁለት': 'Hayahulet', 'ላምበረት': 'Lamberet', 'ፊጋ': 'Figa', 'ጣፎ': 'Tafo', 'ኮተቤ': 'Kotebe', 'መርካቶ': 'Merkato', 'ቤቴል': 'Bethel', 'አየር ጤና': 'Ayer Tena', 'ጎሮ': 'Goro', 'ለፍቶ': 'Lafto', 'ቡልቡላ': 'Bulbula', 'አቃቂ': 'Akaki', 'ቶርሀይሎች': 'Torhailoch', 'ጎፋ': 'Gofa', 'ጉለሌ': 'Gulele', 'የካ': 'Yeka', 'አራት ኪሎ': 'Arat Kilo' };
const CITIES = { 'addis': 'Addis Ababa', 'አዲስ አበባ': 'Addis Ababa', 'adama': 'Adama', 'nazret': 'Adama', 'አዳማ': 'Adama', 'ናዝሬት': 'Adama', 'hawassa': 'Hawassa', 'awassa': 'Hawassa', 'ሀዋሳ': 'Hawassa', 'bahir dar': 'Bahir Dar', 'ባህር ዳር': 'Bahir Dar', 'dire dawa': 'Dire Dawa', 'ድሬዳዋ': 'Dire Dawa', 'mekelle': 'Mekelle', 'መቀሌ': 'Mekelle', 'bishoftu': 'Bishoftu', 'debre zeit': 'Bishoftu', 'ቢሾፍቱ': 'Bishoftu', 'jimma': 'Jimma', 'ጅማ': 'Jimma', 'gondar': 'Gondar', 'ጎንደር': 'Gondar', 'dessie': 'Dessie', 'ደሴ': 'Dessie', 'shashemene': 'Shashemene', 'ሻሸመኔ': 'Shashemene' };
const cap = (s) => String(s).replace(/\b\p{L}/gu, (c) => c.toUpperCase());

export function parsePost(raw, s = {}) {
  const original = String(raw || '');
  const text = original.normalize('NFKC').replace(PHONE_RE, ' ');
  const t = norm(text);
  const L = labelled(text);
  const out = {};
  const makes = s.makes || [];
  const extra = s.extra_models || '';

  // ----- make and model -----
  const labelMakes = L.make ? findMakes(L.make, makes) : [];
  let m = L.model ? findModel(`${L.make || ''} ${L.model}`, { makes, hint: labelMakes, extra }) : null;
  if (!m) m = findModel(text, { makes, hint: labelMakes, extra });
  const textMakes = findMakes(text, makes);
  if (m) {
    const [make, model, body, fuel] = m.row;
    out.brand = make;
    out.model = model;
    if (m.trim) out._trim = m.trim;
    if (body) out._body = BODY[body] || body;
    if (fuel) out._fuel = fuel === 'ev' ? 'electric' : 'hybrid';
  } else {
    const make = labelMakes[0] || textMakes[0];
    if (make) out.brand = make;
    if (L.model) out.model = cap(L.model.replace(/\b(19|20)\d\d\b/g, '').trim()).slice(0, 40);
    else if (make) {
      const after = new RegExp(`${make.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+([a-z0-9][a-z0-9.+-]{0,14}(?:\\s[a-z0-9]{1,6})?)`, 'i').exec(text);
      if (after && !/^(for|sale|model|year|price|car|automatic|manual|in|with|is|ev|new|used|brand)\b/i.test(after[1]) && !/^(19|20)\d\d$/.test(after[1])) out.model = cap(after[1].trim());
    }
  }

  // ----- numbers, line by line with context -----
  const money_ = { total: [], price: [], cash: [], bank: [], bankprice: [], loose: [] };
  const years = [];
  for (const line of text.split('\n')) {
    const ln = norm(line);
    const labOf = (re) => (LABELS.find(([, r]) => r.test(norm((re.exec(line) || [])[1] || '').trim())) || [])[0];
    const lab = labOf(/^\s*[^\p{L}]*([\p{L}][\p{L}\s?]{0,24}?)\s*(?:[:：=]|\.{2,}|\s-\s)/u) || labOf(/^\s*[^\p{L}\d]*([\p{L}][\p{L}\s]{0,24}?)\s+(?=\d)/u);
    for (const g of line.matchAll(NUM_RE)) {
      const value = toNumber(g[1]);
      let unit = norm(g[2] || '').replace(/\s/g, '').replace(/^kw\/h$/, 'kwh');
      // “2025 ETB 3,600,000”: a currency word written before the next number belongs to that number.
      if (/^(birr|br|ብር|etb)$/.test(unit) && /^\s*[:\-]?\s*\d/.test(line.slice(g.index + g[0].length))) unit = '';
      if (!Number.isFinite(value)) continue;
      const before = ln.slice(Math.max(0, g.index - 30), g.index);
      const ctx = `${lab || ''} ${before}`;
      const after = ln.slice(g.index + g[0].length, g.index + g[0].length + 14).split(/[\d,;|]/)[0];
      if (unit === 'km/h' || unit === 'kmh' || /top\s?speed|ፍጥነት/.test(ctx)) continue;
      if (lab === 'commission' || /commission|ኮሚሽን/.test(ctx)) continue;
      if (unit === 'kwh' || lab === 'battery' && !unit) { if (value >= 5 && value <= 250) out.battery_kwh ??= value; continue; }
      if (unit === 'kw' || unit === 'hp') continue;
      if (unit === '%') { if (lab === 'soh' || /battery|soh|health|ባትሪ/.test(ctx)) out.battery_health ??= Math.round(value); continue; }
      if (unit === 'cc') { out.engine_size ??= `${(value / 1000).toFixed(1)} L`; continue; }
      if (unit === 'l' && value > 0.6 && value < 8) { out.engine_size ??= `${value.toFixed(1)} L`; continue; }
      if (/^(k?kms?|ኪ\.?ሜ|ኪሎሜትር)$/.test(unit) || lab === 'mileage' || lab === 'range') {
        const v = /^kkm/.test(unit) ? value * 1000 : value;
        const newEv = !lab && (out._fuel === 'electric' || /electric|\bev\b|ኤሌክትሪክ/.test(t)) && /\bnew\b|brand\s?new|አዲስ/.test(t) && v >= 150 && v <= 1000;
        if (lab === 'range' || newEv || /range|full\s?charge|charge|cltc|nedc|wltp|ቻርጅ|ሙሉ/.test(ctx + after)) { if (v >= 80 && v <= 1200) out.range_km ??= Math.round(v); }
        else if (v < 2_000_000 && !(value >= 1985 && value <= THIS_YEAR + 1 && !unit)) out.mileage ??= Math.round(v);
        continue;
      }
      // Years: 1985 – next year; “2026/7” style; Ethiopian calendar (ዓ.ም / E.C.).
      if (!unit && Number.isInteger(value) && value >= 1985 && value <= THIS_YEAR + 9 && !/[.,]/.test(g[1])) {
        const ec = /^\s*(ዓ\.?\s?ም|e\.?\s?c\b|ዓም)/i.test(after);
        const y = ec ? value + 8 : value;
        if (y >= 1985 && y <= THIS_YEAR + 1) {
          years.push({ y, w: (lab === 'year' ? 5 : 0) + (/model|year|ሞዴል|ዓመት|አመት/.test(ctx + after) ? 3 : 0) + (ec ? 2 : 0) + (lab && lab !== 'year' ? -3 : 0) });
          continue;
        }
      }
      // Money.
      const v = money(value, unit, `${ctx} ${after}`, g[1]);
      if (v && v >= 20000 && v <= 2_000_000_000) {
        const role = lab === 'total' || /total|ጠቅላላ/.test(before) ? 'total' : /bank\s?price|በባንክ\s?ዋጋ/.test(before) ? 'bankprice' : lab === 'cash' || /cash|kashe|kash|ካሽ|ጥሬ/.test(before) ? 'cash' : lab === 'bank' || /bank|ባንክ|ብድር|loan/.test(before) ? 'bank' : lab === 'price' || /price|ዋጋ/.test(before) ? 'price' : 'loose';
        money_[role].push(v);
      } else if (!unit && !lab && value >= 50000 && value <= 500_000_000 && Number.isInteger(value) && !(value >= 1985 && value <= THIS_YEAR + 1)) money_.loose.push(value);
    }
  }
  years.sort((a, b) => b.w - a.w);
  if (years.length) out.year = years[0].y;
  const price = money_.total[0] || money_.price[0] || (money_.cash[0] && money_.bank[0] ? money_.cash[0] + money_.bank[0] : 0) || money_.cash[0] || Math.max(0, ...money_.loose);
  if (price && price >= 20000 && price <= 2_000_000_000) out.price = price;
  if (money_.bank[0]) out._bank = money_.bank[0];
  if (out.mileage == null && /brand\s?new|zero\s?km|\b0\s?km|ዜሮ\s?ኪ|አዲስ\s?(?:መኪና|ነው)|ብራንድ\s?ኒው/i.test(t)) out.mileage = 0;

  // ----- words -----
  const fuelText = L.fuel ? norm(L.fuel) : t;
  if (has(/electric|\bev\b|\bbev\b|ኤሌክትሪክ|ኤሌትሪክ|ኤሌክትሪክ/, fuelText)) out.fuel = 'electric';
  else if (has(/hybrid|phev|dm-?i\b|dm-?p\b|erev|range\s?extender|ሃይብሪድ|ሀይብሪድ|ዲቃላ/, fuelText)) out.fuel = 'hybrid';
  else if (has(/diesel|ናፍጣ|ዲዝል/, fuelText)) out.fuel = 'diesel';
  else if (has(/petrol|benzine|benzin|gasoline|ቤንዚን/, fuelText)) out.fuel = 'petrol';
  if (!out.fuel && out._fuel) out.fuel = out._fuel;
  if (!out.fuel && (out.range_km || out.battery_kwh)) out.fuel = 'electric';
  const gearText = L.gear ? norm(L.gear) : t;
  if (has(/automatic|\bauto\b|\bat\b|አውቶማቲክ|ኦቶማቲክ|አውቶ/, gearText)) out.transmission = 'automatic';
  else if (has(/manual|\bmt\b|ማንዋል|ማኑዋል/, gearText)) out.transmission = 'manual';
  else if (out.fuel === 'electric') out.transmission = 'automatic';
  const driveText = L.drive ? norm(L.drive) : t;
  if (has(/4\s?wd|awd|4x4|four.?wheel|dual\s?motor|4\s?wheel/, driveText)) out.drive = '4wd';
  else if (has(/2\s?wd|fwd|rwd|single\s?motor/, driveText)) out.drive = '2wd';
  if (L.engine && !out.engine_size) { const e = /(\d\.\d)/.exec(L.engine); if (e) out.engine_size = `${e[1]} L`; }
  if (has(/duty\s?free|ቀረጥ\s?ያልተከፈለ|ከቀረጥ\s?ነ[ጻፃ]|ቀረጥ\s?ነ[ጻፃ]|without\s?duty/, t)) out.duty = 'free';
  else if (has(/duty\s?paid|tax\s?paid|ቀረጥ(?:ው|ዉ)?\s?የተከፈለ|ቀረጡ\s?ተከፍሏል|ቀረጥ\s?ተከፍሎ/, t)) out.duty = 'paid';
  if (has(/no\s+libre|libre\s?(?:no|የለ)|ሊብሬ\s?የለ/, t)) out.libre = 'no';
  else if (has(/libre|ሊብሬ/, t)) out.libre = has(/not\s?in\s?(?:my|the\s?seller.?s)?\s?name|በስሜ\s?ያልሆነ|በሌላ\s?ስም/, t) ? 'not_in_name' : 'yes';
  if (has(/no\s+accident|accident\s?free|ግጭት\s?የሌለ|አደጋ\s?ያልደረሰ|ምንም\s?አደጋ/, t)) out.accidents = 'none';
  if (has(/first\s+owner|one\s+owner|1st\s+owner|single\s+owner|አንደኛ\s?ባለቤት|የመጀመሪያ\s?ባለቤት/, t)) out.owners = 1;
  if (has(/negotiable|\bnego\b|ለድርድር|ድርድር\s?(?:አለ|ይቻላል|ክፍት)|የሚደራደር|ድርድር\s?አለው/, t)) out.negotiable = true;
  else if (has(/fixed\s?price|final\s?price|non.?negotiable|የመጨረሻ\s?ዋጋ|ድርድር\s?የለ/, t)) out.negotiable = false;
  // Colour (labelled line first), area and city (location line first).
  const colorText = L.color ? norm(L.color) : t;
  for (const [k, v] of Object.entries(COLORS)) if (new RegExp(`(?:^|[^\\p{L}])${k}(?![\\p{L}])`, 'u').test(colorText)) { out.color = v; break; }
  const locText = L.location ? `${L.location}` : text;
  const area = AREAS.find((a) => new RegExp(`\\b${a}\\b`, 'i').test(locText)) || Object.entries(AM_AREAS).find(([am]) => locText.includes(am))?.[1];
  for (const [k, v] of Object.entries(CITIES)) if (norm(locText).includes(k)) { out.city = v; break; }
  if (area) { out.area = area; out.city ??= 'Addis Ababa'; }
  // Plate region.
  const plates = s.plate_regions || [];
  const pr = /\b(?:code|ኮድ)\s*\d\s*[-/]?\s*(AA|OR|AM|DR|TG|SM|AF|SD|HR|ET)\b|\b(AA|OR|AM|DR|TG)\s*[-/]?\s*\d?\s*[A-Z]?\d{5}\b/i.exec(L.plate || text);
  if (pr) { const code = (pr[1] || pr[2]).toUpperCase(); const hit = plates.find((p) => p.startsWith(code)); if (hit) out.plate_region = hit; }
  if (!out.plate_region && /ኤ\.?\s?ኤ|አ\.?\s?አ\s?ሰሌዳ/.test(text)) { const hit = plates.find((p) => p.startsWith('AA')); if (hit) out.plate_region = hit; }
  if (L.body && !out._body) { const b = Object.values(BODY).find((x) => norm(L.body).includes(x.toLowerCase())); if (b) out._body = b; }
  return out;
}
