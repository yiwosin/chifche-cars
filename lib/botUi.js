// Bot look and feel: a welcome card with big coloured buttons, and paginated pickers ( <  2/5  > )
// used for choosing a city, a make, a model, a year or an area in the chat.
// Button colours use Telegram's `style` field (Bot API 9.4): primary = blue, success = green, danger = red.
// Older Telegram apps show normal buttons.
import { MODEL_ROWS, parseExtraModels } from './carModels.js';

export const btn = (text, callback_data, style) => ({ text, callback_data, ...(style ? { style } : {}) });
export const webBtn = (text, url, style) => ({ text, web_app: { url }, ...(style ? { style } : {}) });
const fits = (s) => Buffer.byteLength(s, 'utf8') <= 64;

export const CITIES = ['Addis Ababa', 'Adama', 'Hawassa', 'Bahir Dar', 'Dire Dawa', 'Mekelle', 'Bishoftu', 'Jimma', 'Gondar', 'Dessie', 'Shashemene', 'Harar',
  'Debre Birhan', 'Arba Minch', 'Jijiga', 'Nekemte', 'Wolaita Sodo', 'Hosaena', 'Dilla', 'Debre Markos', 'Kombolcha', 'Woldia', 'Debre Tabor', 'Ambo',
  'Batu (Ziway)', 'Sebeta', 'Burayu', 'Sululta', 'Holeta', 'Axum', 'Adigrat', 'Assosa', 'Gambela', 'Semera'];
export const AREAS = ['Bole', 'CMC', 'Summit', 'Ayat', 'Megenagna', 'Gerji', 'Sarbet', 'Kazanchis', 'Piassa', 'Mexico', 'Lebu', 'Jemo', 'Lideta', 'Saris',
  'Kality', 'Gotera', 'Hayahulet', 'Lamberet', 'Figa', 'Tafo', 'Kotebe', 'Yeka', 'Kolfe', 'Bethel', 'Ayer Tena', 'Torhailoch', 'Gofa', 'Lafto', 'Bulbula',
  'Goro', 'Akaki', 'Merkato', 'Arat Kilo', 'Old Airport', 'Wello Sefer', 'Atlas'];
export const BUDGETS = [['0-1000000', 'Under 1M birr'], ['1000000-2000000', '1M – 2M'], ['2000000-3000000', '2M – 3M'], ['3000000-5000000', '3M – 5M'],
  ['5000000-8000000', '5M – 8M'], ['8000000-15000000', '8M – 15M'], ['15000000-0', 'Over 15M'], ['0-0', 'Any budget']];

// A page of choices. items: [{ label, value }]. Returns { text, reply_markup } for sendMessage / editMessageText.
export function pager(id, { title, intro = '', items, page = 0, per = 12, cols = 2, extra = [], style }) {
  const pages = Math.max(1, Math.ceil(items.length / per));
  const p = Math.min(Math.max(0, page), pages - 1);
  const slice = items.slice(p * per, p * per + per);
  const rows = [];
  for (let i = 0; i < slice.length; i += cols) {
    rows.push(slice.slice(i, i + cols).map((it, j) => {
      const idx = p * per + i + j;
      const data = fits(`pv:${id}:${it.value}`) ? `pv:${id}:${it.value}` : `pv:${id}:#${idx}`;
      return btn(it.label, data, it.style || style);
    }));
  }
  if (pages > 1) rows.push([btn(p > 0 ? '‹' : '·', p > 0 ? `pk:${id}:${p - 1}` : 'nop'), btn(`${p + 1} / ${pages}`, 'nop'), btn(p < pages - 1 ? '›' : '·', p < pages - 1 ? `pk:${id}:${p + 1}` : 'nop')]);
  rows.push(...extra);
  return { text: `${title}${intro ? `\n${intro}` : ''}`, reply_markup: { inline_keyboard: rows } };
}

