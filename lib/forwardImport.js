// Admin forward import: an admin forwards a car post from another Telegram channel or group to the bot.
// The bot reads every detail it can find (English and Amharic), saves the photos, and replies with a
// preview and Publish / Edit / Discard buttons. Published cars are broker listings under the admin's
// account; the original contact and link are kept private in listing_sources (admins only).
// With ANTHROPIC_API_KEY set, Claude reads the post too and fills what the patterns miss.
import { DEFAULT_MAKES, FUELS, TRANSMISSIONS, DUTY, LIBRE, ACCIDENTS } from './cars.js';

const AM_MAKES = { 'ቶዮታ': 'Toyota', 'ሱዙኪ': 'Suzuki', 'ሂዩንዳይ': 'Hyundai', 'ሀዩንዳይ': 'Hyundai', 'ሃዩንዳይ': 'Hyundai', 'ኒሳን': 'Nissan', 'ሚትሱቢሺ': 'Mitsubishi', 'ኢሱዙ': 'Isuzu', 'ቮልስዋገን': 'Volkswagen', 'ኪያ': 'Kia', 'ሆንዳ': 'Honda', 'ማዝዳ': 'Mazda', 'መርሴዲስ': 'Mercedes-Benz', 'ቤንዝ': 'Mercedes-Benz', 'ቢኤምደብሊው': 'BMW', 'ፎርድ': 'Ford', 'ፔጆ': 'Peugeot', 'ሊፋን': 'Lifan', 'ጂሊ': 'Geely', 'ቢዋይዲ': 'BYD', 'ቼሪ': 'Chery', 'ዶንግፌንግ': 'Dongfeng', 'ባጃጅ': 'Bajaj' };
// Model → [make, body]. Lets "Vitz 2014" posts work without the make.
const MODELS = {
  vitz: ['Toyota', 'Hatchback'], yaris: ['Toyota', 'Hatchback'], corolla: ['Toyota', 'Sedan'], camry: ['Toyota', 'Sedan'], 'rav4': ['Toyota', 'SUV'], 'rav 4': ['Toyota', 'SUV'],
  'land cruiser': ['Toyota', 'SUV'], prado: ['Toyota', 'SUV'], 'v8': ['Toyota', 'SUV'], fortuner: ['Toyota', 'SUV'], hilux: ['Toyota', 'Pickup'], hiace: ['Toyota', 'Minibus'], avanza: ['Toyota', 'Minibus'],
  rush: ['Toyota', 'SUV'], belta: ['Toyota', 'Sedan'], probox: ['Toyota', 'Wagon'], crown: ['Toyota', 'Sedan'], 'c-hr': ['Toyota', 'SUV'], chr: ['Toyota', 'SUV'], 'bz4x': ['Toyota', 'SUV'],
  dzire: ['Suzuki', 'Sedan'], swift: ['Suzuki', 'Hatchback'], alto: ['Suzuki', 'Hatchback'], celerio: ['Suzuki', 'Hatchback'], vitara: ['Suzuki', 'SUV'], ertiga: ['Suzuki', 'Minibus'], 'k10': ['Suzuki', 'Hatchback'],
  atos: ['Hyundai', 'Hatchback'], i10: ['Hyundai', 'Hatchback'], i20: ['Hyundai', 'Hatchback'], accent: ['Hyundai', 'Sedan'], elantra: ['Hyundai', 'Sedan'], tucson: ['Hyundai', 'SUV'], 'santa fe': ['Hyundai', 'SUV'], creta: ['Hyundai', 'SUV'], ioniq: ['Hyundai', 'Hatchback'], kona: ['Hyundai', 'SUV'],
  picanto: ['Kia', 'Hatchback'], rio: ['Kia', 'Sedan'], sportage: ['Kia', 'SUV'], sorento: ['Kia', 'SUV'],
  dolphin: ['BYD', 'Hatchback'], 'atto 3': ['BYD', 'SUV'], atto: ['BYD', 'SUV'], seal: ['BYD', 'Sedan'], 'song plus': ['BYD', 'SUV'], 'yuan plus': ['BYD', 'SUV'], han: ['BYD', 'Sedan'], tang: ['BYD', 'SUV'], seagull: ['BYD', 'Hatchback'],
  'id.4': ['Volkswagen', 'SUV'], 'id4': ['Volkswagen', 'SUV'], 'id.6': ['Volkswagen', 'SUV'], 'id6': ['Volkswagen', 'SUV'], 'id.3': ['Volkswagen', 'Hatchback'], golf: ['Volkswagen', 'Hatchback'],
  sunny: ['Nissan', 'Sedan'], tiida: ['Nissan', 'Hatchback'], 'x-trail': ['Nissan', 'SUV'], patrol: ['Nissan', 'SUV'], navara: ['Nissan', 'Pickup'], leaf: ['Nissan', 'Hatchback'],
  'd-max': ['Isuzu', 'Pickup'], dmax: ['Isuzu', 'Pickup'], pajero: ['Mitsubishi', 'SUV'], l200: ['Mitsubishi', 'Pickup'], 'fit': ['Honda', 'Hatchback'], 'cr-v': ['Honda', 'SUV'], civic: ['Honda', 'Sedan'],
};
const AREAS = ['Bole', 'CMC', 'Summit', 'Ayat', 'Megenagna', 'Piassa', 'Kazanchis', 'Sarbet', 'Lebu', 'Gerji', 'Jemo', 'Kality', 'Mexico', 'Lideta', 'Saris', 'Kolfe', 'Gotera', 'Hayahulet', 'Lamberet', 'Figa', 'Tafo', 'Bulbula', 'Goro', 'Lafto', 'Torhailoch', 'Old Airport', 'Gofa', 'Kotebe', 'Yeka', 'Akaki', 'Merkato', 'Arat Kilo', 'Sidist Kilo', 'Bethel', 'Ayer Tena', 'Wello Sefer', 'Atlas', 'Haya Hulet'];
const AM_AREAS = { 'ቦሌ': 'Bole', 'ሲኤምሲ': 'CMC', 'ሰሚት': 'Summit', 'አያት': 'Ayat', 'መገናኛ': 'Megenagna', 'ፒያሳ': 'Piassa', 'ካዛንቺስ': 'Kazanchis', 'ሳርቤት': 'Sarbet', 'ለቡ': 'Lebu', 'ገርጂ': 'Gerji', 'ጀሞ': 'Jemo', 'ቃሊቲ': 'Kality', 'ሜክሲኮ': 'Mexico', 'ልደታ': 'Lideta', 'ሳሪስ': 'Saris', 'ኮልፌ': 'Kolfe', 'ጎተራ': 'Gotera', 'ሃያሁለት': 'Hayahulet', 'ላምበረት': 'Lamberet', 'ፊጋ': 'Figa', 'ጣፎ': 'Tafo', 'ኮተቤ': 'Kotebe', 'መርካቶ': 'Merkato', 'ቤቴል': 'Bethel', 'አየር ጤና': 'Ayer Tena', 'ጎሮ': 'Goro', 'ለፍቶ': 'Lafto' };
const CITIES = { 'addis': 'Addis Ababa', 'አዲስ አበባ': 'Addis Ababa', 'adama': 'Adama', 'nazret': 'Adama', 'አዳማ': 'Adama', 'hawassa': 'Hawassa', 'ሀዋሳ': 'Hawassa', 'bahir dar': 'Bahir Dar', 'ባህር ዳር': 'Bahir Dar', 'dire dawa': 'Dire Dawa', 'ድሬዳዋ': 'Dire Dawa', 'mekelle': 'Mekelle', 'መቀሌ': 'Mekelle', 'bishoftu': 'Bishoftu', 'ቢሾፍቱ': 'Bishoftu', 'jimma': 'Jimma', 'ጅማ': 'Jimma', 'gondar': 'Gondar', 'ጎንደር': 'Gondar' };
const COLORS = { white: 'White', black: 'Black', silver: 'Silver', grey: 'Grey', gray: 'Grey', red: 'Red', blue: 'Blue', green: 'Green', yellow: 'Yellow', brown: 'Brown', gold: 'Gold', beige: 'Beige', orange: 'Orange', 'ነጭ': 'White', 'ጥቁር': 'Black', 'ቀይ': 'Red', 'ሰማያዊ': 'Blue', 'ግራጫ': 'Grey', 'አረንጓዴ': 'Green', 'ቢጫ': 'Yellow', 'ቡናማ': 'Brown', 'ወርቃማ': 'Gold', 'ብርማ': 'Silver' };

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PHONE_RE = /(?:\+?251[\s-]?|\b0)[79](?:[\s-]?\d){8}\b/g;
const num = (s) => Number(String(s).replace(/[^\d.]/g, ''));

