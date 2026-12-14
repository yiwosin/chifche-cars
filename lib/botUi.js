// Bot look and feel: a welcome card with big coloured buttons, and paginated pickers ( <  2/5  > )
// used for choosing a city, a make, a model, a year or an area in the chat.
// Button colours use Telegram's `style` field (Bot API 9.4): primary = blue, success = green, danger = red.
// Older Telegram apps show normal buttons.
import { MODEL_ROWS, parseExtraModels } from './carModels.js';
import { amCall, amButton } from './botAm.js';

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
    // The language switch is always on the card, written in the OTHER language so it's easy to spot.
    [me.lang === 'am' ? btn('🌐 Switch to English', 'lng:en') : btn('🌐 ወደ አማርኛ ቀይር', 'lng:am')],
  ];
  if (app) rows.unshift([webBtn('🚗 Open Mekina360', appUrl, 'primary')]);
  const name = String(me.name || '').split(' ')[0];
  const fmt = (n) => Number(n).toLocaleString('en-US');
  const text = `🚗 <b>${name ? `Selam ${C.esc(name)}, welcome` : 'Welcome'} to Mekina360</b>\nBuy, sell and rent cars in Ethiopia. Every listing is reviewed before it goes live.\n\n🟢 ${fmt(sale)} cars for sale · ${fmt(rent)} for rent${me.home_city && me.home_city !== '-' ? `\n📍 ${C.esc(me.home_city)}` : ''}`;
  return { text, reply_markup: { inline_keyboard: rows } };
}

// ---------- rich messages: buttons INSIDE the message (Bot API 10.3) ----------
// Everything the bot sends to a person goes through richTransport(), which turns
//   sendMessage / sendPhoto / editMessageText / editMessageCaption / editMessageReplyMarkup
// into rich messages: the first bold line becomes a heading, the rest paragraphs, a photo becomes a
// photo block, and every button row becomes a "buttons" block inside the message.
// Bottom-keyboard buttons (Cancel, Skip, Done with photos…) become in-message buttons whose tap is
// replayed as if the person had typed the text ("tx:" callbacks). Buttons Telegram only allows on the
// bottom keyboard (share phone number) keep the old style. Channels and groups are never touched.
// If Telegram refuses a rich message the original call goes out unchanged.
const unesc = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const TAGS = { b: 'bold', strong: 'bold', i: 'italic', em: 'italic', u: 'underline', s: 'strikethrough', code: 'code' };
export function richText(html) {
  const out = [];
  const re = /<(b|strong|i|em|u|s|code)>([\s\S]*?)<\/\1>|<a href="([^"]+)">([\s\S]*?)<\/a>/g;
  let last = 0; let m;
  const strip = (x) => unesc(x.replace(/<[^>]+>/g, ''));
  while ((m = re.exec(html))) {
    if (m.index > last) out.push(strip(html.slice(last, m.index)));
    if (m[1]) out.push({ type: TAGS[m[1]], text: strip(m[2]) });
    else out.push({ type: 'url', text: strip(m[4]), url: unesc(m[3]) });
    last = re.lastIndex;
  }
  if (last < html.length) out.push(strip(html.slice(last)));
  const parts = out.filter((x) => (typeof x === 'string' ? x.length : x.text.length));
  if (!parts.length) return ' ';
  return parts.length === 1 && typeof parts[0] === 'string' ? parts[0] : parts;
}
const plain = (html) => unesc(String(html).replace(/<[^>]+>/g, '')).trim();
const HEAD_RE = /^\s*(?:[^\s<]{1,4}\s+)?<b>[^<]{1,120}<\/b>\s*$/;

