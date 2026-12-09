// Chifche Cars API: one Vercel function serves every /api/* route (see vercel.json).
import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import { handleBot } from '../lib/bot.js';
import { watermark } from '../lib/watermark.js';
import { WEIGHTS, buildProfile, rankForYou, rankSimilar } from '../lib/recommend.js';
import {
  TRANSMISSIONS, FUELS, DRIVES, DUTY, LIBRE, ACCIDENTS, SERVICE, BODY_TYPES, DEFAULT_MAKES, DEFAULT_PLATE_REGIONS,
  isPartsCategory, isTwoOrThreeWheeler, bodyForCategory, carName, specLine, place, km, transLabel, fuelLabel, mileageBand, MILEAGE_BANDS, yearBand, yearBandLabel,
} from '../lib/cars.js';

const env = process.env;
const sb = createClient(env.SUPABASE_URL || 'http://localhost', env.SUPABASE_SERVICE_KEY || 'missing', { auth: { persistSession: false } });
const APP_URL = (env.APP_URL || '').replace(/\/+$/, '');
const DEFAULTS = {
  categories: ['Sedans', 'SUVs', 'Pickups', 'Hatchbacks', 'Minibuses & vans', 'Trucks', 'Motorcycles', 'Bajaj/three-wheelers', 'Electric', 'Parts & accessories'],
  makes: DEFAULT_MAKES,
  plate_regions: DEFAULT_PLATE_REGIONS,
  rules: "Check that the libre (ownership booklet) and the plate match the car and the seller's ID.\nTest drive with the seller present.\nHave a mechanic inspect the car before you pay.\nNever pay a deposit to someone you don't know.\nMeet in a public place or at the Chifche inspection point.\nSee something suspicious? Tap Report.",
  announcement: '',
  channel_enabled: true,
  auto_approve_verified: false,
  min_photos: 4,
  max_photos: 15,
  daily_limit: 10,
  inspection_info: 'Bring the car to the Chifche inspection point at the scheduled time, with the libre. Our mechanic checks the engine, gearbox, brakes, suspension, body and papers, and passed cars get the Inspected by Chifche badge.',
  support_username: '',
  watermark: true,
  watermark_position: 'bottom-right',
  watermark_size: 30,
  channel_link: 'app',
  post_style: 'fun',
  bot_mode: 'app',
  post_templates: {},
  require_phone: true,
  require_channel: true,
  channel_join_url: '',
  join_message: 'Join the Chifche Cars channel to keep using the marketplace. New cars, price drops and hot deals are posted there first.',
  comments_enabled: true,
  forum_enabled: true,
  personalized_feed: true,
  forum_topics: ['Buying advice', 'Maintenance & repairs', 'Prices & market', 'Papers, duty & libre', 'Mechanics & garages', 'Electric & hybrid', 'Show your ride', 'Off topic'],
};
const SETTING_TYPES = {
  categories: 'list', makes: 'list', plate_regions: 'list', rules: 'text', announcement: 'text', channel_enabled: 'bool', auto_approve_verified: 'bool',
  min_photos: 'int', max_photos: 'int', daily_limit: 'int', inspection_info: 'text', support_username: 'text',
  watermark: 'bool', watermark_position: 'text', watermark_size: 'int', channel_link: 'text',
  require_phone: 'bool', require_channel: 'bool', channel_join_url: 'text', join_message: 'text', post_style: 'text', bot_mode: 'text', post_templates: 'json',
  comments_enabled: 'bool', forum_enabled: 'bool', forum_topics: 'list', personalized_feed: 'bool',
};
const WM_POSITIONS = ['bottom-right', 'bottom-left', 'center'];