// Pattern-based reading of a post. Returns only the fields it is fairly sure of.
export function parsePost(raw, s = {}) {
  const text = String(raw || '');
  const t = text.toLowerCase();
  const out = {};
  const makes = (s.makes?.length ? s.makes : DEFAULT_MAKES);
  // Make and model.
  const mk = new RegExp(`(?:^|[^a-z])(${makes.map(esc).join('|')})(?![a-z])`, 'i').exec(text);
  if (mk) out.brand = makes.find((m) => m.toLowerCase() === mk[1].toLowerCase());
  if (!out.brand) for (const [am, en] of Object.entries(AM_MAKES)) if (text.includes(am)) { out.brand = en; break; }
  const models = Object.keys(MODELS).sort((a, b) => b.length - a.length);
  const mm = new RegExp(`(?:^|[^a-z0-9])(${models.map(esc).join('|')})(?![a-z0-9])`, 'i').exec(t);
  if (mm) {
    const [mkFromModel, body] = MODELS[mm[1].toLowerCase()];
    if (!out.brand || out.brand === mkFromModel) { out.brand = mkFromModel; out.model = mm[1].replace(/\b\w/g, (c) => c.toUpperCase()).replace(/^Id/, 'ID').replace(/^Rav4$/i, 'RAV4').replace(/^Cr-v$/i, 'CR-V').replace(/^C-hr$/i, 'C-HR').replace(/^D-max$/i, 'D-Max').replace(/^Dmax$/i, 'D-Max'); out._body = body; }
  }
  if (out.brand && !out.model && mk) {
    const after = text.slice(mk.index + mk[0].length).match(/^\s*([A-Za-z][A-Za-z0-9.-]{1,15})/);
    if (after && !/^(for|sale|model|year|price|car|automatic|manual|in|with|is)$/i.test(after[1])) out.model = after[1];
  }
  // Year: Gregorian, or Ethiopian calendar (ዓ.ም / E.C.) converted.
  const ec = /\b(19[89]\d|20[0-2]\d)\s*(?:ዓ\.?\s?ም|e\.?\s?c\b)/i.exec(text);
  const yr = /(?:model|year|ሞዴል|ዓመት|አመት)?\s*[:\-]?\s*\b(19[89]\d|20[0-2]\d)\b/i.exec(text.replace(PHONE_RE, ''));
  if (ec) out.year = +ec[1] + 8;
  else if (yr) out.year = +yr[1];
  // Mileage.
  const kmm = /(\d{1,3}(?:[,.\s]\d{3})+|\d+(?:\.\d+)?\s*k|\d{2,7})\s*(?:km|kms|ኪ\.?\s?ሜ|ኪሎ\s?ሜትር)/i.exec(text);
  if (kmm) { const v = /k$/i.test(kmm[1].trim()) ? Math.round(parseFloat(kmm[1]) * 1000) : num(kmm[1]); if (v < 2_000_000) out.mileage = v; }
  // Price: "1.45M", "1.45 ሚሊዮን", "1,450,000 birr", "Price: 1450000", "950 ሺ".
  const noKm = text.replace(PHONE_RE, ' ').replace(/(\d{1,3}(?:[,.\s]\d{3})+|\d{2,7})\s*(?:km|kms|ኪ\.?\s?ሜ|ኪሎ\s?ሜትር)/gi, ' ');
  const mil = /(\d+(?:[.,]\d+)?)\s*(?:m\b|mil\b|million|ሚሊ(?:ዮን|የን)?|ሚ\.)/i.exec(noKm);
  const thou = /(\d{2,4})\s*(?:ሺ|ሺህ|k\s*(?:birr|br|ብር))/i.exec(noKm);
  const labelled = /(?:price|ዋጋ|ዋጋው)\s*[:\-=]?\s*(\d{1,3}(?:[,.\s]\d{3})+|\d{5,10})/i.exec(noKm);
  const birr = /(\d{1,3}(?:[,.\s]\d{3}){1,3}|\d{5,10})\s*(?:birr|br\b|ብር|etb)/i.exec(noKm);
  if (mil) out.price = Math.round(parseFloat(mil[1].replace(',', '.')) * 1e6);
  else if (labelled) out.price = num(labelled[1]);
  else if (birr) out.price = num(birr[1]);
  else if (thou) out.price = num(thou[1]) * 1000;
  if (out.price && (out.price < 20000 || out.price > 500_000_000)) delete out.price;
  // Gearbox, fuel, drive.
  if (/automatic|\bauto\b|አውቶማቲክ|ኦቶማቲክ|አውቶ/i.test(text)) out.transmission = 'automatic'; else if (/manual|ማንዋል|ማኑዋል/i.test(text)) out.transmission = 'manual';
  if (/electric|\bev\b|ኤሌክትሪክ|ኤሌትሪክ/i.test(text) || ['BYD'].includes(out.brand) && !/hybrid|ዲቃላ/i.test(text)) out.fuel = 'electric';
  else if (/hybrid|ሃይብሪድ|ሀይብሪድ/i.test(text)) out.fuel = 'hybrid';
  else if (/diesel|ናፍጣ|ዲዝል/i.test(text)) out.fuel = 'diesel';
  else if (/petrol|benzine|gasoline|ቤንዚን|ነዳጅ/i.test(text)) out.fuel = 'petrol';
  if (/4\s?wd|4x4|four.?wheel/i.test(text)) out.drive = '4wd';
  // Engine size.
  const eng = /(\d\.\d)\s*(?:l\b|lit|liter|litre|ሊትር)|(\d{3,4})\s*cc\b/i.exec(text);
  if (eng) out.engine_size = eng[1] ? `${eng[1]} L` : `${(num(eng[2]) / 1000).toFixed(1)} L`;
  // Papers and history.
  if (/duty\s?free|ቀረጥ\s?ያልተከፈለ|ከቀረጥ\s?ነጻ|ቀረጥ\s?ነፃ/i.test(text)) out.duty = 'free';
  else if (/duty\s?paid|tax\s?paid|ቀረጥ(?:ው|ዉ)?\s?የተከፈለ|ቀረጡ\s?ተከፍሏል/i.test(text)) out.duty = 'paid';
  if (/no\s+libre|ሊብሬ\s?የለው|ሊብሬ\s?የለም/i.test(text)) out.libre = 'no';
  else if (/libre|ሊብሬ/i.test(text)) out.libre = 'yes';
  if (/no\s+accident|accident\s?free|ግጭት\s?የሌለ|አደጋ\s?ያልደረሰ/i.test(text)) out.accidents = 'none';
  if (/first\s+owner|one\s+owner|1st\s+owner|single\s+owner|አንደኛ\s?ባለቤት|የመጀመሪያ\s?ባለቤት/i.test(text)) out.owners = 1;
  if (/negotiable|\bnego\b|ለድርድር|ድርድር\s?(?:አለ|ይቻላል|ክፍት)|የሚደራደር/i.test(text)) out.negotiable = true;
  else if (/fixed\s?price|final\s?price|የመጨረሻ\s?ዋጋ|ድርድር\s?የለ/i.test(text)) out.negotiable = false;
  // Colour, city and area.
  for (const [k, v] of Object.entries(COLORS)) if (new RegExp(`(?:^|[^a-z])${esc(k)}(?![a-z])`, 'i').test(text)) { out.color = v; break; }
  for (const [k, v] of Object.entries(CITIES)) if (t.includes(k)) { out.city = v; break; }
  const area = AREAS.find((a) => new RegExp(`\\b${esc(a)}\\b`, 'i').test(text)) || Object.entries(AM_AREAS).find(([am]) => text.includes(am))?.[1];
  if (area) { out.area = area; out.city = out.city || 'Addis Ababa'; }
  // Plate region code (AA, OR …) if listed in settings.
  const plates = s.plate_regions || [];
  const pr = /\b(?:code|ኮድ)\s*\d\s*[-/]?\s*(AA|OR|AM|DR|TG|SM|AF|SD|HR|ET)\b|\b(AA|OR|AM|DR|TG)\s*[-/]?\s*\d?\s*[A-Z]?\d{5}\b/i.exec(text);
  if (pr) { const code = (pr[1] || pr[2]).toUpperCase(); const hit = plates.find((p) => p.startsWith(code)); if (hit) out.plate_region = hit; }
  if (/ኤ\.?\s?ኤ|አ\.?\s?አ\s?ሰሌዳ/.test(text) && !out.plate_region) { const hit = plates.find((p) => p.startsWith('AA')); if (hit) out.plate_region = hit; }
  // EV details.
  const range = /(\d{3})\s*km\s*(?:range|on a full charge)|range\s*[:\-]?\s*(\d{3})/i.exec(text);
  if (range) out.range_km = +(range[1] || range[2]);
  const soh = /(?:battery|soh|ባትሪ)[^\d%]{0,20}(\d{2,3})\s*%/i.exec(text);
  if (soh && +soh[1] <= 100) out.battery_health = +soh[1];
  return out;
}