export function textBlocks(text) {
  const lines = String(text || '').split('\n');
  const blocks = [];
  let rest = lines;
  if (HEAD_RE.test(lines[0])) { blocks.push({ type: 'heading', size: 2, text: plain(lines[0]) }); rest = lines.slice(1); }
  for (const p of rest.join('\n').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)) {
    // keep single line breaks inside a paragraph as separate paragraphs (Telegram has no <br> block)
    for (const line of p.split('\n').map((x) => x.trim()).filter(Boolean)) blocks.push({ type: 'paragraph', text: richText(line) });
  }
  return blocks;
}
const BTN_KEYS = ['callback_data', 'web_app', 'url', 'copy_text', 'login_url', 'switch_inline_query', 'switch_inline_query_current_chat', 'switch_inline_query_chosen_chat'];
export function buttonBlocks(rows = []) {
  const blocks = [];
  for (const row of rows) {
    for (let i = 0; i < row.length; i += 8) {
      const buttons = row.slice(i, i + 8).map((b) => {
        const out = { text: b.text };
        if (b.style) out.style = b.style;
        for (const k of BTN_KEYS) if (b[k] !== undefined) out[k] = b[k];
        if (b.callback_data === 'nop' && /^[·\s]*$/.test(b.text)) out.disabled = true;
        return out;
      });
      if (buttons.length) blocks.push({ type: 'buttons', buttons });
    }
  }
  return blocks;
}
// Reply keyboard → in-message rows. null = must stay a bottom keyboard (phone, location, app buttons).
export function inlineRows(markup) {
  if (!markup) return [];
  if (markup.inline_keyboard) return markup.inline_keyboard;
  if (markup.keyboard) {
    const flat = markup.keyboard.flat();
    if (flat.some((b) => typeof b === 'object' && (b.request_contact || b.request_location || b.web_app || b.request_users || b.request_chat || b.request_poll))) return null;
    const rows = markup.keyboard.map((r) => r.map((b) => {
      const t = typeof b === 'string' ? b : b.text;
      const data = `tx:${t}`;
      return Buffer.byteLength(data) <= 64 ? { text: t, callback_data: data, ...(/Cancel/.test(t) ? { style: 'danger' } : /Done|✅/.test(t) ? { style: 'success' } : {}) } : null;
    }).filter(Boolean));
    return rows.some((r) => !r.length) ? null : rows;
  }
  return []; // remove_keyboard / force_reply
}
export const photoBlock = (media) => ({ type: 'photo', photo: { type: 'photo', media } });
export function toRich(view) {
  return { blocks: [...(view.photo ? [photoBlock(view.photo)] : []), ...textBlocks(view.text), ...buttonBlocks(view.reply_markup?.inline_keyboard)] };
}
// A rich message we received (callback's message) back into input blocks, without its buttons.
function keptBlocks(rm, { text = true } = {}) {
  const out = [];
  for (const b of rm?.blocks || []) {
    if (b.type === 'buttons') continue;
    if (b.type === 'photo') {
      const sizes = Array.isArray(b.photo) ? b.photo : b.photo?.sizes || (b.photo ? [b.photo] : []);
      const id = sizes[sizes.length - 1]?.file_id;
      if (id) out.push(photoBlock(id));
      continue;
    }
    if (text && (b.type === 'heading' || b.type === 'paragraph')) out.push({ type: b.type, text: b.text, ...(b.size ? { size: b.size } : {}) });
  }
  return out;
}
const isPerson = (id) => /^\d+$/.test(String(id ?? '')); // users have positive ids; channels/groups are negative or @names
const fine = (r) => r?.ok !== false || /not modified/i.test(r?.description || '');
let richBroken = 0; // set when Telegram says the method doesn't exist; retried after 10 minutes