// ---------- the pickers ----------
// Each returns the pager options for its current state. d = session data (the chosen make for models, etc.).
export async function pickerFor(id, C, d = {}, s = {}) {
  if (id === 'hc') {
    return { title: '📍 <b>Where are you?</b>', intro: 'We’ll show you cars and rentals near you first. You can change it any time with /city.',
      items: CITIES.map((c) => ({ label: `📍 ${c}`, value: c })), per: 12, extra: [[btn('Skip for now', 'pv:hc:-')]] };
  }
  if (id === 'fm') {
    const rows = await C.run(C.sb.from('listings').select('brand').eq('status', 'approved').eq('kind', 'sale').limit(5000));
    const n = new Map();
    for (const r of rows) if (r.brand) n.set(r.brand, (n.get(r.brand) || 0) + 1);
    const items = [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([m, c]) => ({ label: `${m} · ${c}`, value: m }));
    return { title: '🔎 <b>Help me find a car</b>  ·  1 of 3', intro: 'Which make? The number is how many are for sale now.', items, per: 12,
      extra: [[btn('Any make', 'pv:fm:*', 'primary')], [btn('✖ Close', 'hm:x')]] };
  }
  if (id === 'fd') {
    const rows = await C.run(C.sb.from('listings').select('model').eq('status', 'approved').eq('kind', 'sale').ilike('brand', d.make || '').limit(3000));
    const n = new Map();
    for (const r of rows) if (r.model) { const k = r.model.trim(); n.set(k, (n.get(k) || 0) + 1); }
    const items = [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([m, c]) => ({ label: `${m} · ${c}`, value: m.slice(0, 40) }));
    return { title: `🔎 <b>${C.esc(d.make)}</b>  ·  2 of 3`, intro: 'Which model?', items, per: 12, extra: [[btn('Any model', 'pv:fd:*', 'primary')], [btn('‹ Back', 'hm:find')]] };
  }
  if (id === 'fb') {
    return { title: `🔎 <b>${C.esc([d.make, d.model].filter(Boolean).join(' ') || 'Any car')}</b>  ·  3 of 3`, intro: 'What’s your budget?',
      items: BUDGETS.map(([v, l]) => ({ label: l, value: v, style: v === '0-0' ? 'primary' : undefined })), per: 8, extra: [[btn('‹ Back', d.make ? 'pv:fm:' + d.make : 'hm:find')]] };
  }
  if (id === 'sm') {
    const makes = s.makes || [];
    return { title: '🏷 <b>What’s the make?</b>', intro: 'Tap it, or type it if it isn’t here.', items: makes.map((m) => ({ label: m, value: m })), per: 12 };
  }
  if (id === 'so') {
    const rows = [...parseExtraModels(s.extra_models), ...MODEL_ROWS].filter((r) => r[0].toLowerCase() === String(d.brand || '').toLowerCase());
    const seen = new Set();
    const items = rows.filter((r) => !seen.has(r[1]) && seen.add(r[1])).map((r) => ({ label: r[1], value: r[1] }));
    return { title: `🏷 <b>${C.esc(d.brand)}</b>: which model?`, intro: items.length ? 'Tap it, or type it if it isn’t here.' : 'Type the model, e.g. <i>Vitz</i>.', items, per: 12 };
  }
  if (id === 'sy') {
    const top = new Date().getFullYear() + 1;
    const items = Array.from({ length: top - 1979 }, (_, i) => String(top - i)).map((y) => ({ label: y, value: y }));
    return { title: '📅 <b>What year is it?</b>', intro: 'Tap it, or type it.', items, per: 15, cols: 3 };
  }
  if (id === 'sa') {
    const items = [...AREAS.map((a) => ({ label: `📍 ${a}`, value: a })), ...CITIES.slice(1).map((c) => ({ label: `🏙 ${c}`, value: `c:${c}` }))];
    return { title: '📍 <b>Where is the car?</b>', intro: 'Addis Ababa areas first, then other cities. Or type it, e.g. <i>Bole, Addis Ababa</i>.', items, per: 12, extra: [[btn('Skip', 'pv:sa:-')]] };
  }
  return null;
}

// Resolve a picked value ("#12" means the 12th item when the name was too long for the button).
export async function pickedValue(id, raw, C, d, s) {
  if (!raw.startsWith('#')) return raw;
  const opt = await pickerFor(id, C, d, s);
  return opt?.items[Number(raw.slice(1))]?.value ?? null;
}

// ---------- welcome card ----------
export async function welcomeCard(C, me, { appFirst, appUrl, features = {} }) {
  const head = (q) => C.sb.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'approved').eq('kind', q);
  const n = async (q) => { try { return (await q).count || 0; } catch { return 0; } };
  const [sale, rent] = await Promise.all([n(head('sale')), n(head('rent'))]);
  const url = (open) => `${appUrl}/?open=${open}`;
  const app = appFirst && appUrl;
  const b = (label, open, cb, style) => (app && open ? webBtn(label, url(open), style) : btn(label, cb, style));
  const rows = [
    [b('🛒 Buy a car', 'M', 'hm:buy', 'primary'), b('🔑 Rent a car', 'R', 'hm:rent', 'primary')],
    [b('➕ Sell my car', 'S', 'hm:sell', 'success'), b('💰 What’s it worth?', 'W', 'hm:worth')],
    [btn('🔎 Help me find a car', 'hm:find')],
    [b('📊 Price guide', 'G', 'hm:guide'), ...(features.charger_status !== false || features.ev_trip_check !== false ? [btn('⚡ EV chargers', 'hm:ch')] : [])],
    [b('📋 My listings', 'E', 'hm:mine'), btn('ℹ️ Help', 'hm:help')],
  ];
  if (app) rows.unshift([webBtn('🚗 Open Mekina360', appUrl, 'primary')]);
  const name = String(me.name || '').split(' ')[0];
  const fmt = (n) => Number(n).toLocaleString('en-US');
  const text = `🚗 <b>${name ? `Selam ${C.esc(name)}, welcome` : 'Welcome'} to Mekina360</b>\nBuy, sell and rent cars in Ethiopia. Every listing is reviewed before it goes live.\n\n🟢 ${fmt(sale)} cars for sale · ${fmt(rent)} for rent${me.home_city && me.home_city !== '-' ? `\n📍 ${C.esc(me.home_city)}` : ''}`;
  return { text, reply_markup: { inline_keyboard: rows } };
}