// Contact details in the post (kept private for the admin, removed from the public description).
export function contacts(text) {
  const t = String(text || '');
  const phones = [...new Set((t.match(PHONE_RE) || []).map((p) => p.replace(/[\s-]/g, '')))];
  const users = [...new Set((t.match(/@[A-Za-z0-9_]{4,32}/g) || []))];
  return { phones, users };
}
export function cleanDescription(text) {
  return String(text || '')
    .replace(PHONE_RE, '')
    .replace(/https?:\/\/t\.me\/\S+|t\.me\/\S+|@[A-Za-z0-9_]{4,32}/g, '')
    .split('\n')
    .filter((l) => !/^\s*(?:📞|☎️|📱)?\s*(?:call|contact|tel|phone|inbox|dm|ይደውሉ|ስልክ|ለበለጠ መረጃ)\b[\s:.\-]*$/i.test(l))
    .map((l) => l.replace(/\s{2,}/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 2000);
}

// Category from the body type or keywords, matched against the admin's category list.
export function pickCategory(fields, text, cats = []) {
  const body = fields._body || '';
  const tests = [
    [/electric/i, fields.fuel === 'electric'],
    [/suv/i, body === 'SUV' || /\bsuv\b/i.test(text)],
    [/pickup/i, body === 'Pickup' || /pick\s?up|ፒካፕ/i.test(text)],
    [/minibus|van/i, body === 'Minibus' || /minibus|ሚኒባስ|\bvan\b/i.test(text)],
    [/truck/i, /truck|ትራክ|ሲኖ|isuzu\s?(?:npr|fsr)/i.test(text)],
    [/motorcycle/i, /motorcycle|ሞተር\s?ሳይክል/i.test(text)],
    [/bajaj|three/i, /bajaj|ባጃጅ|three.?wheel/i.test(text)],
    [/hatch/i, body === 'Hatchback'],
    [/sedan/i, body === 'Sedan' || /sedan|ሴዳን/i.test(text)],
  ];
  for (const [re, ok] of tests) if (ok) { const c = cats.find((x) => re.test(x)); if (c) return c; }
  return null;
}

// Optional: ask Claude to read the post. Returns {} when no key is set or anything fails.
const ENUMS = { transmission: TRANSMISSIONS, fuel: FUELS, duty: DUTY, libre: LIBRE, accidents: ACCIDENTS };
export async function aiRead(text, s) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || !String(text || '').trim()) return {};
  const prompt = `This is a car-for-sale post from an Ethiopian Telegram channel (English and/or Amharic). Extract the car details.
Reply with one JSON object only, no other text. Leave out any field the post doesn't state. Fields:
brand (one of: ${(s.makes || DEFAULT_MAKES).join(', ')}), model, year (Gregorian; convert Ethiopian-calendar years by adding 8), mileage (km, integer),
price (birr, integer; "1.4M"/"1.4 ሚሊዮን" = 1400000), negotiable (boolean), transmission (${TRANSMISSIONS.map((x) => x[0]).join('|')}), fuel (${FUELS.map((x) => x[0]).join('|')}),
drive (2wd|4wd), engine_size (e.g. "1.3 L"), color (English), duty (paid|free), libre (yes|not_in_name|no), accidents (none|minor|major), owners (integer),
city, area (Addis Ababa neighbourhood in English, e.g. Bole), category (one of: ${(s.categories || []).join(', ')}), range_km, battery_health (percent),
summary (2–4 short English sentences describing the car's condition and extras, no contact details, no price).

Post:
"""${String(text).slice(0, 3000)}"""`;
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5', max_tokens: 700, messages: [{ role: 'user', content: prompt }] }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) return {};
    const j = await r.json();
    const raw = (j.content || []).map((c) => c.text || '').join('');
    const obj = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    const out = {};
    const makes = s.makes || DEFAULT_MAKES;
    if (obj.brand) { const b = makes.find((m) => m.toLowerCase() === String(obj.brand).toLowerCase()); if (b) out.brand = b; }
    for (const k of ['model', 'engine_size', 'color', 'city', 'area']) if (typeof obj[k] === 'string' && obj[k].trim()) out[k] = obj[k].trim().slice(0, 60);
    for (const k of ['year', 'mileage', 'price', 'owners', 'range_km', 'battery_health']) if (Number.isFinite(+obj[k]) && +obj[k] > 0) out[k] = Math.round(+obj[k]);
    for (const [k, list] of Object.entries(ENUMS)) if (list.some((x) => x[0] === obj[k])) out[k] = obj[k];
    if (['2wd', '4wd'].includes(obj.drive)) out.drive = obj.drive;
    if (typeof obj.negotiable === 'boolean') out.negotiable = obj.negotiable;
    if (obj.category && (s.categories || []).includes(obj.category)) out.category = obj.category;
    if (typeof obj.summary === 'string') out._summary = obj.summary.slice(0, 600);
    return out;
  } catch { return {}; }
}