// lang(chat_id) → 'am' | 'en' (may be async); answerLang() → the language of the person tapping a button.
export function richTransport(rawTg, { enabled = () => true, message = () => null, log = console.error, lang = () => 'en', answerLang = () => 'en' } = {}) {
  const on = () => enabled() && Date.now() - richBroken > 600000;
  const refused = (r, method) => {
    if (/not found|unknown method|no such method/i.test(r?.description || '')) richBroken = Date.now();
    log(`rich ${method} refused: ${r?.description || 'no reply'}`);
  };
  const sendRich = async (method, body, blocks, keepMarkup) => {
    const payload = { chat_id: body.chat_id, rich_message: { blocks } };
    for (const k of ['disable_notification', 'protect_content', 'reply_parameters', 'message_thread_id']) if (body[k] !== undefined) payload[k] = body[k];
    if (body.reply_to_message_id) payload.reply_parameters = { message_id: body.reply_to_message_id, allow_sending_without_reply: true };
    if (keepMarkup) payload.reply_markup = keepMarkup;
    const r = await rawTg('sendRichMessage', payload);
    if (fine(r)) return r;
    refused(r, method);
    return rawTg(method, body);
  };
  return async function tg(method, body = {}) {
    if (method === 'answerCallbackQuery') return rawTg(method, body.text && (await answerLang()) === 'am' ? amCall(method, body) : body);
    const am = isPerson(body.chat_id) && !body.inline_message_id && (await lang(body.chat_id)) === 'am';
    if (am) body = amCall(method, body);
    if (!on() || !isPerson(body.chat_id) || body.inline_message_id) return rawTg(method, body);
    if (method === 'sendMessage' || method === 'sendPhoto') {
      let rows = inlineRows(body.reply_markup);
      if (rows === null) return rawTg(method, body);
      if (am && body.reply_markup?.keyboard) rows = rows.map((r) => r.map((b) => ({ ...b, text: amButton(b.text) })));
      const text = method === 'sendPhoto' ? body.caption || '' : body.text || '';
      const blocks = [...(method === 'sendPhoto' ? [photoBlock(body.photo)] : []), ...textBlocks(text), ...buttonBlocks(rows)];
      if (!blocks.length) return rawTg(method, body);
      // A bottom keyboard turned into in-message buttons is also removed from the bottom.
      return sendRich(method, body, blocks, body.reply_markup?.keyboard || body.reply_markup?.remove_keyboard ? { remove_keyboard: true } : undefined);
    }
    if (method === 'editMessageText' || method === 'editMessageCaption' || method === 'editMessageReplyMarkup') {
      const msg = message();
      const same = msg && msg.message_id === body.message_id && String(msg.chat?.id) === String(body.chat_id);
      const wasRich = same && Boolean(msg.rich_message);
      if (same && !wasRich && (msg.text !== undefined || msg.caption !== undefined)) return rawTg(method, body); // an old plain message
      const rows = body.reply_markup?.inline_keyboard || [];
      let blocks;
      if (method === 'editMessageText') blocks = [...textBlocks(body.text), ...buttonBlocks(rows)];
      else if (!wasRich) return rawTg(method, body);
      else if (method === 'editMessageCaption') blocks = [...keptBlocks(msg.rich_message, { text: false }), ...textBlocks(body.caption), ...buttonBlocks(rows)];
      else blocks = [...keptBlocks(msg.rich_message), ...buttonBlocks(rows)];
      const r = await rawTg('editMessageText', { chat_id: body.chat_id, message_id: body.message_id, rich_message: { blocks } });
      if (fine(r)) return r;
      refused(r, method);
      const r2 = await rawTg(method, body);
      // Could not edit a rich message the old way either: send the new state as a fresh message.
      if (!fine(r2) && wasRich && method !== 'editMessageReplyMarkup') return tg('sendMessage', { chat_id: body.chat_id, parse_mode: 'HTML', text: method === 'editMessageCaption' ? body.caption : body.text, reply_markup: body.reply_markup });
      return r2;
    }
    return rawTg(method, body);
  };
}

// Helpers used by the bot code: they send plain calls, richTransport makes them rich.
export const sendView = (C, chat_id, view) => C.tg('sendMessage', { chat_id, parse_mode: 'HTML', disable_web_page_preview: true, text: view.text, reply_markup: view.reply_markup });
export const editView = (C, chat_id, message_id, view) => C.tg('editMessageText', { chat_id, message_id, parse_mode: 'HTML', disable_web_page_preview: true, text: view.text, reply_markup: view.reply_markup || { inline_keyboard: [] } });

// First /start (and /language): choose the language. Written in both languages on purpose.
export const languageCard = () => ({
  text: '🌐 <b>ቋንቋ ይምረጡ · Choose language</b>\nበማንኛውም ጊዜ በ🌐 ቁልፍ ወይም /language መቀየር ይችላሉ።\nYou can change it any time with the 🌐 button or /language.',
  reply_markup: { inline_keyboard: [[btn('🇪🇹 አማርኛ', 'lng:am', 'primary')], [btn('🇬🇧 English', 'lng:en', 'primary')]] },
});