// ---------- rich messages: buttons INSIDE the message (Bot API 10.3) ----------
// A view is { text (simple HTML: <b>, <i>, \n), reply_markup: { inline_keyboard } }.
// It is sent with sendRichMessage: the first line becomes a heading, the rest paragraphs, and each
// keyboard row becomes a "buttons" block inside the message. If Telegram refuses (older server,
// switch off), the same view goes out as a normal message with buttons under it.
let richBroken = 0; // time of the last refusal; we retry rich after 10 minutes
const unesc = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
export function richText(html) {
  const out = [];
  const re = /<(b|i)>([\s\S]*?)<\/\1>/g;
  let last = 0; let m;
  while ((m = re.exec(html))) {
    if (m.index > last) out.push(unesc(html.slice(last, m.index).replace(/<[^>]+>/g, '')));
    out.push({ type: m[1] === 'b' ? 'bold' : 'italic', text: unesc(m[2].replace(/<[^>]+>/g, '')) });
    last = re.lastIndex;
  }
  if (last < html.length) out.push(unesc(html.slice(last).replace(/<[^>]+>/g, '')));
  const parts = out.filter((x) => (typeof x === 'string' ? x.length : x.text.length));
  return parts.length === 1 && typeof parts[0] === 'string' ? parts[0] : parts;
}
const plain = (html) => unesc(String(html).replace(/<[^>]+>/g, '')).trim();
export function toRich(view) {
  const lines = String(view.text || '').split('\n');
  const blocks = [{ type: 'heading', size: 2, text: plain(lines[0]) || ' ' }];
  for (const p of lines.slice(1).join('\n').split(/\n+/).map((x) => x.trim()).filter(Boolean)) blocks.push({ type: 'paragraph', text: richText(p) });
  for (const row of view.reply_markup?.inline_keyboard || []) {
    for (let i = 0; i < row.length; i += 8) {
      blocks.push({ type: 'buttons', buttons: row.slice(i, i + 8).map((b) => {
        const out = { text: b.text };
        if (b.style) out.style = b.style;
        for (const k of ['callback_data', 'web_app', 'url', 'copy_text', 'login_url']) if (b[k] !== undefined) out[k] = b[k];
        if (b.callback_data === 'nop' && /^[·\s]*$/.test(b.text)) out.disabled = true;
        return out;
      }) });
    }
  }
  return { blocks };
}
const richOn = (s) => s?.bot_rich !== false && Date.now() - richBroken > 600000;
function refused(r, what) {
  richBroken = Date.now();
  console.error(`rich ${what} refused: ${r?.description || 'no reply'}`);
}
export async function sendView(C, chat_id, view, s) {
  if (richOn(s)) {
    const r = await C.tg('sendRichMessage', { chat_id, rich_message: toRich(view) });
    if (r?.ok !== false) return r;
    refused(r, 'send');
  }
  return C.tg('sendMessage', { chat_id, parse_mode: 'HTML', disable_web_page_preview: true, text: view.text, reply_markup: view.reply_markup });
}
// Edit in place. Works whether the old message was rich or plain.
export async function editView(C, chat_id, message_id, view, s, wasRich) {
  if (richOn(s) && wasRich !== false) {
    const r = await C.tg('editMessageText', { chat_id, message_id, rich_message: toRich(view) });
    if (r?.ok !== false || /not modified/i.test(r?.description || '')) return r;
    refused(r, 'edit');
  }
  const r = await C.tg('editMessageText', { chat_id, message_id, parse_mode: 'HTML', text: view.text, reply_markup: view.reply_markup || { inline_keyboard: [] } });
  if (r?.ok === false && !/not modified/i.test(r?.description || '')) return C.tg('sendMessage', { chat_id, parse_mode: 'HTML', text: view.text, reply_markup: view.reply_markup });
  return r;
}
export const isRichMessage = (msg) => Boolean(msg?.rich_message);
