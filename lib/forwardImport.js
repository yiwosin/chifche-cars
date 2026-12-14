// Admin forward import: an admin forwards a car post from another Telegram channel or group to the bot.
// The bot reads every detail it can find (English and Amharic), saves the photos, and replies with a
// preview and Publish / Edit / Discard buttons. Published cars are broker listings under the admin's
// account; the original contact and link are kept private in listing_sources (admins only).
// With ANTHROPIC_API_KEY set, Claude reads the post too and fills what the patterns miss.
import { DEFAULT_MAKES, FUELS, TRANSMISSIONS, DUTY, LIBRE, ACCIDENTS } from './cars.js';
import { parsePost } from './postParser.js';

const PHONE_RE = /(?:\+?251[\s-]?|\b0)[79](?:[\s-]?\d){8}\b/g;
export { parsePost };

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
  f.category = f.category || pickCategory(f, text, s.categories || []) || null;
  f.title = [f.year, f.brand, f.model, p._trim].filter(Boolean).join(' ');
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