// ---------- helpers ----------
const fail = (status, message) => { const e = new Error(message); e.status = status; throw e; };
const run = async (p) => { const { data, error } = await p; if (error) throw error; return data; };
const cnt = async (p) => { const { count, error } = await p; if (error) throw error; return count || 0; };
const now = () => new Date().toISOString();
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();
const prefixes = (t) => Array.from({ length: Math.max(0, t.length - 2) }, (_, i) => t.slice(0, i + 3));
const clean = (s) => String(s ?? '').replace(/[%,()*\\:."'`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const birr = (n) => `${Number(n).toLocaleString('en-US')} birr`;
const photoBase = () => `${env.SUPABASE_URL}/storage/v1/object/public/photos/`;
// Bot details come from Telegram itself (getMe), so a typo or "@" in BOT_USERNAME can't break links,
// and we know whether the bot has a main Mini App.
let botLoaded = false;
let botName = String(env.BOT_USERNAME || '').trim().replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '');
let hasMainApp = false;
async function loadBotName() {
  const r = await tg('getMe', {});
  if (r.ok && r.result?.username) { botName = r.result.username; hasMainApp = !!r.result.has_main_web_app; }
  return botName;
}
// APP_SHORT_NAME may be pasted as the short name, "/name" or the full t.me link; keep just the name.
function appShortName() {
  let v = String(env.APP_SHORT_NAME || '').trim();
  const m = v.match(/t\.me\/[^/\s]+\/([^/?#\s]+)/);
  if (m) v = m[1];
  return v.replace(/^\/+|\/+$/g, '').split(/[?#\s]/)[0];
}
// Which kind of link opens a listing:
//  - a Mini App made with /newapp (APP_SHORT_NAME): t.me/bot/name?startapp=L123
//  - the bot's main Mini App (detected automatically): t.me/bot?startapp=L123
//  - no Mini App, or MINI_APP_LINKS=bot: t.me/bot?start=L123, answered by the bot in the chat
let linkPref = DEFAULTS.channel_link;
function linkMode() {
  const forced = String(env.MINI_APP_LINKS || '').trim().toLowerCase();
  if (forced === 'bot' || linkPref === 'bot') return 'bot';
  if (appShortName()) return 'short';
  if (forced === 'main' || hasMainApp) return 'main';
  return 'bot';
}
const deepLink = (param) => {
  const mode = linkMode();
  if (mode === 'short') return `https://t.me/${botName}/${appShortName()}?startapp=${param}`;
  if (mode === 'main') return `https://t.me/${botName}?startapp=${param}`;
  return `https://t.me/${botName}?start=${param}`;
};
const pct = (arr, p) => arr[Math.min(arr.length - 1, Math.max(0, Math.round((arr.length - 1) * p)))];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function tg(method, body) { return tgCall(method, body); }
const tgCall = (method, body) => fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
}).then((r) => r.json()).catch(() => ({ ok: false }));

// Every notification carries a button into the Mini App (to the item, or the app's home).
const notify = (chat_id, text, open) => tg('sendMessage', {
  chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true,
  ...(APP_URL && { reply_markup: { inline_keyboard: [[{ text: open ? '👀 Open in Chifche Cars' : '🚗 Open Chifche Cars', web_app: { url: open ? `${APP_URL}/?open=${open}` : APP_URL } }]] } }),
});

async function notifyAdmins(text, open) {
  const admins = await run(sb.from('users').select('id').eq('is_admin', true).eq('banned', false));
  await Promise.all(admins.map((a) => notify(a.id, text, open)));
}

async function settings() {
  const rows = await run(sb.from('settings').select('*'));
  const s = { ...DEFAULTS };
  rows.forEach((r) => { if (r.key in DEFAULTS) s[r.key] = r.value; });
  linkPref = s.channel_link;
  return s;
}

const logAction = (me, action, target, detail = '') =>
  run(sb.from('admin_log').insert({ admin_id: me.id, action, target: String(target), detail: String(detail).slice(0, 500) }));

// ---------- auth: verify Telegram Mini App initData ----------
// Checks data signed by Telegram for this bot (Mini App login data, or a shared contact).
function verifySigned(raw, maxAgeSec) {
  const p = new URLSearchParams(raw || '');
  const hash = p.get('hash') || '';
  p.delete('hash');
  const str = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const key = crypto.createHmac('sha256', 'WebAppData').update(env.BOT_TOKEN).digest();
  const calc = crypto.createHmac('sha256', key).update(str).digest('hex');
  if (hash.length !== calc.length || !crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(calc))) fail(401, 'auth');
  if (Date.now() / 1000 - Number(p.get('auth_date')) > maxAgeSec) fail(401, 'auth_expired');
  return p;
}

async function auth(req) {
  if (!env.BOT_TOKEN) fail(500, 'BOT_TOKEN missing');
  const p = verifySigned(req.headers['x-init-data'], 7 * 86400);
  const u = JSON.parse(p.get('user') || '{}');
  if (!u.id) fail(401, 'auth');
  const me = await upsertUser(u);
  if (me.banned) fail(403, 'banned');
  return me;
}

async function upsertUser(u, extra = {}) {
  const boot = (env.ADMIN_USERNAMES || '').toLowerCase().split(',').map((s) => s.trim().replace(/^@/, '')).filter(Boolean);
  // A new visit starts after 30 minutes away; the join-the-channel check starts from the second visit.
  const prev = await run(sb.from('users').select('visits,last_seen').eq('id', u.id).maybeSingle());
  const visits = !prev ? 1 : (prev.visits || 0) + (Date.now() - new Date(prev.last_seen) > 30 * 60e3 ? 1 : 0);
  const row = { id: u.id, username: u.username || null, name: [u.first_name, u.last_name].filter(Boolean).join(' ') || 'User', last_seen: now(), visits: Math.max(1, visits), ...extra };
  if (u.username && boot.includes(u.username.toLowerCase())) row.is_admin = true;
  const [me] = await run(sb.from('users').upsert(row).select());
  return me;
}

// ---------- join-the-channel check ----------
// From a user's second visit, the app and the bot ask them to join the channel first.
// Admins are never blocked. If Telegram can't be reached, people are let through.
function channelJoinUrl(s) {
  if (s.channel_join_url) return s.channel_join_url;
  const c = String(env.CHANNEL_ID || '').trim();
  return c.startsWith('@') ? `https://t.me/${c.slice(1)}` : '';
}
async function channelGate(me, s, force = false) {
  if (!s.require_channel || me.is_admin || !env.CHANNEL_ID || (me.visits || 1) < 2) return null;
  if (!force && me.channel_ok_at && Date.now() - new Date(me.channel_ok_at) < 12 * 3600e3) return null;
  const r = await tg('getChatMember', { chat_id: env.CHANNEL_ID, user_id: me.id });
  if (!r.ok) { console.error('getChatMember failed', r.description); return null; }
  const st = r.result?.status;
  const member = ['creator', 'administrator', 'member'].includes(st) || (st === 'restricted' && r.result.is_member);
  if (member) { await run(sb.from('users').update({ channel_ok_at: now() }).eq('id', me.id)); return null; }
  if (me.channel_ok_at) await run(sb.from('users').update({ channel_ok_at: null }).eq('id', me.id));
  return { join_url: channelJoinUrl(s), text: s.join_message };
}

// ---------- channel sync ----------
// ---------- phone registration ----------
// The Mini App's "Share phone number" returns a contact signed by Telegram; we check the signature
// and that it is the user's own number. The same contact also reaches the bot, which saves it too.
async function saveContact(me, body) {
  if (body.response) {
    const p = verifySigned(body.response, 3600);
    const c = JSON.parse(p.get('contact') || '{}');
    if (Number(c.user_id) !== Number(me.id) || !c.phone_number) fail(400, 'not_own_number');
    const phone = String(c.phone_number).startsWith('+') ? c.phone_number : `+${c.phone_number}`;
    await run(sb.from('users').update({ phone }).eq('id', me.id));
    return { has_phone: true };
  }
  const u = await run(sb.from('users').select('phone').eq('id', me.id).single());
  return { has_phone: !!u.phone };
}

// ---------- broadcasts ----------
// Buttons either open the Mini App at a place (home, market, sell, wanted, offers, a listing) or a web link.
const BROADCAST_TARGETS = { app: '', market: 'M', sell: 'S', wanted: 'W', offers: 'O', forum: 'F' };
function broadcastMessage(B) {
  const text = String(B.text || '').trim();
  const photo = B.photo ? String(B.photo) : null;
  if (photo && !photo.startsWith(`${photoBase()}broadcast/`)) fail(400, 'image');
  if (!text && !photo) fail(400, 'empty');
  if (text.length > (photo ? 1024 : 3500)) fail(400, photo ? 'caption_too_long' : 'text_too_long');
  const buttons = (Array.isArray(B.buttons) ? B.buttons : []).slice(0, 6).map((b) => {
    const label = String(b.text || '').trim().slice(0, 40);
    if (!label) fail(400, 'button_label');
    if (b.action === 'url') {
      const url = String(b.value || '').trim();
      if (!/^https:\/\/\S+$/.test(url)) fail(400, 'button_url');
      return { text: label, url };
    }
    if (b.action === 'listing') {
      const id = parseInt(b.value, 10);
      if (!(id > 0)) fail(400, 'button_listing');
      return { text: label, web_app: { url: `${APP_URL}/?open=L${id}` } };
    }
    if (!(b.action in BROADCAST_TARGETS)) fail(400, 'button_action');
    const open = BROADCAST_TARGETS[b.action];
    return { text: label, web_app: { url: open ? `${APP_URL}/?open=${open}` : APP_URL } };
  });
  if (buttons.some((b) => b.web_app) && !APP_URL) fail(400, 'app_url_missing');
  return { text, photo, buttons };
}
function sendBroadcast(chat_id, { text, photo, buttons }) {
  const reply_markup = buttons.length ? { inline_keyboard: buttons.map((b) => [b]) } : undefined;
  if (photo) return tg('sendPhoto', { chat_id, photo, caption: text || undefined, parse_mode: 'HTML', reply_markup });
  return tg('sendMessage', { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup });
}

// ---------- channel posts ----------
// "fun" posts: make/model/year headline, badges, a deal rating against the price guide, key specs,
// seller levels and hashtags. "simple" posts: the short version. Admins choose in Settings > Channel posts.
const CAT_EMOJI = [[/suv|4x4/i, '🚙'], [/pickup|truck/i, '🛻'], [/minibus|van|bus/i, '🚐'], [/motorcycle|motorbike/i, '🏍'], [/bajaj|three|tuk/i, '🛺'],
  [/electric/i, '⚡'], [/part|accessor/i, '🔧']];
const catEmoji = (c) => (CAT_EMOJI.find(([re]) => re.test(c || '')) || [null, '🚗'])[1];
const hashtag = (t) => {
  const h = String(t || '').replace(/&/g, ' and ').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');
  return h.length >= 2 && !/^\d+$/.test(h) ? `#${h}` : '';
};
const tidy = (lines) => lines.filter((x) => x !== null && x !== false && x !== undefined).join('\n').replace(/\n{3,}/g, '\n\n').trim();
function sellerLevel(sold) {
  if (sold >= 15) return '🥇 Top seller';
  if (sold >= 5) return '🥈 Trusted seller';
  if (sold >= 1) return '🚗 Rising seller';
  return '🌱 New seller';
}
// The guide range to compare a price against: real sales of this make/model/year first, then the admin guide.
function guideRange(guide) {
  const g = guide?.band || guide?.sold;
  if (g) return { low: g.low, high: g.high, median: g.median };
  const e = guide?.entries?.[0];
  return e ? { low: e.low, high: e.high, median: Math.round((e.low + e.high) / 2) } : null;
}
function dealRating(price, guide) {
  const r = guideRange(guide);
  if (!r) return null;
  const pctOff = Math.round(((r.median - price) / r.median) * 100);
  const range = `usual ${Number(r.low).toLocaleString('en-US')}–${birr(r.high)}`;
  if (price < r.low && pctOff >= 12) return `🔥 <b>Hot deal</b>: ${pctOff}% below the usual price (${range})`;
  if (price < r.low || pctOff >= 5) return `👍 <b>Good price</b>: below the usual price (${range})`;
  if (price <= r.high) return `✔️ <b>Fair price</b> (${range})`;
  return `💎 <b>Premium price</b> (${range})`;
}
const headline = (l) => (isPartsCategory(l.category) ? l.title : carName(l) || l.title);
// Shown under the headline when the seller wrote a title that says more than "2015 Toyota Vitz".
const subTitle = (l) => (!isPartsCategory(l.category) && l.title && l.title.toLowerCase() !== carName(l).toLowerCase() ? l.title : null);
const PAPERS = { yes: '📄 Libre in the seller’s name', not_in_name: '📄 Libre not in the seller’s name', no: '📄 No libre' };
const ACCIDENT_LINE = { none: '🛡 No accidents', minor: '🩹 Minor accident, repaired', major: '⚠️ Major accident' };

async function postData(l) {
  const [seller, stats, guide] = await Promise.all([
    run(sb.from('users').select('name,verified').eq('id', l.seller_id).maybeSingle()),
    sellerStats(l.seller_id),
    guideFor(l),
  ]);
  return { seller: seller || {}, stats, guide };
}

async function caption(l, sold, s) {
  const st = s || await settings();
  if (sold) {
    const days = l.approved_at ? Math.max(1, Math.round((new Date(l.sold_at || Date.now()) - new Date(l.approved_at)) / 864e5)) : null;
    if (st.post_style === 'simple') return `❌ SOLD: <s>${esc(headline(l))}</s>`;
    return [
      `✅ <b>SOLD${days ? ` in ${days} day${days === 1 ? '' : 's'}` : ''}!</b>`,
      `<s>${esc(headline(l))}</s>`,
      '',
      '🎉 Another car found a new driver.',
      'Selling yours? Tap below to list it in two minutes.',
    ].join('\n');
  }
  const specs = isPartsCategory(l.category) ? '' : specLine(l);
  const where = place(l);
  if (st.post_style === 'simple') {
    return tidy([`${catEmoji(l.category)} <b>${esc(headline(l))}</b>`, `💰 ${birr(l.price)} (${priceTerms(l)})`, specs && `⚙️ ${esc(specs)}`, where && `📍 ${esc(where)}`, l.tested && '✅ Inspected by Chifche',
      '', l.descr ? esc(l.descr).slice(0, 600) : null, '', '⚠️ Check the libre and get a mechanic inspection before you pay.']).slice(0, 1020);
  }
  const { seller, stats, guide } = await postData(l);
  const badges = [l.featured && '⭐ Featured', l.tested && '✅ Inspected by Chifche', seller.verified && '🛡 Verified seller', l.duty === 'paid' && '🧾 Duty paid'].filter(Boolean);
  const extras = [
    l.body_type, l.engine_size, l.drive === '4wd' ? '4WD' : null, l.color,
    l.owners ? `${l.owners} owner${l.owners === 1 ? '' : 's'}` : null, l.plate_region ? `Plate ${String(l.plate_region).split(' ')[0]}` : null,
  ].filter(Boolean).join(' · ');
  const tags = [hashtag(l.brand), hashtag(l.model), hashtag(l.category), hashtag(l.city || l.area)].filter(Boolean);
  const sub = subTitle(l);
  const head = [
    `${catEmoji(l.category)} <b>${esc(headline(l))}</b>`,
    sub ? `<i>${esc(sub)}</i>` : null,
    badges.length ? badges.join('  ') : null,
    '',
    `💰 <b>${birr(l.price)}</b>  ${l.negotiable === false ? '🔒 Fixed price' : '🤝 Negotiable'}`,
    dealRating(l.price, guide),
    '',
    specs ? `⚙️ ${esc(specs)}` : null,
    extras ? `🚘 ${esc(extras)}` : null,
    where ? `📍 ${esc(where)}` : null,
    l.duty === 'free' ? '🧾 Duty free (check the transfer rules)' : null,
    PAPERS[l.libre] || null,
    ACCIDENT_LINE[l.accident] || null,
    `📷 ${l.photos.length} photo${l.photos.length === 1 ? '' : 's'}${l.video_url ? '  🎬 video' : ''}`,
    l.tested && l.tested_note ? `🔧 <i>${esc(l.tested_note).slice(0, 160)}</i>` : null,
    '',
    `👤 ${esc(seller.name || 'Seller')}: ${sellerLevel(stats.sold)}${stats.sold ? `, ${stats.sold} sold` : ''}`,
  ].filter((x) => x !== null && x !== false);
  const tail = ['', l.negotiable === false ? '🛒 Fixed price: tap below to request it at this price.' : '⚡ Make an offer in the app: the seller sees it instantly.', '🛡 Check the libre, test drive, and get it inspected before you pay.', tags.length ? `\n${tags.join(' ')}` : null].filter((x) => x !== null);
  const room = 1000 - head.join('\n').length - tail.join('\n').length;
  const descr = l.descr && room > 60 ? ['', `📝 ${esc(l.descr.length > room - 10 ? `${l.descr.slice(0, room - 12).trim()}…` : l.descr)}`] : [];
  return tidy([...head, ...descr, ...tail]).slice(0, 1024);
}
const priceTerms = (l) => (l.negotiable === false ? 'fixed price' : 'negotiable');
const channelButton = (l) => ({ inline_keyboard: [
  [{ text: l.negotiable === false ? '🛒 View & buy' : '👀 View & make an offer', url: deepLink(`L${l.id}`) }],
  [{ text: '📤 Share', url: `https://t.me/share/url?url=${encodeURIComponent(deepLink(`L${l.id}`))}&text=${encodeURIComponent(`${headline(l)} · ${birr(l.price)} on Chifche Cars`)}` }],
] });
const soldButton = () => ({ inline_keyboard: [[{ text: '➕ Sell your car', url: `https://t.me/${botName}?start=sell` }]] });

async function publish(l, s) {
  if (!s.channel_enabled || !env.CHANNEL_ID || l.msg_id || !l.photos?.length) return null;
  const r = await tg('sendPhoto', { chat_id: env.CHANNEL_ID, photo: l.photos[0], caption: await caption(l, false, s), parse_mode: 'HTML', reply_markup: channelButton(l) });
  if (r.ok) await run(sb.from('listings').update({ msg_id: r.result.message_id }).eq('id', l.id));
  return r;
}
async function syncCaption(l, sold = false) {
  if (!l.msg_id || !env.CHANNEL_ID) return;
  const s = await settings();
  await tg('editMessageCaption', {
    chat_id: env.CHANNEL_ID, message_id: l.msg_id, caption: await caption(l, sold, s), parse_mode: 'HTML',
    reply_markup: sold ? (s.post_style === 'simple' ? { inline_keyboard: [] } : soldButton()) : channelButton(l),
  });
}
async function unpublish(l) {
  if (!l.msg_id) return;
  if (env.CHANNEL_ID) {
    const r = await tg('deleteMessage', { chat_id: env.CHANNEL_ID, message_id: l.msg_id });
    // Telegram only lets bots delete posts younger than 48 hours; older posts are marked instead.
    if (!r.ok) await tg('editMessageCaption', { chat_id: env.CHANNEL_ID, message_id: l.msg_id, caption: `❌ No longer available: <s>${esc(headline(l))}</s>`, parse_mode: 'HTML', reply_markup: { inline_keyboard: [] } });
  }
  await run(sb.from('listings').update({ msg_id: null }).eq('id', l.id));
}

// ---------- alerts ----------
const STOP = new Set(['looking', 'for', 'want', 'wanted', 'need', 'needed', 'a', 'an', 'the', 'used', 'good', 'any', 'buy', 'to', 'and', 'or', 'in', 'with']);
const tokens = (s) => String(s || '').toLowerCase().split(/[^a-z0-9ሀ-፿]+/).filter((t) => t.length >= 2 && !STOP.has(t));

// A wanted request matches when every detail the buyer gave fits: category, make, model, years, mileage, price
// and (if they only wrote words) most of their keywords.
function wantedMatches(w, l) {
  if (w.category && w.category !== l.category) return false;
  if (w.max_price && l.price > w.max_price) return false;
  const lc = (x) => String(x || '').toLowerCase().trim();
  if (w.make && lc(w.make) !== lc(l.brand)) return false;
  if (w.model && !lc(l.model).includes(lc(w.model)) && !lc(l.title).includes(lc(w.model))) return false;
  if (w.year_min && (!l.year || l.year < w.year_min)) return false;
  if (w.year_max && (!l.year || l.year > w.year_max)) return false;
  if (w.max_mileage && (l.mileage === null || l.mileage === undefined || l.mileage > w.max_mileage)) return false;
  const t = tokens(w.keywords || (w.make ? '' : w.title));
  if (!t.length) return !!(w.category || w.make || w.model);
  const hay = `${l.title} ${l.brand} ${l.model} ${l.year || ''} ${l.body_type || ''} ${l.fuel || ''} ${l.transmission || ''}`.toLowerCase();
  // Every keyword must match; with three or more, one may miss ("toyota vitz white" still finds a silver Vitz).
  return t.filter((x) => hay.includes(x)).length >= Math.max(1, t.length - (t.length >= 3 ? 1 : 0));
}

async function wantedAlerts(l) {
  const ws = await run(sb.from('wanted').select('*').eq('status', 'open').neq('user_id', l.seller_id).limit(2000));
  const seen = new Set();
  for (const w of ws.filter((x) => wantedMatches(x, l))) {
    if (seen.has(w.user_id)) continue;
    seen.add(w.user_id);
    const specs = specLine(l);
    await notify(w.user_id, `🔔 Match for your request “${esc(w.title)}”\n<b>${esc(headline(l))}</b> · ${birr(l.price)}${specs ? `\n⚙️ ${esc(specs)}` : ''}${place(l) ? `\n📍 ${esc(place(l))}` : ''}`, `L${l.id}`);
  }
}

async function approve(l, me, s) {
  const [row] = await run(sb.from('listings').update({ status: 'approved', reject_reason: null, approved_at: l.approved_at || now(), updated_at: now() }).eq('id', l.id).select());
  await publish(row, s);
  await notify(row.seller_id, `✅ Your listing “${esc(row.title)}” is live.`, `L${row.id}`);
  await wantedAlerts(row);
  if (me) await logAction(me, 'approve_listing', row.id, row.title);
  return row;
}

async function notifyNewListing(row) {
  const admins = await run(sb.from('users').select('id').eq('is_admin', true).eq('banned', false));
  const specs = specLine(row);
  const cap = `🆕 Waiting for review\n<b>${esc(row.title)}</b>\n💰 ${birr(row.price)} (${priceTerms(row)}) · ${esc(row.category)}${specs ? `\n⚙️ ${esc(specs)}` : ''}${place(row) ? `\n📍 ${esc(place(row))}` : ''}${row.descr ? `\n\n${esc(row.descr).slice(0, 400)}` : ''}`;
  const kb = { inline_keyboard: [
    [{ text: '✅ Approve', callback_data: `ap:${row.id}` }, { text: '❌ Reject', callback_data: `rj:${row.id}` }],
    ...(APP_URL ? [[{ text: 'Open in app', web_app: { url: `${APP_URL}/?open=L${row.id}` } }]] : []),
  ] };
  await Promise.all(admins.map((a) => tg('sendPhoto', { chat_id: a.id, photo: row.photos[0], caption: cap.slice(0, 1020), parse_mode: 'HTML', reply_markup: kb })));
}

async function createListing(me, B, s) {
  if (!me.phone) fail(400, 'phone');
  const v = validate(B, s, me.id, false);
  if (!me.username && !v.show_phone) fail(400, 'contact');
  const today = await cnt(sb.from('listings').select('id', { count: 'exact', head: true }).eq('seller_id', me.id).gte('created_at', ago(1)));
  if (today >= s.daily_limit) fail(429, 'daily_limit');
  const [row] = await run(sb.from('listings').insert({ ...v, seller_id: me.id }).select());
  if (s.auto_approve_verified && me.verified) { await approve(row, null, s); return { id: row.id, status: 'approved' }; }
  await notifyNewListing(row);
  return { id: row.id, status: 'pending' };
}

async function rejectListing(l, me, reasonIn) {
  const reason = String(reasonIn || '').trim().slice(0, 300) || 'Does not meet the listing rules.';
  await run(sb.from('listings').update({ status: 'rejected', reject_reason: reason, updated_at: now() }).eq('id', l.id));
  await unpublish(l);
  await notify(l.seller_id, `Your listing “${esc(l.title)}” was not approved.\nReason: ${esc(reason)}\nYou can edit it and resubmit.`, `L${l.id}`);
  await logAction(me, 'reject_listing', l.id, reason);
}

async function markSold(l, me, price) {
  if (l.status !== 'approved') fail(400, 'not_live');
  const sp = parseInt(price, 10);
  const [row] = await run(sb.from('listings').update({ status: 'sold', sold_at: now(), sold_price: sp > 0 ? sp : l.price, updated_at: now() }).eq('id', l.id).select());
  await syncCaption(row, true);
  const open = await run(sb.from('offers').update({ status: 'closed' }).eq('listing_id', l.id).in('status', ['pending', 'countered']).select('buyer_id'));
  for (const o of open) await notify(o.buyer_id, `“${esc(l.title)}” has been sold, so your offer was closed.`);
  if (l.seller_id !== me.id) await logAction(me, 'mark_sold', l.id, l.title);
}

async function removeListing(l, me) {
  await run(sb.from('listings').update({ status: 'removed', updated_at: now() }).eq('id', l.id));
  await unpublish(l);
  await run(sb.from('offers').update({ status: 'closed' }).eq('listing_id', l.id).in('status', ['pending', 'countered']));
  if (l.seller_id !== me.id) await logAction(me, 'remove_listing', l.id, l.title);
}

// ---------- validation ----------
const OPT = { transmission: TRANSMISSIONS, fuel: FUELS, drive: DRIVES, duty: DUTY, libre: LIBRE, accident: ACCIDENTS, service_history: SERVICE };
const MAX_PRICE = 2_000_000_000;
function validate(b, s, ownerId, partial, current = {}) {
  const out = {};
  const str = (k, max) => { if (b[k] !== undefined) out[k] = String(b[k] ?? '').trim().slice(0, max); };
  str('title', 80); str('brand', 40); str('model', 60); str('descr', 2000); str('area', 60); str('city', 40);
  str('engine_size', 20); str('color', 30); str('plate_region', 40);
  if (b.category !== undefined) { if (!s.categories.includes(b.category)) fail(400, 'invalid_category'); out.category = b.category; }
  if (b.price !== undefined) { const p = parseInt(b.price, 10); if (!(p > 0 && p < MAX_PRICE)) fail(400, 'invalid_price'); out.price = p; }
  const int = (k, min, max, code) => {
    if (b[k] === undefined) return;
    if (b[k] === '' || b[k] === null) { out[k] = null; return; }
    const v = parseInt(String(b[k]).replace(/[^\d]/g, ''), 10);
    if (!(v >= min && v <= max)) fail(400, code);
    out[k] = v;
  };
  int('year', 1950, new Date().getFullYear() + 1, 'invalid_year');
  int('mileage', 0, 3_000_000, 'invalid_mileage');
  int('owners', 0, 50, 'invalid_owners');
  for (const [k, list] of Object.entries(OPT)) {
    if (b[k] === undefined) continue;
    if (b[k] === '' || b[k] === null) { out[k] = null; continue; }
    if (!list.some(([v]) => v === b[k])) fail(400, `invalid_${k}`);
    out[k] = b[k];
  }
  if (b.body_type !== undefined) {
    if (b.body_type && !BODY_TYPES.includes(b.body_type)) fail(400, 'invalid_body_type');
    out.body_type = b.body_type || null;
  }
  if (b.video_url !== undefined) {
    const v = String(b.video_url || '').trim();
    if (v && !/^https:\/\/\S{4,300}$/.test(v)) fail(400, 'invalid_video');
    out.video_url = v || null;
  }
  if (b.show_phone !== undefined) out.show_phone = !!b.show_phone;
  if (b.negotiable !== undefined) out.negotiable = !!b.negotiable;
  if (b.photos !== undefined) {
    const bases = [].concat(ownerId).map((id) => `${photoBase()}${id}/`);
    const ph = (Array.isArray(b.photos) ? b.photos : []).filter((u) => typeof u === 'string' && bases.some((x) => u.startsWith(x))).slice(0, s.max_photos);
    const min = isPartsCategory(out.category ?? current.category) ? 1 : s.min_photos;
    if (ph.length < min) fail(400, 'photos');
    out.photos = ph;
  }
  // A vehicle needs its make, model, year, mileage, gearbox and fuel; parts and accessories only need a title.
  const m = { ...current, ...out };
  const vehicle = !isPartsCategory(m.category);
  if (vehicle) {
    if (!partial || ['brand', 'model', 'year', 'mileage', 'category'].some((k) => k in out)) {
      if (!m.brand) fail(400, 'missing_make');
      if (!m.model) fail(400, 'missing_model');
      if (!m.year) fail(400, 'missing_year');
      if (m.mileage === null || m.mileage === undefined) fail(400, 'missing_mileage');
    }
    if (!partial && !m.fuel) fail(400, 'missing_fuel');
    if (!partial && !m.transmission && !isTwoOrThreeWheeler(m.category)) fail(400, 'missing_transmission');
    if (!m.body_type && (!partial || 'category' in out)) out.body_type = bodyForCategory(m.category) || null;
    // The title defaults to "2015 Toyota Vitz"; sellers may write their own.
    if ((!partial && !out.title) || (partial && 'title' in out && !out.title)) out.title = carName(m).slice(0, 80);
  }
  if (out.title !== undefined && out.title.length < 3) fail(400, 'invalid_title');
  if (!partial) for (const k of ['title', 'category', 'price', 'photos']) if (out[k] === undefined) fail(400, `missing_${k}`);
  return out;
}

// ---------- shared reads ----------
const LSEL = '*, seller:users!listings_seller_id_fkey(id,name,username,verified)';
const OSEL = '*, listing:listings(id,title,price,photos,status), buyer:users!offers_buyer_id_fkey(id,name,username), seller:users!offers_seller_id_fkey(id,name,username)';

async function getListing(id) {
  const l = await run(sb.from('listings').select(LSEL).eq('id', id).maybeSingle());
  if (!l) fail(404, 'not_found');
  return l;
}
async function withFavs(rows, me) {
  if (!rows.length) return rows;
  const f = await run(sb.from('favs').select('listing_id').eq('user_id', me.id).in('listing_id', rows.map((r) => r.id)));
  const set = new Set(f.map((x) => x.listing_id));
  return rows.map((r) => ({ ...r, fav: set.has(r.id) }));
}

async function sellerStats(id) {
  const [active, sold, tested, resp] = await Promise.all([
    cnt(sb.from('listings').select('id', { count: 'exact', head: true }).eq('seller_id', id).eq('status', 'approved')),
    cnt(sb.from('listings').select('id', { count: 'exact', head: true }).eq('seller_id', id).eq('status', 'sold')),
    cnt(sb.from('listings').select('id', { count: 'exact', head: true }).eq('seller_id', id).eq('tested', true).in('status', ['approved', 'sold'])),
    run(sb.from('offers').select('created_at,responded_at').eq('seller_id', id).not('responded_at', 'is', null).order('created_at', { ascending: false }).limit(30)),
  ]);
  const hrs = resp.map((o) => (new Date(o.responded_at) - new Date(o.created_at)) / 36e5).sort((a, b) => a - b);
  return { active, sold, tested, response_hours: hrs.length >= 2 ? Math.round(pct(hrs, 0.5) * 10) / 10 : null };
}

// Price guide for a car: the admin guide entry for its make/model/years, prices from real sales of the same
// make and model within two years of it, and the same sales narrowed to its mileage band.
const priceStats = (prices) => { const p = [...prices].sort((x, y) => x - y); return { count: p.length, low: pct(p, 0.25), median: pct(p, 0.5), high: pct(p, 0.75) }; };
async function guideFor({ brand, model, category, year, mileage }) {
  const b = clean(brand), m = clean(model);
  const y = parseInt(year, 10) || null;
  const mi = mileage === '' || mileage === null || mileage === undefined ? null : parseInt(mileage, 10);
  let entries = [];
  if (b) {
    const rows = await run(sb.from('price_guide').select('*').ilike('brand', b).order('updated_at', { ascending: false }).limit(60));
    const lc = (x) => String(x || '').toLowerCase();
    entries = rows
      .filter((r) => !y || ((!r.year_from || y >= r.year_from) && (!r.year_to || y <= r.year_to)))
      .filter((r) => !r.model || (m && (lc(m).includes(lc(r.model)) || lc(r.model).includes(lc(m)))))
      // Most specific first: a model beats make-only, a year range beats any year, narrower ranges first.
      .sort((p, q) => (Number(!!q.model) - Number(!!p.model)) || (Number(!!q.year_from || !!q.year_to) - Number(!!p.year_from || !!p.year_to))
        || (((p.year_to || 2100) - (p.year_from || 1950)) - ((q.year_to || 2100) - (q.year_from || 1950))))
      .slice(0, 5);
  }
  let sold = null, band = null;
  if (b && m) {
    let q = sb.from('listings').select('sold_price,price,year,mileage').eq('status', 'sold').ilike('brand', b).ilike('model', `%${m}%`).gte('sold_at', ago(730));
    if (y) q = q.gte('year', y - 2).lte('year', y + 2);
    const rows = await run(q.limit(300));
    const price = (r) => r.sold_price || r.price;
    if (rows.length >= 2) sold = { ...priceStats(rows.map(price)), years: y ? `${y - 2}–${y + 2}` : null };
    const bi = mileageBand(mi);
    if (bi >= 0) {
      const inBand = rows.filter((r) => mileageBand(r.mileage) === bi);
      if (inBand.length >= 2) band = { ...priceStats(inBand.map(price)), label: MILEAGE_BANDS[bi][2] };
    }
  }
  return { entries, sold, band, category: category || null };
}

// Real sales grouped by make + model + 5-year band, each with a breakdown by mileage band.
async function soldGroups(q, cat) {
  let qb = sb.from('listings').select('brand,model,year,mileage,category,sold_price,price').eq('status', 'sold').neq('brand', '').neq('model', '').gte('sold_at', ago(730)).limit(3000);
  if (cat) qb = qb.eq('category', cat);
  const rows = await run(qb);
  const g = new Map();
  for (const r of rows) {
    const yb = yearBand(r.year);
    const k = `${r.brand.toLowerCase()}|${r.model.toLowerCase()}|${yb}`;
    if (!g.has(k)) g.set(k, { brand: r.brand, model: r.model, category: r.category, year_band: yb, years: yearBandLabel(yb), rows: [] });
    g.get(k).rows.push(r);
  }
  const t = tokens(q);
  return [...g.values()]
    .filter((x) => x.rows.length >= 2 && (!t.length || t.every((w) => `${x.brand} ${x.model} ${x.years}`.toLowerCase().includes(w))))
    .map(({ rows: rs, ...x }) => {
      const price = (r) => r.sold_price || r.price;
      const bands = MILEAGE_BANDS.map(([, , label], i) => {
        const inBand = rs.filter((r) => mileageBand(r.mileage) === i);
        return inBand.length ? { label, count: inBand.length, median: priceStats(inBand.map(price)).median } : null;
      }).filter(Boolean);
      return { ...x, ...priceStats(rs.map(price)), bands };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 150);
}

// ---------- community (comments and forum) ----------
const USEL = (fk) => `user:users!${fk}(id,name,username,verified,is_admin)`;
const CSEL = `*, ${USEL('comments_user_id_fkey')}`;
const FSEL = `*, ${USEL('forum_posts_user_id_fkey')}`;
const RSEL = `*, ${USEL('forum_replies_user_id_fkey')}`;
const FLAG_TABLES = { comment: 'comments', post: 'forum_posts', reply: 'forum_replies' };
function textBody(v, max) {
  const t = String(v ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (t.length < 2) fail(400, 'invalid_body');
  return t.slice(0, max);
}
// Simple anti-spam: at most `limit` rows from this user in the last `days`.
async function slowDown(table, me, limit, days) {
  if (me.is_admin) return;
  const n = await cnt(sb.from(table).select('id', { count: 'exact', head: true }).eq('user_id', me.id).gte('created_at', ago(days)));
  if (n >= limit) fail(429, 'slow_down');
}
async function syncReplies(postId, bump) {
  const reply_count = await cnt(sb.from('forum_replies').select('id', { count: 'exact', head: true }).eq('post_id', postId).eq('hidden', false));
  await run(sb.from('forum_posts').update({ reply_count, ...(bump && { bumped_at: now() }) }).eq('id', postId));
}

// ---------- personalisation ("For you", similar cars) ----------
// Logs a signal about what this person is interested in. Never blocks or breaks the request.
async function track(me, kind, listingId, q) {
  try {
    await sb.from('events').insert({ user_id: me.id, listing_id: listingId || null, kind, weight: WEIGHTS[kind] ?? 1, q: q ? String(q).slice(0, 80) : null });
  } catch { /* analytics only */ }
}
async function interestProfile(userId) {
  const { data } = await sb.from('events').select('kind,weight,q,created_at,listing_id,listing:listings(category,brand,model,price,year,body_type)')
    .eq('user_id', userId).gte('created_at', ago(90)).order('created_at', { ascending: false }).limit(600);
  return buildProfile(data || []);
}
async function similarListings(anchor, limit, exclude = []) {
  const [sameCat, sameBrand] = await Promise.all([
    run(sb.from('listings').select(LSEL).eq('status', 'approved').eq('category', anchor.category).neq('id', anchor.id).order('approved_at', { ascending: false }).limit(150)),
    anchor.brand ? run(sb.from('listings').select(LSEL).eq('status', 'approved').ilike('brand', clean(anchor.brand) || '-').neq('id', anchor.id).order('approved_at', { ascending: false }).limit(80)) : [],
  ]);
  const seen = new Set(exclude.map(Number));
  const pool = [...new Map([...sameCat, ...sameBrand].filter((l) => !seen.has(l.id)).map((l) => [l.id, l])).values()];
  return rankSimilar(anchor, pool).slice(0, limit).map(({ msg_id, ...r }) => r);
}

// ---------- routes ----------
async function route(req, seg, me) {
  const M = req.method, B = req.body || {}, Q = req.query || {};
  const is = (method, pattern) => {
    if (method !== M) return null;
    const p = pattern.split('/');
    if (p.length !== seg.length) return null;
    const params = {};
    for (let i = 0; i < p.length; i++) {
      if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(seg[i]);
      else if (p[i] !== seg[i]) return null;
    }
    return params;
  };
  let p;
  if (seg[0] === 'admin' && !me.is_admin) fail(403, 'admin');

  // ----- session -----
  if (is('GET', 'me')) {
    const s = await settings();
    const pending = await cnt(sb.from('offers').select('id', { count: 'exact', head: true }).eq('seller_id', me.id).eq('status', 'pending'));
    const countered = await cnt(sb.from('offers').select('id', { count: 'exact', head: true }).eq('buyer_id', me.id).eq('status', 'countered'));
    return {
      user: { id: me.id, name: me.name, username: me.username, verified: me.verified, is_admin: me.is_admin, has_phone: !!me.phone, created_at: me.created_at },
      settings: { categories: s.categories, makes: s.makes, plate_regions: s.plate_regions, rules: s.rules, announcement: s.announcement, min_photos: s.min_photos, max_photos: s.max_photos, inspection_info: s.inspection_info, support_username: s.support_username,
        comments_enabled: s.comments_enabled, forum_enabled: s.forum_enabled, forum_topics: s.forum_topics },
      bot: botName, offers_waiting: pending + countered,
    };
  }

  // ----- uploads -----
  if (is('POST', 'upload')) {
    const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(B.data || '');
    if (!m) fail(400, 'image');
    const raw = Buffer.from(m[2], 'base64');
    if (raw.length > 3_000_000) fail(400, 'too_large');
    const s = await settings();
    // Broadcast images (admins only) are resized but never watermarked.
    const forBroadcast = B.purpose === 'broadcast' && me.is_admin;
    const buf = await watermark(raw, { enabled: s.watermark && !forBroadcast, position: s.watermark_position, size: s.watermark_size }).catch(() => fail(400, 'image'));
    const path = `${forBroadcast ? 'broadcast' : me.id}/${crypto.randomUUID()}.jpg`;
    const { error } = await sb.storage.from('photos').upload(path, buf, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) throw error;
    return { url: photoBase() + path };
  }

  // ----- browse -----
  if (is('GET', 'listings')) {
    const page = Math.max(0, parseInt(Q.page || '0', 10));
    let q = Q.verified
      ? sb.from('listings').select('*, seller:users!listings_seller_id_fkey!inner(id,name,username,verified)').eq('seller.verified', true)
      : sb.from('listings').select(LSEL);
    if (Q.saved) {
      const f = await run(sb.from('favs').select('listing_id').eq('user_id', me.id));
      q = q.in('id', f.length ? f.map((x) => x.listing_id) : [0]).in('status', ['approved', 'sold']);
    } else q = q.eq('status', 'approved');
    const t = clean(Q.q);
    if (t) {
      // "toyota vitz 2015": every word must appear in the title, make, model or description.
      for (const w of t.split(' ').slice(0, 5)) q = /^\d{4}$/.test(w) ? q.or(`year.eq.${w},title.ilike.%${w}%`) : q.or(`title.ilike.%${w}%,brand.ilike.%${w}%,model.ilike.%${w}%,descr.ilike.%${w}%`);
    }
    const n = (v) => parseInt(String(v || '').replace(/[^\d]/g, ''), 10) || 0;
    if (Q.cat) q = q.eq('category', Q.cat);
    if (Q.make) q = q.ilike('brand', clean(Q.make));
    if (Q.model) q = q.ilike('model', `%${clean(Q.model)}%`);
    if (Q.year_min) q = q.gte('year', n(Q.year_min));
    if (Q.year_max) q = q.lte('year', n(Q.year_max));
    if (Q.min) q = q.gte('price', n(Q.min));
    if (Q.max) q = q.lte('price', n(Q.max));
    if (Q.km_max) q = q.lte('mileage', n(Q.km_max));
    if (Q.transmission) q = q.eq('transmission', String(Q.transmission));
    if (Q.fuel) q = q.eq('fuel', String(Q.fuel));
    if (Q.body) q = q.eq('body_type', String(Q.body));
    if (Q.city) q = q.ilike('city', `%${clean(Q.city)}%`);
    if (Q.area) q = q.ilike('area', `%${clean(Q.area)}%`);
    if (Q.duty) q = q.eq('duty', 'paid');
    if (Q.tested) q = q.eq('tested', true);
    if (Q.negotiable) q = q.eq('negotiable', true);
    if (page === 0 && !Q.saved) {
      if (t.length >= 3) {
        // One search event per search: typing "yam", "yamaha" keeps only the last.
        await sb.from('events').delete().eq('user_id', me.id).eq('kind', 'search').gte('created_at', ago(2 / 1440)).in('q', prefixes(t));
        await track(me, 'search', null, t);
      } else if (Q.cat && !t) await track(me, 'category', null, Q.cat);
    }
    const forYou = !Q.saved && (!Q.sort || Q.sort === 'foryou');
    if (forYou) {
      // Rank the newest 400 matching listings for this person, then page through the ranked list.
      const s = await settings();
      const pool = await run(q.order('approved_at', { ascending: false, nullsFirst: false }).limit(400));
      const ranked = s.personalized_feed
        ? rankForYou(pool, await interestProfile(me.id), me.id)
        : [...pool].sort((a, b) => Number(b.featured) - Number(a.featured));
      const rows = ranked.slice(page * 30, page * 30 + 30);
      return { items: await withFavs(rows, me), more: ranked.length > page * 30 + 30, personalised: s.personalized_feed };
    }
    if (Q.sort === 'price_asc') q = q.order('price', { ascending: true });
    else if (Q.sort === 'price_desc') q = q.order('price', { ascending: false });
    else if (Q.sort === 'year_desc') q = q.order('year', { ascending: false, nullsFirst: false });
    else if (Q.sort === 'km_asc') q = q.order('mileage', { ascending: true, nullsFirst: false });
    else q = q.order('featured', { ascending: false }).order('approved_at', { ascending: false, nullsFirst: false });
    const rows = await run(q.range(page * 30, page * 30 + 29));
    return { items: await withFavs(rows, me), more: rows.length === 30 };
  }

  if ((p = is('GET', 'listings/:id'))) {
    const [l] = await Promise.all([getListing(p.id), settings()]);
    const own = l.seller_id === me.id;
    if (!['approved', 'sold'].includes(l.status) && !own && !me.is_admin) fail(404, 'not_found');
    if (!own) await Promise.all([sb.rpc('bump_views', { lid: l.id }), track(me, 'view', l.id)]);
    const [fav, myOffer, offers, inspection, guide, stats, seller] = await Promise.all([
      run(sb.from('favs').select('listing_id').eq('user_id', me.id).eq('listing_id', l.id)),
      own ? null : run(sb.from('offers').select('*').eq('listing_id', l.id).eq('buyer_id', me.id).order('created_at', { ascending: false }).limit(1)),
      own || me.is_admin ? run(sb.from('offers').select(OSEL).eq('listing_id', l.id).order('created_at', { ascending: false })) : null,
      own || me.is_admin ? run(sb.from('inspections').select('*').eq('listing_id', l.id).order('created_at', { ascending: false }).limit(1)) : null,
      guideFor(l),
      sellerStats(l.seller_id),
      run(sb.from('users').select('phone,created_at').eq('id', l.seller_id).single()),
    ]);
    const { msg_id, ...rest } = l;
    return {
      ...rest, fav: fav.length > 0, own,
      my_offer: myOffer?.[0] || null, offers, inspection: inspection?.[0] || null,
      guide, seller: { ...l.seller, ...stats, created_at: seller.created_at },
      contact: { username: l.seller.username, phone: l.show_phone || me.is_admin ? seller.phone : null },
      share_url: deepLink(`L${l.id}`),
    };
  }

  if (is('GET', 'guide')) return guideFor(Q);

  // ----- personalisation -----
  if (is('POST', 'events')) {
    const id = parseInt(B.listing_id, 10);
    if (!(id > 0)) fail(400, 'listing');
    if (B.kind === 'share') await track(me, 'share', id);
    else if (B.kind === 'dwell') {
      const secs = Number(B.seconds) || 0;
      if (secs >= 30) await track(me, 'long_dwell', id);
      else if (secs >= 8) await track(me, 'dwell', id);
    } else fail(400, 'kind');
    return { ok: true };
  }
  if (is('GET', 'feed/home')) {
    const s = await settings();
    if (!s.personalized_feed) return { recent: [], because: null };
    const ev = await run(sb.from('events').select('listing_id').eq('user_id', me.id).in('kind', ['view', 'dwell', 'long_dwell']).not('listing_id', 'is', null)
      .gte('created_at', ago(60)).order('created_at', { ascending: false }).limit(80));
    const ids = [...new Set(ev.map((e) => e.listing_id))].slice(0, 20);
    if (!ids.length) return { recent: [], because: null };
    const rows = await run(sb.from('listings').select(LSEL).in('id', ids).eq('status', 'approved').neq('seller_id', me.id));
    const byId = new Map(rows.map(({ msg_id, ...r }) => [r.id, r]));
    const recent = ids.map((id) => byId.get(id)).filter(Boolean).slice(0, 10);
    let because = null;
    if (recent.length) {
      const items = await similarListings(recent[0], 10, ids);
      if (items.length >= 2) because = { anchor: { id: recent[0].id, title: recent[0].title }, items: await withFavs(items, me) };
    }
    return { recent: await withFavs(recent, me), because };
  }
  if ((p = is('GET', 'listings/:id/similar'))) {
    const l = await getListing(p.id);
    return withFavs(await similarListings(l, 10), me);
  }
  if (is('DELETE', 'my/history')) {
    await run(sb.from('events').delete().eq('user_id', me.id));
    return { ok: true };
  }

  if (is('GET', 'price-guide')) {
    let q = sb.from('price_guide').select('*').order('brand').order('model').order('year_from', { nullsFirst: true }).limit(500);
    if (Q.cat) q = q.eq('category', Q.cat);
    const t = clean(Q.q);
    if (t) q = q.or(`brand.ilike.%${t}%,model.ilike.%${t}%`);
    return { entries: await run(q), sales: await soldGroups(Q.q, Q.cat) };
  }

  // ----- selling -----
  if (is('POST', 'listings')) {
    return createListing(me, B, await settings());
  }

  if ((p = is('PATCH', 'listings/:id'))) {
    const l = await getListing(p.id);
    const own = l.seller_id === me.id;
    if (!own && !me.is_admin) fail(403, 'forbidden');
    if (['sold', 'removed'].includes(l.status) && !me.is_admin) fail(400, 'locked');
    const s = await settings();
    const v = validate(B, s, me.is_admin ? [l.seller_id, me.id] : l.seller_id, true, l);
    if (me.is_admin && B.featured !== undefined) v.featured = !!B.featured;
    if (own && l.status === 'rejected') { v.status = 'pending'; v.reject_reason = null; }
    const [row] = await run(sb.from('listings').update({ ...v, updated_at: now() }).eq('id', l.id).select());
    if (row.status === 'approved') {
      await syncCaption(row);
      if (v.price && v.price < l.price) {
        const favs = await run(sb.from('favs').select('user_id').eq('listing_id', l.id).neq('user_id', l.seller_id));
        for (const f of favs) await notify(f.user_id, `📉 Price drop on a saved item\n<b>${esc(row.title)}</b>: ${birr(row.price)} (was ${birr(l.price)})`, `L${row.id}`);
      }
    }
    if (own && l.status === 'rejected') await notifyNewListing(row);
    if (!own) await logAction(me, 'edit_listing', l.id, Object.keys(v).join(', '));
    return { ok: true };
  }

  if ((p = is('POST', 'listings/:id/sold'))) {
    const l = await getListing(p.id);
    if (l.seller_id !== me.id && !me.is_admin) fail(403, 'forbidden');
    await markSold(l, me, B.price);
    return { ok: true };
  }

  if ((p = is('DELETE', 'listings/:id'))) {
    const l = await getListing(p.id);
    if (l.seller_id !== me.id && !me.is_admin) fail(403, 'forbidden');
    await removeListing(l, me);
    return { ok: true };
  }

  if ((p = is('POST', 'listings/:id/fav'))) {
    const del = await run(sb.from('favs').delete().eq('user_id', me.id).eq('listing_id', p.id).select());
    if (!del.length) await run(sb.from('favs').insert({ user_id: me.id, listing_id: p.id }));
    await track(me, del.length ? 'unfav' : 'fav', p.id);
    return { fav: !del.length };
  }

  if ((p = is('POST', 'listings/:id/report'))) {
    const l = await getListing(p.id);
    const reason = String(B.reason || '').trim().slice(0, 300);
    const { error } = await sb.from('reports').insert({ listing_id: l.id, user_id: me.id, reason });
    if (error && error.code !== '23505') throw error;
    if (!error) await notifyAdmins(`⚑ Report on <b>${esc(l.title)}</b>${reason ? `: ${esc(reason)}` : ''}`, 'A');
    return { ok: true };
  }

  if ((p = is('POST', 'listings/:id/inspection'))) {
    const l = await getListing(p.id);
    if (l.seller_id !== me.id) fail(403, 'forbidden');
    if (!['approved', 'pending'].includes(l.status)) fail(400, 'not_live');
    if (l.tested) fail(400, 'already_tested');
    const active = await cnt(sb.from('inspections').select('id', { count: 'exact', head: true }).eq('listing_id', l.id).in('status', ['requested', 'scheduled']));
    if (active) fail(400, 'already_requested');
    await run(sb.from('inspections').insert({ listing_id: l.id, seller_id: me.id, preferred: String(B.preferred || '').slice(0, 120), note: String(B.note || '').slice(0, 300) }));
    await notifyAdmins(`🔧 Mechanic inspection requested for <b>${esc(l.title)}</b>${B.preferred ? `\nPreferred time: ${esc(String(B.preferred).slice(0, 120))}` : ''}`, 'A');
    return { ok: true };
  }

  if ((p = is('POST', 'inspections/:id/cancel'))) {
    const i = await run(sb.from('inspections').select('*').eq('id', p.id).maybeSingle());
    if (!i || i.seller_id !== me.id) fail(404, 'not_found');
    if (!['requested', 'scheduled'].includes(i.status)) fail(400, 'state');
    await run(sb.from('inspections').update({ status: 'cancelled', updated_at: now() }).eq('id', i.id));
    return { ok: true };
  }

  if (is('GET', 'my/listings')) {
    const rows = await run(sb.from('listings').select('*').eq('seller_id', me.id).neq('status', 'removed').order('created_at', { ascending: false }));
    const ids = rows.map((r) => r.id);
    const [ins, offs] = ids.length ? await Promise.all([
      run(sb.from('inspections').select('listing_id,status,scheduled_at').in('listing_id', ids).order('created_at', { ascending: false })),
      run(sb.from('offers').select('listing_id').in('listing_id', ids).eq('status', 'pending')),
    ]) : [[], []];
    const im = {}; ins.forEach((i) => { if (!im[i.listing_id]) im[i.listing_id] = i; });
    const om = {}; offs.forEach((o) => { om[o.listing_id] = (om[o.listing_id] || 0) + 1; });
    return rows.map(({ msg_id, ...r }) => ({ ...r, inspection: im[r.id] || null, pending_offers: om[r.id] || 0 }));
  }

  // ----- offers -----
  if ((p = is('POST', 'listings/:id/offers'))) {
    const l = await getListing(p.id);
    if (l.status !== 'approved') fail(400, 'not_live');
    if (l.seller_id === me.id) fail(400, 'own_listing');
    const amount = parseInt(B.amount, 10);
    if (!(amount > 0 && amount <= l.price)) fail(400, 'invalid_amount');
    if (l.negotiable === false && amount !== l.price) fail(400, 'fixed_price');
    const message = String(B.message || '').trim().slice(0, 300);
    const existing = await run(sb.from('offers').select('id').eq('listing_id', l.id).eq('buyer_id', me.id).in('status', ['pending', 'countered']));
    if (existing.length) await run(sb.from('offers').update({ amount, message, status: 'pending', counter_amount: null, created_at: now(), responded_at: null }).eq('id', existing[0].id));
    else await run(sb.from('offers').insert({ listing_id: l.id, buyer_id: me.id, seller_id: l.seller_id, amount, message }));
    await track(me, 'offer', l.id);
    await notify(l.seller_id, l.negotiable === false
      ? `🛒 Someone wants to buy <b>${esc(l.title)}</b> at your fixed price of ${birr(amount)}. Accept it in the app.${message ? `\n“${esc(message)}”` : ''}`
      : `💬 New offer on <b>${esc(l.title)}</b>: ${birr(amount)} (asking ${birr(l.price)})${message ? `\n“${esc(message)}”` : ''}`, 'O');
    return { ok: true };
  }

  if (is('GET', 'offers')) {
    const [received, sent] = await Promise.all([
      run(sb.from('offers').select(OSEL).eq('seller_id', me.id).order('created_at', { ascending: false }).limit(100)),
      run(sb.from('offers').select(OSEL).eq('buyer_id', me.id).order('created_at', { ascending: false }).limit(100)),
    ]);
    return { received, sent };
  }

  if ((p = is('POST', 'offers/:id/respond'))) {
    const o = await run(sb.from('offers').select(OSEL).eq('id', p.id).maybeSingle());
    if (!o) fail(404, 'not_found');
    const action = B.action;
    const title = esc(o.listing.title);
    if (o.listing.status !== 'approved') fail(400, 'not_live');
    if (o.seller_id === me.id && o.status === 'pending') {
      if (action === 'accept') {
        await run(sb.from('offers').update({ status: 'accepted', responded_at: now() }).eq('id', o.id));
        const contact = me.username ? `@${me.username}` : 'the seller in the app';
        await notify(o.buyer_id, `🎉 Your offer of ${birr(o.amount)} on <b>${title}</b> was accepted. Contact ${contact} to arrange a test drive, check the libre and book an inspection before paying.`, 'O');
      } else if (action === 'decline') {
        await run(sb.from('offers').update({ status: 'declined', responded_at: now() }).eq('id', o.id));
        await notify(o.buyer_id, `Your offer on <b>${title}</b> was declined.`, `L${o.listing_id}`);
      } else if (action === 'counter') {
        const c = parseInt(B.amount, 10);
        if (!(c > o.amount && c <= o.listing.price)) fail(400, 'invalid_amount');
        await run(sb.from('offers').update({ status: 'countered', counter_amount: c, responded_at: now() }).eq('id', o.id));
        await notify(o.buyer_id, `↔️ Counter-offer on <b>${title}</b>: ${birr(c)} (you offered ${birr(o.amount)})`, 'O');
      } else fail(400, 'action');
    } else if (o.buyer_id === me.id && o.status === 'countered') {
      if (action === 'accept') {
        await run(sb.from('offers').update({ status: 'accepted', amount: o.counter_amount }).eq('id', o.id));
        await notify(o.seller_id, `🎉 ${esc(me.name)} accepted your counter of ${birr(o.counter_amount)} on <b>${title}</b>.${me.username ? ` Contact @${me.username}.` : ''}`, 'O');
      } else if (action === 'decline') {
        await run(sb.from('offers').update({ status: 'declined' }).eq('id', o.id));
        await notify(o.seller_id, `Your counter-offer on <b>${title}</b> was declined.`, 'O');
      } else fail(400, 'action');
    } else fail(403, 'forbidden');
    return { ok: true };
  }

  if ((p = is('POST', 'offers/:id/withdraw'))) {
    const o = await run(sb.from('offers').select('*').eq('id', p.id).maybeSingle());
    if (!o || o.buyer_id !== me.id) fail(404, 'not_found');
    if (!['pending', 'countered'].includes(o.status)) fail(400, 'state');
    await run(sb.from('offers').update({ status: 'withdrawn' }).eq('id', o.id));
    return { ok: true };
  }

  // ----- wanted -----
  if (is('GET', 'wanted')) {
    let q = sb.from('wanted').select('*, user:users(id,name,username,verified)').order('created_at', { ascending: false }).limit(100);
    if (Q.mine) q = q.eq('user_id', me.id).neq('status', 'deleted');
    else q = q.eq('status', 'open');
    if (Q.cat) q = q.eq('category', Q.cat);
    return run(q);
  }
  if (is('POST', 'wanted')) {
    const s = await settings();
    const title = String(B.title || '').trim().slice(0, 80);
    if (title.length < 3) fail(400, 'invalid_title');
    if (B.category && !s.categories.includes(B.category)) fail(400, 'invalid_category');
    const open = await cnt(sb.from('wanted').select('id', { count: 'exact', head: true }).eq('user_id', me.id).eq('status', 'open'));
    if (open >= 5) fail(400, 'wanted_limit');
    const int = (v) => { const x = parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10); return x > 0 ? x : null; };
    const yMin = int(B.year_min), yMax = int(B.year_max);
    if ((yMin && (yMin < 1950 || yMin > 2100)) || (yMax && (yMax < 1950 || yMax > 2100)) || (yMin && yMax && yMin > yMax)) fail(400, 'invalid_year');
    await run(sb.from('wanted').insert({
      user_id: me.id, title, category: B.category || null, keywords: String(B.keywords || '').slice(0, 80),
      make: String(B.make || '').trim().slice(0, 40), model: String(B.model || '').trim().slice(0, 60),
      year_min: yMin, year_max: yMax, max_mileage: int(B.max_mileage),
      max_price: int(B.max_price), area: String(B.area || '').slice(0, 60),
    }));
    return { ok: true };
  }
  if ((p = is('DELETE', 'wanted/:id'))) {
    const w = await run(sb.from('wanted').select('*').eq('id', p.id).maybeSingle());
    if (!w || (w.user_id !== me.id && !me.is_admin)) fail(404, 'not_found');
    await run(sb.from('wanted').update({ status: 'closed' }).eq('id', w.id));
    if (w.user_id !== me.id) await logAction(me, 'close_wanted', w.id, w.title);
    return { ok: true };
  }

  // ----- profiles -----
  if ((p = is('GET', 'users/:id'))) {
    const u = await run(sb.from('users').select('id,name,username,verified,created_at,banned').eq('id', p.id).maybeSingle());
    if (!u || (u.banned && !me.is_admin)) fail(404, 'not_found');
    const [stats, active, sold] = await Promise.all([
      sellerStats(u.id),
      run(sb.from('listings').select(LSEL).eq('seller_id', u.id).eq('status', 'approved').order('approved_at', { ascending: false }).limit(30)),
      run(sb.from('listings').select('id,title,photos,price,sold_price,sold_at,year,brand,model,mileage').eq('seller_id', u.id).eq('status', 'sold').order('sold_at', { ascending: false }).limit(6)),
    ]);
    return { ...u, ...stats, listings: await withFavs(active, me), recent_sold: sold };
  }

  // ================= admin =================
  if (is('GET', 'admin/stats')) {
    const c = (q) => cnt(q);
    const L = () => sb.from('listings').select('id', { count: 'exact', head: true });
    const [pending, live, sold, rejected, reports, inspections, users, newUsers, newListings, offers7, sales, cats, top, flags, posts7] = await Promise.all([
      c(L().eq('status', 'pending')), c(L().eq('status', 'approved')), c(L().eq('status', 'sold')), c(L().eq('status', 'rejected')),
      c(sb.from('reports').select('id', { count: 'exact', head: true }).eq('resolved', false)),
      c(sb.from('inspections').select('id', { count: 'exact', head: true }).eq('status', 'requested')),
      c(sb.from('users').select('id', { count: 'exact', head: true })),
      c(sb.from('users').select('id', { count: 'exact', head: true }).gte('created_at', ago(7))),
      c(L().gte('created_at', ago(7))),
      c(sb.from('offers').select('id', { count: 'exact', head: true }).gte('created_at', ago(7))),
      run(sb.from('listings').select('sold_price,price').eq('status', 'sold').gte('sold_at', ago(30)).limit(2000)),
      run(sb.from('listings').select('category').eq('status', 'approved').limit(5000)),
      run(sb.from('listings').select('id,title,views,price,brand').eq('status', 'approved').order('views', { ascending: false }).limit(5)),
      c(sb.from('flags').select('id', { count: 'exact', head: true }).eq('resolved', false)),
      c(sb.from('forum_posts').select('id', { count: 'exact', head: true }).gte('created_at', ago(7))),
    ]);
    const byCat = {};
    cats.forEach((r) => { byCat[r.category] = (byCat[r.category] || 0) + 1; });
    return {
      pending, live, sold, rejected, reports, inspections, flags, forum_posts_7d: posts7, users, new_users: newUsers, new_listings: newListings, offers_7d: offers7,
      sales_30d: sales.length, sales_value_30d: sales.reduce((a, r) => a + (r.sold_price || r.price), 0),
      by_category: Object.entries(byCat).sort((a, b) => b[1] - a[1]), top_viewed: top,
    };
  }

  if (is('GET', 'admin/listings')) {
    const page = Math.max(0, parseInt(Q.page || '0', 10));
    let q = sb.from('listings').select(LSEL).order('created_at', { ascending: Q.status === 'pending' });
    if (Q.status && Q.status !== 'all') q = q.eq('status', Q.status);
    const t = clean(Q.q);
    if (t) q = /^\d+$/.test(t) && t.length < 7 ? q.or(`id.eq.${t},year.eq.${t}`) : q.or(`title.ilike.%${t}%,brand.ilike.%${t}%,model.ilike.%${t}%`);
    if (Q.seller) q = q.eq('seller_id', Q.seller);
    const rows = await run(q.range(page * 50, page * 50 + 49));
    return { items: rows, more: rows.length === 50 };
  }

  if ((p = is('POST', 'admin/listings/:id/:action'))) {
    const l = await getListing(p.id);
    const s = await settings();
    switch (p.action) {
      case 'approve': await approve(l, me, s); break;
      case 'reject': await rejectListing(l, me, B.reason); break;
      case 'feature':
        await run(sb.from('listings').update({ featured: !l.featured }).eq('id', l.id));
        await logAction(me, l.featured ? 'unfeature_listing' : 'feature_listing', l.id, l.title);
        break;
      case 'tested': {
        const tested = B.tested !== undefined ? !!B.tested : !l.tested;
        const [row] = await run(sb.from('listings').update({ tested, tested_note: tested ? String(B.note || l.tested_note || '').slice(0, 300) : null }).eq('id', l.id).select());
        if (row.status === 'approved') await syncCaption(row);
        await logAction(me, tested ? 'mark_tested' : 'unmark_tested', l.id, l.title);
        break;
      }
      case 'repost':
        if (l.status !== 'approved') fail(400, 'not_live');
        await unpublish(l);
        await publish({ ...l, msg_id: null }, { ...s, channel_enabled: true });
        await logAction(me, 'repost_listing', l.id, l.title);
        break;
      case 'restore':
        await run(sb.from('listings').update({ status: 'pending', updated_at: now() }).eq('id', l.id));
        await logAction(me, 'restore_listing', l.id, l.title);
        break;
      default: fail(400, 'action');
    }
    return { ok: true };
  }

  if (is('GET', 'admin/reports')) {
    return run(sb.from('reports').select('*, listing:listings(id,title,status,photos,seller_id), reporter:users(id,name,username)')
      .eq('resolved', Q.resolved === '1').order('created_at', { ascending: false }).limit(200));
  }
  if ((p = is('POST', 'admin/reports/:id/resolve'))) {
    await run(sb.from('reports').update({ resolved: true }).eq('id', p.id));
    await logAction(me, 'resolve_report', p.id);
    return { ok: true };
  }

  if (is('GET', 'admin/users')) {
    const page = Math.max(0, parseInt(Q.page || '0', 10));
    const filtered = (q) => {
      const t = clean(Q.q);
      if (t && /^[\d+ ]+$/.test(t)) {
        // Phone search: "0911 22 33 44" finds "+251911223344" (local numbers drop the leading 0).
        const digits = t.replace(/\D/g, '');
        q = q.or(`id.eq.${digits || 0},phone.ilike.%${digits.replace(/^0/, '') || digits}%`);
      } else if (t) q = q.or(`name.ilike.%${t}%,username.ilike.%${t}%`);
      if (Q.filter === 'admins') q = q.eq('is_admin', true);
      if (Q.filter === 'verified') q = q.eq('verified', true);
      if (Q.filter === 'banned') q = q.eq('banned', true);
      if (Q.filter === 'phone') q = q.not('phone', 'is', null);
      if (Q.filter === 'nophone') q = q.is('phone', null);
      if (Q.filter === 'member') q = q.not('channel_ok_at', 'is', null);
      if (Q.filter === 'new') q = q.gte('created_at', ago(7));
      return q;
    };
    const order = Q.sort === 'name' ? ['name', true] : Q.sort === 'active' ? ['last_seen', false] : ['created_at', false];
    const [items, total, all, withPhone] = await Promise.all([
      run(filtered(sb.from('users').select('*')).order(order[0], { ascending: order[1] }).range(page * 50, page * 50 + 49)),
      cnt(filtered(sb.from('users').select('id', { count: 'exact', head: true }))),
      cnt(sb.from('users').select('id', { count: 'exact', head: true })),
      cnt(sb.from('users').select('id', { count: 'exact', head: true }).not('phone', 'is', null)),
    ]);
    const ids = items.map((u) => u.id);
    const ls = ids.length ? await run(sb.from('listings').select('seller_id,status').in('seller_id', ids).neq('status', 'removed')) : [];
    const lc = {}; ls.forEach((l) => { lc[l.seller_id] = (lc[l.seller_id] || 0) + 1; });
    return { items: items.map((u) => ({ ...u, listings: lc[u.id] || 0 })), total, more: items.length === 50, all, with_phone: withPhone };
  }

  if (is('POST', 'admin/users/export')) {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const batch = await run(sb.from('users').select('*').order('created_at', { ascending: true }).range(from, from + 999));
      rows.push(...batch);
      if (batch.length < 1000) break;
    }
    const cell = (v) => { const x = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
    const head = ['telegram_id', 'name', 'username', 'phone', 'verified', 'admin', 'banned', 'channel_member', 'visits', 'joined_utc', 'last_seen_utc'];
    const csv = [head.join(','), ...rows.map((u) => [u.id, u.name, u.username ? `@${u.username}` : '', u.phone, u.verified, u.is_admin, u.banned, !!u.channel_ok_at, u.visits,
      u.created_at?.slice(0, 19).replace('T', ' '), u.last_seen?.slice(0, 19).replace('T', ' ')].map(cell).join(','))].join('\n');
    const fd = new FormData();
    fd.append('chat_id', String(me.id));
    fd.append('caption', `Chifche Cars users: ${rows.length} total, ${rows.filter((u) => u.phone).length} with a phone number.`);
    fd.append('document', new Blob(['\ufeff' + csv], { type: 'text/csv' }), `chifche-cars-users-${now().slice(0, 10)}.csv`);
    const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendDocument`, { method: 'POST', body: fd }).then((x) => x.json()).catch(() => ({ ok: false }));
    if (!r.ok) fail(502, 'export_failed');
    await logAction(me, 'export_users', '', `${rows.length} users`);
    return { count: rows.length };
  }
  if ((p = is('GET', 'admin/users/:id'))) {
    const u = await run(sb.from('users').select('*').eq('id', p.id).maybeSingle());
    if (!u) fail(404, 'not_found');
    const [listings, reportsMade, stats] = await Promise.all([
      run(sb.from('listings').select('id,title,status,price,photos,created_at').eq('seller_id', u.id).order('created_at', { ascending: false }).limit(100)),
      cnt(sb.from('reports').select('id', { count: 'exact', head: true }).eq('user_id', u.id)),
      sellerStats(u.id),
    ]);
    return { ...u, ...stats, listings, reports_made: reportsMade };
  }
  if ((p = is('POST', 'admin/users/:id'))) {
    const u = await run(sb.from('users').select('*').eq('id', p.id).maybeSingle());
    if (!u) fail(404, 'not_found');
    const patch = {};
    for (const k of ['verified', 'banned', 'is_admin']) if (B[k] !== undefined) patch[k] = !!B[k];
    if (u.id === me.id && (patch.banned || patch.is_admin === false)) fail(400, 'self');
    await run(sb.from('users').update(patch).eq('id', u.id));
    if (patch.banned) {
      const live = await run(sb.from('listings').select('*').eq('seller_id', u.id).in('status', ['pending', 'approved']));
      for (const l of live) { await run(sb.from('listings').update({ status: 'removed' }).eq('id', l.id)); await unpublish(l); }
      await run(sb.from('wanted').update({ status: 'closed' }).eq('user_id', u.id).eq('status', 'open'));
    }
    if (patch.verified && !u.verified) await notify(u.id, '✅ You are now a verified seller on Chifche Cars. Your listings show the Verified seller badge.');
    await logAction(me, 'update_user', u.id, `${u.name}: ${JSON.stringify(patch)}`);
    return { ok: true };
  }

  if (is('GET', 'admin/inspections')) {
    let q = sb.from('inspections').select('*, listing:listings(id,title,status,photos,price,tested,year,brand,model,mileage,plate_region), seller:users(id,name,username,phone)').order('created_at', { ascending: true }).limit(200);
    if (Q.status && Q.status !== 'all') q = q.eq('status', Q.status);
    return run(q);
  }
  if ((p = is('POST', 'admin/inspections/:id'))) {
    const i = await run(sb.from('inspections').select('*, listing:listings(*)').eq('id', p.id).maybeSingle());
    if (!i) fail(404, 'not_found');
    const title = esc(i.listing.title);
    if (B.action === 'schedule') {
      const at = new Date(B.scheduled_at);
      if (isNaN(at)) fail(400, 'invalid_date');
      await run(sb.from('inspections').update({ status: 'scheduled', scheduled_at: at.toISOString(), admin_note: String(B.admin_note || '').slice(0, 300), updated_at: now() }).eq('id', i.id));
      const when = at.toLocaleString('en-GB', { timeZone: 'Africa/Addis_Ababa', dateStyle: 'medium', timeStyle: 'short' });
      await notify(i.seller_id, `🔧 Mechanic inspection for <b>${title}</b> is scheduled for ${when}. Bring the car and the libre.${B.admin_note ? `\n${esc(B.admin_note)}` : ''}`, `L${i.listing_id}`);
    } else if (B.action === 'done') {
      await run(sb.from('inspections').update({ status: 'done', admin_note: String(B.admin_note || i.admin_note || '').slice(0, 300), updated_at: now() }).eq('id', i.id));
      if (B.passed !== false) {
        const [row] = await run(sb.from('listings').update({ tested: true, tested_note: String(B.tested_note || '').slice(0, 300) }).eq('id', i.listing_id).select());
        if (row.status === 'approved') await syncCaption(row);
        await notify(i.seller_id, `✅ <b>${title}</b> passed the mechanic inspection and now shows the Inspected by Chifche badge.`, `L${i.listing_id}`);
      } else await notify(i.seller_id, `<b>${title}</b> did not pass inspection.${B.admin_note ? `\n${esc(B.admin_note)}` : ''}`, `L${i.listing_id}`);
    } else if (B.action === 'cancel') {
      await run(sb.from('inspections').update({ status: 'cancelled', admin_note: String(B.admin_note || '').slice(0, 300), updated_at: now() }).eq('id', i.id));
      await notify(i.seller_id, `Inspection for <b>${title}</b> was cancelled.${B.admin_note ? `\n${esc(B.admin_note)}` : ''}`);
    } else fail(400, 'action');
    await logAction(me, `inspection_${B.action}`, i.id, i.listing.title);
    return { ok: true };
  }

  if (is('POST', 'admin/price-guide')) {
    const low = parseInt(B.low, 10), high = parseInt(B.high, 10);
    const brand = String(B.brand || '').trim().slice(0, 40);
    if (!brand || !(low > 0) || !(high >= low)) fail(400, 'invalid_range');
    const yr = (v) => { const x = parseInt(v, 10); return x >= 1950 && x <= 2100 ? x : null; };
    const year_from = yr(B.year_from), year_to = yr(B.year_to);
    if (year_from && year_to && year_from > year_to) fail(400, 'invalid_year');
    const row = { category: String(B.category || '').slice(0, 40), brand, model: String(B.model || '').trim().slice(0, 60), year_from, year_to, low, high, note: String(B.note || '').slice(0, 200), updated_at: now() };
    if (B.id) await run(sb.from('price_guide').update(row).eq('id', B.id));
    else await run(sb.from('price_guide').insert(row));
    await logAction(me, B.id ? 'edit_price_guide' : 'add_price_guide', B.id || '', `${brand} ${row.model} ${year_from || ''}–${year_to || ''}`);
    return { ok: true };
  }
  if ((p = is('DELETE', 'admin/price-guide/:id'))) {
    await run(sb.from('price_guide').delete().eq('id', p.id));
    await logAction(me, 'delete_price_guide', p.id);
    return { ok: true };
  }

  if (is('GET', 'admin/settings')) return { ...(await settings()), _links: { mode: linkMode(), example: deepLink('L123'), bot: botName, main_mini_app: hasMainApp, app_url: APP_URL } };
  if (is('POST', 'admin/settings')) {
    const rows = [];
    for (const [k, v] of Object.entries(B)) {
      const t = SETTING_TYPES[k];
      if (!t) continue;
      let val;
      if (t === 'bool') val = !!v;
      else if (k === 'watermark_size') { val = parseInt(v, 10); if (!(val >= 10 && val <= 60)) fail(400, 'invalid_watermark_size'); }
      else if (t === 'int') { val = parseInt(v, 10); if (!(val >= 0 && val <= 1000)) fail(400, `invalid_${k}`); }
      else if (k === 'watermark_position') { val = String(v); if (!WM_POSITIONS.includes(val)) fail(400, 'invalid_watermark_position'); }
      else if (k === 'channel_join_url') { val = String(v || '').trim(); if (val && !/^https:\/\/t\.me\/\S+$/.test(val)) fail(400, 'invalid_join_url'); }
      else if (t === 'json') { val = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; if (JSON.stringify(val).length > 60000) fail(400, 'too_large'); }
      else if (k === 'bot_mode') { val = String(v); if (!['app', 'chat'].includes(val)) fail(400, 'invalid_bot_mode'); }
      else if (k === 'post_style') { val = String(v); if (!['fun', 'simple'].includes(val)) fail(400, 'invalid_post_style'); }
      else if (k === 'channel_link') { val = String(v); if (!['bot', 'app'].includes(val)) fail(400, 'invalid_channel_link'); }
      else if (t === 'text') val = String(v ?? '').slice(0, 2000);
      else { val = (Array.isArray(v) ? v : String(v).split('\n')).map((x) => String(x).trim().slice(0, 40)).filter(Boolean); if (!val.length) fail(400, k === 'forum_topics' ? 'invalid_topics' : k === 'categories' ? 'invalid_categories' : `invalid_${k}`); val = [...new Set(val)]; }
      rows.push({ key: k, value: val });
    }
    const merged = { ...(await settings()), ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
    if (merged.min_photos < 1 || merged.max_photos < merged.min_photos || merged.max_photos > 20) fail(400, 'invalid_photo_limits');
    if (rows.length) await run(sb.from('settings').upsert(rows));
    await logAction(me, 'update_settings', '', rows.map((r) => r.key).join(', '));
    return { ok: true };
  }

  if (is('POST', 'admin/channel/relink')) {
    await Promise.all([loadBotName(), settings()]);
    const rows = await run(sb.from('listings').select('*').not('msg_id', 'is', null).in('status', ['approved']).order('id', { ascending: false }).limit(B.captions ? 120 : 300));
    let fixed = 0, failed = 0;
    for (const l of rows) {
      const r = B.captions
        ? await tg('editMessageCaption', { chat_id: env.CHANNEL_ID, message_id: l.msg_id, caption: await caption(l, false), parse_mode: 'HTML', reply_markup: channelButton(l) })
        : await tg('editMessageReplyMarkup', { chat_id: env.CHANNEL_ID, message_id: l.msg_id, reply_markup: channelButton(l) });
      r.ok || /not modified/.test(r.description || '') ? fixed++ : failed++;
      await sleep(B.captions ? 120 : 60);
    }
    await logAction(me, 'relink_channel', '', `${fixed} fixed, ${failed} failed`);
    return { fixed, failed, link_example: deepLink('L123'), link_mode: linkMode() };
  }

  if (is('POST', 'admin/broadcast')) {
    const msg = broadcastMessage(B);
    const offset = Math.max(0, parseInt(B.offset || '0', 10));
    if (B.test) {
      const r = await sendBroadcast(me.id, msg);
      if (!r.ok) fail(400, /parse entities|can't parse/i.test(r.description || '') ? 'bad_html' : 'test_failed');
      return { sent: 1, failed: 0, done: true };
    }
    let q = sb.from('users').select('id').eq('banned', false).order('id');
    if (B.audience === 'phone') q = q.not('phone', 'is', null);
    if (B.audience === 'sellers') {
      const sellers = await run(sb.from('listings').select('seller_id').neq('status', 'removed').limit(10000));
      q = q.in('id', [...new Set(sellers.map((x) => x.seller_id))].concat([0]));
    }
    const users = await run(q.range(offset, offset + 149));
    let sent = 0, failed = 0;
    for (const u of users) {
      const r = await sendBroadcast(u.id, msg);
      r.ok ? sent++ : failed++;
      await sleep(40);
    }
    if (offset === 0) await logAction(me, 'broadcast', B.audience || 'all', `${msg.photo ? '[image] ' : ''}${msg.buttons.length ? `[${msg.buttons.length} buttons] ` : ''}${msg.text.slice(0, 180)}`);
    return { sent, failed, next: offset + users.length, done: users.length < 150 };
  }

  // ----- post maker -----
  if (is('POST', 'admin/post-image')) {
    const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(B.data || '');
    if (!m) fail(400, 'image');
    const raw = Buffer.from(m[2], 'base64');
    if (raw.length > 4_000_000) fail(400, 'too_large');
    const buf = await watermark(raw, { enabled: false }).catch(() => fail(400, 'image'));
    const path = `posts/${now().slice(0, 10)}-${crypto.randomUUID().slice(0, 8)}.jpg`;
    const { error } = await sb.storage.from('photos').upload(path, buf, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) throw error;
    return { url: photoBase() + path };
  }
  if (is('POST', 'admin/post-send')) {
    const url = String(B.url || '');
    if (!url.startsWith(`${photoBase()}posts/`)) fail(400, 'image');
    const caption = String(B.caption || '').trim();
    if (caption.length > 1024) fail(400, 'caption_too_long');
    const appButton = B.button ? { inline_keyboard: [[{ text: '🚗 Open Chifche Cars', url: deepLink('M') }]] } : undefined;
    const chat_id = B.target === 'channel' ? env.CHANNEL_ID : me.id;
    if (!chat_id) fail(400, 'no_channel');
    const r = await tg('sendPhoto', { chat_id, photo: url, caption: caption || undefined, parse_mode: 'HTML', reply_markup: B.target === 'channel' ? appButton : undefined });
    if (!r.ok) fail(400, /parse entities|can't parse/i.test(r.description || '') ? 'bad_html' : 'send_failed');
    if (B.target === 'channel') await logAction(me, 'post_to_channel', B.template || '', caption.slice(0, 180));
    return { ok: true };
  }


  // ----- comments on listings -----
  if ((p = is('GET', 'listings/:id/comments'))) {
    const l = await getListing(p.id);
    if (!['approved', 'sold'].includes(l.status) && l.seller_id !== me.id && !me.is_admin) fail(404, 'not_found');
    let q = sb.from('comments').select(CSEL).eq('listing_id', l.id).order('created_at', { ascending: true }).limit(300);
    if (!me.is_admin) q = q.eq('hidden', false);
    const rows = await run(q);
    return rows.map((c) => ({ ...c, is_seller: c.user_id === l.seller_id, mine: c.user_id === me.id, can_delete: c.user_id === me.id || l.seller_id === me.id || me.is_admin }));
  }
  if ((p = is('POST', 'listings/:id/comments'))) {
    const s = await settings();
    if (!s.comments_enabled) fail(400, 'comments_off');
    const l = await getListing(p.id);
    if (l.status !== 'approved') fail(400, 'not_live');
    const body = textBody(B.body, 1000);
    await slowDown('comments', me, 8, 10 / 1440);
    let parent = null;
    if (B.parent_id) {
      parent = await run(sb.from('comments').select('id,user_id,parent_id,listing_id').eq('id', B.parent_id).maybeSingle());
      if (!parent || parent.listing_id !== l.id) fail(400, 'not_found');
    }
    const [row] = await run(sb.from('comments').insert({ listing_id: l.id, user_id: me.id, parent_id: parent ? parent.parent_id || parent.id : null, body }).select());
    if (l.seller_id !== me.id) await track(me, 'comment', l.id);
    const who = esc(me.name || 'Someone');
    const told = new Set([me.id]);
    if (parent && !told.has(parent.user_id)) {
      told.add(parent.user_id);
      await notify(parent.user_id, `↩️ ${l.seller_id === me.id ? 'The seller' : who} replied to your comment on <b>${esc(l.title)}</b>:\n“${esc(body.slice(0, 300))}”`, `L${l.id}`);
    }
    if (!told.has(l.seller_id)) await notify(l.seller_id, `💬 ${who} commented on your listing <b>${esc(l.title)}</b>:\n“${esc(body.slice(0, 300))}”\nReply in the app so other buyers see the answer too.`, `L${l.id}`);
    return row;
  }
  if ((p = is('DELETE', 'comments/:id'))) {
    const c = await run(sb.from('comments').select('*, listing:listings(seller_id)').eq('id', p.id).maybeSingle());
    if (!c) fail(404, 'not_found');
    if (c.user_id !== me.id && c.listing?.seller_id !== me.id && !me.is_admin) fail(403, 'forbidden');
    await run(sb.from('comments').delete().eq('id', c.id));
    if (c.user_id !== me.id && me.is_admin) await logAction(me, 'delete_comment', c.id, c.body);
    return { ok: true };
  }

  // ----- forum -----
  if (is('GET', 'forum')) {
    const page = Math.max(0, parseInt(Q.page || '0', 10));
    let q = sb.from('forum_posts').select(FSEL);
    if (!me.is_admin || !Q.all) q = q.eq('hidden', false);
    if (Q.topic) q = q.eq('topic', String(Q.topic));
    if (Q.mine) q = q.eq('user_id', me.id);
    if (Q.listing) q = q.eq('listing_id', parseInt(Q.listing, 10) || 0);
    const t = clean(Q.q);
    if (t) q = q.or(`title.ilike.%${t}%,body.ilike.%${t}%`);
    q = Q.sort === 'top' ? q.order('like_count', { ascending: false }).order('bumped_at', { ascending: false })
      : q.order('pinned', { ascending: false }).order('bumped_at', { ascending: false });
    const rows = await run(q.range(page * 20, page * 20 + 19));
    const liked = rows.length ? await run(sb.from('forum_likes').select('post_id').eq('user_id', me.id).in('post_id', rows.map((r) => r.id))) : [];
    const ls = new Set(liked.map((x) => x.post_id));
    return { items: rows.map((r) => ({ ...r, liked: ls.has(r.id), body: r.body.slice(0, 220) })), more: rows.length === 20 };
  }
  if (is('POST', 'forum')) {
    const s = await settings();
    if (!s.forum_enabled) fail(400, 'forum_off');
    const topic = String(B.topic || '');
    if (!s.forum_topics.includes(topic)) fail(400, 'invalid_topic');
    const title = String(B.title || '').trim().slice(0, 120);
    if (title.length < 5) fail(400, 'invalid_post_title');
    const body = String(B.body || '').trim().slice(0, 4000);
    const base = `${photoBase()}${me.id}/`;
    const photos = (Array.isArray(B.photos) ? B.photos : []).filter((u) => typeof u === 'string' && u.startsWith(base)).slice(0, 4);
    let listing_id = null;
    if (B.listing_id) {
      const l = await run(sb.from('listings').select('id,status').eq('id', B.listing_id).maybeSingle());
      if (l && ['approved', 'sold'].includes(l.status)) listing_id = l.id;
    }
    await slowDown('forum_posts', me, 5, 1);
    const [row] = await run(sb.from('forum_posts').insert({ user_id: me.id, topic, title, body, photos, listing_id }).select());
    return row;
  }
  if ((p = is('GET', 'forum/:id'))) {
    const post = await run(sb.from('forum_posts').select(`${FSEL}, listing:listings(id,title,price,photos,status,negotiable)`).eq('id', p.id).maybeSingle());
    if (!post || (post.hidden && !me.is_admin && post.user_id !== me.id)) fail(404, 'not_found');
    let rq = sb.from('forum_replies').select(RSEL).eq('post_id', post.id).order('created_at', { ascending: true }).limit(500);
    if (!me.is_admin) rq = rq.eq('hidden', false);
    const [replies, liked] = await Promise.all([run(rq), run(sb.from('forum_likes').select('post_id').eq('post_id', post.id).eq('user_id', me.id))]);
    return {
      ...post, liked: liked.length > 0, mine: post.user_id === me.id, can_delete: post.user_id === me.id || me.is_admin,
      share_url: deepLink(`F${post.id}`),
      replies: replies.map((r) => ({ ...r, mine: r.user_id === me.id, is_op: r.user_id === post.user_id, can_delete: r.user_id === me.id || me.is_admin })),
    };
  }
  if ((p = is('DELETE', 'forum/:id'))) {
    const post = await run(sb.from('forum_posts').select('id,user_id,title').eq('id', p.id).maybeSingle());
    if (!post) fail(404, 'not_found');
    if (post.user_id !== me.id && !me.is_admin) fail(403, 'forbidden');
    await run(sb.from('forum_posts').delete().eq('id', post.id));
    if (post.user_id !== me.id) await logAction(me, 'delete_forum_post', post.id, post.title);
    return { ok: true };
  }
  if ((p = is('POST', 'forum/:id/replies'))) {
    const s = await settings();
    if (!s.forum_enabled) fail(400, 'forum_off');
    const post = await run(sb.from('forum_posts').select('id,user_id,title,locked,hidden').eq('id', p.id).maybeSingle());
    if (!post || post.hidden) fail(404, 'not_found');
    if (post.locked && !me.is_admin) fail(400, 'locked');
    const body = textBody(B.body, 2000);
    await slowDown('forum_replies', me, 20, 1 / 24);
    const [row] = await run(sb.from('forum_replies').insert({ post_id: post.id, user_id: me.id, body }).select());
    await syncReplies(post.id, true);
    if (post.user_id !== me.id) await notify(post.user_id, `💬 ${esc(me.name || 'Someone')} replied to your post <b>${esc(post.title)}</b>:\n“${esc(body.slice(0, 300))}”`, `F${post.id}`);
    return row;
  }
  if ((p = is('DELETE', 'forum/replies/:id'))) {
    const r = await run(sb.from('forum_replies').select('*').eq('id', p.id).maybeSingle());
    if (!r) fail(404, 'not_found');
    if (r.user_id !== me.id && !me.is_admin) fail(403, 'forbidden');
    await run(sb.from('forum_replies').delete().eq('id', r.id));
    await syncReplies(r.post_id);
    if (r.user_id !== me.id) await logAction(me, 'delete_forum_reply', r.id, r.body);
    return { ok: true };
  }
  if ((p = is('POST', 'forum/:id/like'))) {
    const post = await run(sb.from('forum_posts').select('id').eq('id', p.id).eq('hidden', false).maybeSingle());
    if (!post) fail(404, 'not_found');
    const had = await run(sb.from('forum_likes').select('post_id').eq('post_id', post.id).eq('user_id', me.id));
    if (had.length) await run(sb.from('forum_likes').delete().eq('post_id', post.id).eq('user_id', me.id));
    else await run(sb.from('forum_likes').insert({ post_id: post.id, user_id: me.id }));
    const like_count = await cnt(sb.from('forum_likes').select('post_id', { count: 'exact', head: true }).eq('post_id', post.id));
    await run(sb.from('forum_posts').update({ like_count }).eq('id', post.id));
    return { liked: !had.length, like_count };
  }

  // ----- reports on comments, posts and replies -----
  if ((p = is('POST', 'flag/:kind/:id'))) {
    const table = FLAG_TABLES[p.kind];
    if (!table) fail(400, 'kind');
    const t = await run(sb.from(table).select('id,user_id').eq('id', p.id).maybeSingle());
    if (!t) fail(404, 'not_found');
    if (t.user_id === me.id) fail(400, 'own_content');
    const { error } = await sb.from('flags').insert({ kind: p.kind, target_id: t.id, reporter_id: me.id, reason: String(B.reason || '').slice(0, 300) });
    if (error && error.code !== '23505') throw error;
    if (!error) await notifyAdmins(`🚩 New report on a ${p.kind === 'comment' ? 'listing comment' : p.kind === 'post' ? 'forum post' : 'forum reply'}${B.reason ? `: ${esc(String(B.reason).slice(0, 100))}` : ''}`, 'A');
    return { ok: true };
  }

  // ----- admin: community moderation -----
  if (is('GET', 'admin/community')) {
    const view = Q.view || 'flags';
    if (view === 'flags') {
      const flags = await run(sb.from('flags').select('*, reporter:users(id,name,username)').eq('resolved', Q.resolved === '1').order('created_at', { ascending: false }).limit(200));
      const byKind = {};
      flags.forEach((f) => { (byKind[f.kind] ||= new Set()).add(f.target_id); });
      const targets = {};
      await Promise.all(Object.entries(byKind).map(async ([k, ids]) => {
        const rows = await run(sb.from(FLAG_TABLES[k]).select(`id,body,hidden,user_id,user:users!${FLAG_TABLES[k]}_user_id_fkey(id,name,username)${k === 'post' ? ',title,pinned,locked' : k === 'comment' ? ',listing_id' : ',post_id'}`).in('id', [...ids]));
        rows.forEach((r) => { targets[`${k}:${r.id}`] = r; });
      }));
      return flags.map((f) => ({ ...f, target: targets[`${f.kind}:${f.target_id}`] || null }));
    }
    if (view === 'comments') return run(sb.from('comments').select(`${CSEL}, listing:listings(id,title)`).order('created_at', { ascending: false }).limit(150));
    if (view === 'posts') return run(sb.from('forum_posts').select(FSEL).order('created_at', { ascending: false }).limit(150));
    if (view === 'replies') return run(sb.from('forum_replies').select(`${RSEL}, post:forum_posts(id,title)`).order('created_at', { ascending: false }).limit(150));
    fail(400, 'view');
  }
  if ((p = is('POST', 'admin/community/:kind/:id'))) {
    const table = FLAG_TABLES[p.kind];
    if (!table) fail(400, 'kind');
    const row = await run(sb.from(table).select('*').eq('id', p.id).maybeSingle());
    if (!row) fail(404, 'not_found');
    const a = B.action;
    if (a === 'hide' || a === 'unhide') {
      await run(sb.from(table).update({ hidden: a === 'hide' }).eq('id', row.id));
      if (p.kind === 'reply') await syncReplies(row.post_id);
    } else if ((a === 'pin' || a === 'lock') && p.kind === 'post') {
      await run(sb.from(table).update(a === 'pin' ? { pinned: !row.pinned } : { locked: !row.locked }).eq('id', row.id));
    } else fail(400, 'action');
    if (a === 'hide') await run(sb.from('flags').update({ resolved: true }).eq('kind', p.kind).eq('target_id', row.id));
    await logAction(me, `${a}_${p.kind}`, row.id, row.title || row.body);
    return { ok: true };
  }
  if ((p = is('POST', 'admin/flags/:id/resolve'))) {
    await run(sb.from('flags').update({ resolved: true }).eq('id', p.id));
    await logAction(me, 'resolve_flag', p.id);
    return { ok: true };
  }

  if (is('GET', 'admin/log')) {
    return run(sb.from('admin_log').select('*, admin:users(name,username)').order('created_at', { ascending: false }).limit(200));
  }

  fail(404, 'route');
}

// ---------- Telegram bot webhook (bot-only version lives in lib/bot.js) ----------
const BOT_CTX = {
  sb, tg, run, cnt, fail, env, esc, birr, now, ago, clean, settings, approve, unpublish, syncCaption, notify, logAction,
  photoBase, deepLink, headline, get APP_URL() { return APP_URL; }, upsertUser, createListing, rejectListing, markSold, removeListing, getListing, guideFor, watermark, channelGate,
};
async function bot(req, res) {
  if (!env.WEBHOOK_SECRET || req.headers['x-telegram-bot-api-secret-token'] !== env.WEBHOOK_SECRET) return res.status(403).end();
  if (!botLoaded) { botLoaded = true; await loadBotName(); }
  try { await handleBot(req.body || {}, BOT_CTX); } catch (e) { console.error(e); }
  return res.status(200).json({ ok: true });
}

// ---------- entry ----------
export default async function handler(req, res) {
  const path = String(req.query?.path || '').replace(/^\/+|\/+$/g, '');
  const seg = path.split('/').filter(Boolean);
  try {
    if (path === 'bot' && req.method === 'POST') return await bot(req, res);
    if (path === 'setup') {
      if (!env.WEBHOOK_SECRET || req.query.secret !== env.WEBHOOK_SECRET) return res.status(403).json({ error: 'secret' });
      const out = {
        bot: await loadBotName(),
        channel_link_setting: (await settings()).channel_link,
        main_mini_app_detected: hasMainApp,
        app_short_name: appShortName() || null,
        link_mode: linkMode(),
        link_example: deepLink('L123'),
        check: 'Open link_example in Telegram: it should open your Mini App on a listing. Also check that the Mini App URL in BotFather is APP_URL below.',
        app_url: APP_URL,
        webhook: await tg('setWebhook', { url: `${APP_URL}/api/bot`, secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message', 'callback_query'], max_connections: 1, drop_pending_updates: false }),
        menu: await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Open app', web_app: { url: APP_URL } } }),
        commands: await tg('setMyCommands', { commands: [
          { command: 'start', description: 'Main menu' },
          { command: 'browse', description: 'Browse cars' },
          { command: 'search', description: 'Search cars' },
          { command: 'sell', description: 'Sell your car' },
          { command: 'mine', description: 'My listings' },
          { command: 'cancel', description: 'Stop what you are doing' },
          { command: 'help', description: 'How it works' },
        ] }),
      };
      return res.status(200).json(out);
    }
    if (path === 'cron') {
      if (env.CRON_SECRET && req.headers.authorization !== `Bearer ${env.CRON_SECRET}`) return res.status(401).end();
      await run(sb.from('wanted').update({ status: 'closed' }).eq('status', 'open').lt('created_at', ago(60)));
      await run(sb.from('events').delete().lt('created_at', ago(120)));
      return res.status(200).json({ ok: true });
    }
    if (!botLoaded) { botLoaded = true; await Promise.all([loadBotName(), settings()]); }
    const me = await auth(req);
    const s = await settings();
    // Everyone registers with their Telegram phone number first (admins are never locked out).
    if (path === 'me/contact' && req.method === 'POST') return res.status(200).json(await saveContact(me, req.body || {}));
    if (s.require_phone && !me.phone && !me.is_admin) return res.status(403).json({ error: 'phone_required', bot: botName });
    const gate = await channelGate(me, s, path === 'me' && req.query.recheck === '1');
    if (gate) return res.status(403).json({ error: 'join_channel', ...gate });
    const out = await route(req, seg, me);
    return res.status(200).json(out ?? { ok: true });
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    return res.status(status).json({ error: e.status ? e.message : 'server_error' });
  }
}

// Internal helpers exposed for local checks (node scripts); not used by the app.
export const __test = { validate, caption, wantedMatches, dealRating, DEFAULTS };