// Everything together: patterns first, Claude (if set up) fills the gaps.
export async function readPost(text, s) {
  const p = parsePost(text, s);
  const ai = await aiRead(text, s);
  const f = { ...p, ...ai };   // Claude's reading wins where both found something
  f.category = f.category || pickCategory(p, text, s.categories || []) || null;
  f.title = [f.year, f.brand, f.model].filter(Boolean).join(' ');
  return { fields: f, ai: Object.keys(ai).length > 0 };
}

// Source of a forwarded message: a link (public channels) and a readable name.
export function forwardSource(m) {
  const o = m.forward_origin;
  const chat = o?.chat || o?.sender_chat || m.forward_from_chat;
  const msgId = o?.message_id || m.forward_from_message_id;
  if (chat) return { name: chat.title || chat.username || 'a channel', url: chat.username && msgId ? `https://t.me/${chat.username}/${msgId}` : '', key: `${chat.id}:${msgId || m.message_id}` };
  const user = o?.sender_user || m.forward_from;
  if (user) return { name: [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || 'a user', url: user.username ? `https://t.me/${user.username}` : '', key: `u${user.id}:${o?.date || m.forward_date}` };
  const hidden = o?.sender_user_name || m.forward_sender_name;
  return { name: hidden || 'a hidden sender', url: '', key: `h:${hidden}:${o?.date || m.forward_date}` };
}
export const isForward = (m) => !!(m && (m.forward_origin || m.forward_from || m.forward_from_chat || m.forward_sender_name || m.forward_date));
