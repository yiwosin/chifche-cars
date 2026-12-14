// Mekina360 API: one Vercel function serves every /api/* route (see vercel.json).
import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import { handleBot } from '../lib/bot.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import { richTransport } from '../lib/botUi.js';
import { can, isStaff, routePerm, STAFF_SETTINGS, ROLES, rolePerms, roleLabel, cleanPerms, PERM_KEYS } from '../lib/staff.js';
import { watermark } from '../lib/watermark.js';
import { seoRoute, pingIndexNow, listingPath } from '../lib/seo.js';
import { WEIGHTS, buildProfile, rankForYou, rankSimilar } from '../lib/recommend.js';
import {
  TRANSMISSIONS, FUELS, DRIVES, DUTY, LIBRE, ACCIDENTS, SERVICE, BODY_TYPES, DEFAULT_MAKES, DEFAULT_PLATE_REGIONS,
  isPartsCategory, isTwoOrThreeWheeler, bodyForCategory, RENT_MODES, CHARGING, DEFAULT_RENT_CATEGORIES, isRent, rentalDays, rentalQuote,
  rentModeLabel, chargingLabel, isEV, mileageCheck, carName, specLine, place, km, transLabel, fuelLabel, mileageBand, MILEAGE_BANDS, yearBand, yearBandLabel,
} from '../lib/cars.js';

import { FEATURE_DEFAULTS, FEATURE_SETTING_TYPES, publicFeatures, validateExtra, afterSave, groupListings, listingExtras, bookingCheck, featureRoute, featureBot, cronExtras, valuationApi, payCallback, isPro } from '../lib/features.js';
import { featureOn } from '../lib/featureList.js';
import { runMarket, marketFor, marketGroups } from '../lib/marketPrices.js';
const env = process.env;
const sb = createClient(env.SUPABASE_URL || 'http://localhost', env.SUPABASE_SERVICE_KEY || 'missing', { auth: { persistSession: false } });
const APP_URL = (env.APP_URL || '').replace(/\/+$/, '');
const DEFAULTS = {
  categories: ['Sedans', 'SUVs', 'Pickups', 'Hatchbacks', 'Minibuses & vans', 'Trucks', 'Motorcycles', 'Bajaj/three-wheelers', 'Electric', 'Parts & accessories'],
  makes: DEFAULT_MAKES,
  plate_regions: DEFAULT_PLATE_REGIONS,
  rules: "Check that the libre (ownership booklet) and the plate match the car and the seller's ID.\nTest drive with the seller present.\nHave your own mechanic check the car before you pay.\nNever pay a deposit to someone you don't know.\nMeet in a public place.\nSee something suspicious? Tap Report.",
  announcement: '',
  channel_enabled: true,
  auto_approve_verified: false,
  min_photos: 4,
  max_photos: 15,
  daily_limit: 10,
  support_username: '',
  watermark: true,
  watermark_position: 'bottom-right',
  watermark_size: 30,
  channel_link: 'app',
  post_style: 'fun',
  bot_mode: 'app',
  bot_rich: true,
  post_templates: {},
  require_phone: true,
  require_channel: true,
  channel_join_url: '',
  join_message: 'Join the Mekina360 channel to keep using the marketplace. New cars for sale and for rent, price drops and the weekly price index are posted there first.',
  comments_enabled: true,
  personalized_feed: true,
  // rentals
  rent_categories: DEFAULT_RENT_CATEGORIES,
  rent_rules: "Owners: check the renter's driving licence and ID, and agree the deposit and fuel policy in writing.\nRenters: check the car, the bolo and the insurance before driving off, and photograph any damage.\nNever pay the full amount before you see the car.\nSee something suspicious? Tap Report.",
  // calculators (birr): fuel per litre, electricity per kWh, loan interest % a year
  fuel_petrol: 167.5,
  fuel_diesel: 180.46,
  power_home: 4.5,
  power_public: 16.57,
  loan_rate: 15,
  loan_min_down: 20,
  loan_max_months: 60,
  finance_partners: '',
  low_km_per_year: 8000,
  price_index_weekly: true,
  price_index_last: '',
  ...FEATURE_DEFAULTS,
};
const SETTING_TYPES = {
  categories: 'list', makes: 'list', plate_regions: 'list', rules: 'text', announcement: 'text', channel_enabled: 'bool', auto_approve_verified: 'bool',
  min_photos: 'int', max_photos: 'int', daily_limit: 'int', support_username: 'text',
  watermark: 'bool', watermark_position: 'text', watermark_size: 'int', channel_link: 'text',
  require_phone: 'bool', require_channel: 'bool', channel_join_url: 'text', join_message: 'text', post_style: 'text', bot_mode: 'text', bot_rich: 'bool', post_templates: 'json',
  comments_enabled: 'bool', personalized_feed: 'bool',
  rent_categories: 'list', rent_rules: 'text', fuel_petrol: 'num', fuel_diesel: 'num', power_home: 'num', power_public: 'num',
  loan_rate: 'num', loan_min_down: 'int', loan_max_months: 'int', finance_partners: 'text', low_km_per_year: 'num', price_index_weekly: 'bool',
  ...FEATURE_SETTING_TYPES,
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

// Messages to people go out as rich messages (buttons inside the message); see lib/botUi.js.
const tgAls = new AsyncLocalStorage();
let richPref = true;
// Each person's language (users.lang), looked up once per request.
async function langOf(id) {
  const st = tgAls.getStore();
  const key = String(id);
  if (st?.langs?.has(key)) return st.langs.get(key);
  let l = 'en';
  try { l = (await run(sb.from('users').select('lang').eq('id', Number(id)).maybeSingle()))?.lang || 'en'; } catch { /* default */ }
  st?.langs?.set(key, l);
  return l;
}
const tgRich = richTransport((m, b) => tgCall(m, b), {
  enabled: () => tgAls.getStore()?.rich ?? richPref,
  message: () => tgAls.getStore()?.msg,
  lang: langOf,
  answerLang: () => { const id = tgAls.getStore()?.from; return id ? langOf(id) : 'en'; },
});
const langChanged = (id, l) => tgAls.getStore()?.langs?.set(String(id), l);
function tg(method, body) { return tgRich(method, body); }
const tgCall = (method, body) => fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
}).then((r) => r.json()).catch(() => ({ ok: false }));

// Every notification carries a button into the Mini App (to the item, or the app's home).
const notify = (chat_id, text, open) => tg('sendMessage', {
  chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true,
  ...(APP_URL && { reply_markup: { inline_keyboard: [[{ text: open ? '👀 Open in Mekina360' : '🚗 Open Mekina360', web_app: { url: open ? `${APP_URL}/?open=${open}` : APP_URL } }]] } }),
});

const isMod = (u) => can(u, 'moderate');
// Admins, plus staff who have the given permission (e.g. 'moderate' for new listings).
async function staffIds(perm) {
  const rows = await run(sb.from('users').select('id,is_admin,banned,staff_role,staff_perms').or('is_admin.eq.true,staff_role.not.is.null').eq('banned', false));
  return rows.filter((u) => u.is_admin || (perm && can(u, perm))).map((u) => u.id);
}
async function notifyAdmins(text, open, perm) {
  const ids = await staffIds(perm);
  await Promise.all(ids.map((id) => notify(id, text, open)));
}

async function settings() {
  const rows = await run(sb.from('settings').select('*'));
  const s = { ...DEFAULTS };
  rows.forEach((r) => { if (r.key in DEFAULTS) s[r.key] = r.value; });
  linkPref = s.channel_link;
  richPref = s.bot_rich !== false;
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

// ---------- broker import (tools/import-ads.mjs, run on the broker's computer) ----------
// Protected by IMPORT_KEY. Imported cars go to the broker's account and wait in the review queue;
// nothing goes live or to the channel until an admin approves it.
async function importRoute(req, path) {
  const key = String(env.IMPORT_KEY || '');
  const given = String(req.headers['x-import-key'] || '');
  if (key.length < 16) fail(403, 'import_off');
  if (given.length !== key.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(key))) fail(403, 'import_key');
  const ownerName = String(env.IMPORT_OWNER || (env.ADMIN_USERNAMES || '').split(',')[0] || '').trim().replace(/^@/, '');
  const owner = ownerName && await run(sb.from('users').select('*').ilike('username', ownerName).maybeSingle());
  if (!owner) fail(400, 'import_owner_not_found');
  const s = await settings();
  const B = req.body || {};
  if (path === 'import/whoami' && req.method === 'GET') return { owner: { id: owner.id, name: owner.name, username: owner.username, has_phone: !!owner.phone } };
  if (path === 'import/sources' && req.method === 'GET') {
    const rows = await run(sb.from('listing_sources').select('listing_id,url,listing:listings(id,title,status)').limit(2000));
    return rows.filter((r) => r.listing && ['pending', 'approved', 'paused'].includes(r.listing.status));
  }
  if (path === 'import/photo' && req.method === 'POST') {
    const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(B.data || '');
    if (!m) fail(400, 'image');
    const raw = Buffer.from(m[2], 'base64');
    if (raw.length > 3_000_000) fail(400, 'too_large');
    const buf = await watermark(raw, { enabled: s.watermark, position: s.watermark_position, size: s.watermark_size }).catch(() => fail(400, 'image'));
    const p = `${owner.id}/${crypto.randomUUID()}.jpg`;
    const { error } = await sb.storage.from('photos').upload(p, buf, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) throw error;
    return { url: photoBase() + p };
  }
  if (path === 'import/listing' && req.method === 'POST') {
    const url = String(B.source_url || '').trim().slice(0, 500);
    if (!/^https?:\/\/\S+$/.test(url)) fail(400, 'invalid_source_url');
    const dup = await run(sb.from('listing_sources').select('listing_id').eq('url', url).maybeSingle());
    if (dup) return { id: dup.listing_id, duplicate: true };
    const { source_url, owner_note, ...fields } = B;
    const v = validate({ ...fields, kind: 'sale', show_phone: fields.show_phone ?? !owner.username }, { ...s, min_photos: 1 }, owner.id, false, {}, { lenient: true });
    const [row] = await run(sb.from('listings').insert({ ...v, seller_id: owner.id, broker: true, status: 'pending' }).select());
    await run(sb.from('listing_sources').insert({ listing_id: row.id, url, owner_note: String(owner_note || '').slice(0, 500) }));
    return { id: row.id, status: 'pending' };
  }
  fail(404, 'not_found');
}

// ---------- website and app login (outside Telegram) ----------
// The site asks for a login token, the person confirms it in the bot (/start login_<token>), and the site
// swaps the confirmed token for a session: "<user id>.<expiry>.<signature>", signed with a key from BOT_TOKEN.
const SESSION_DAYS = 90;
const sessionKey = () => crypto.createHash('sha256').update(`mekina360-session:${env.BOT_TOKEN}`).digest();
const signSession = (uid) => {
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  const body = `${uid}.${exp}`;
  return `${body}.${crypto.createHmac('sha256', sessionKey()).update(body).digest('base64url')}`;
};
function verifySession(token) {
  const [uid, exp, sig] = String(token || '').split('.');
  if (!uid || !exp || !sig) fail(401, 'auth');
  const calc = crypto.createHmac('sha256', sessionKey()).update(`${uid}.${exp}`).digest('base64url');
  if (sig.length !== calc.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(calc))) fail(401, 'auth');
  if (Number(exp) < Date.now() / 1000) fail(401, 'auth_expired');
  return Number(uid);
}
// A 4-digit code shown both on the website and in the bot, so people can check it's their own login.
const loginCode = (token) => String(1000 + (parseInt(crypto.createHash('sha256').update(String(token)).digest('hex').slice(0, 8), 16) % 9000));
// Called by the bot when someone confirms the login.
async function confirmLogin(token, me) {
  const [row] = await run(sb.from('login_tokens').update({ user_id: me.id, confirmed_at: now() })
    .eq('token', String(token).slice(0, 64)).is('user_id', null).gte('created_at', new Date(Date.now() - 15 * 60e3).toISOString()).select());
  return !!row;
}
// Visitors who aren't logged in can look around; everything else asks them to log in.
const GUEST = Object.freeze({ id: 0, guest: true, name: 'Guest', is_admin: false, verified: false, phone: null, visits: 1 });
const GUEST_ROUTES = [/^me$/, /^listings$/, /^listings\/\d+$/, /^listings\/\d+\/(similar|comments)$/, /^feed\/home$/, /^guide$/, /^trend$/, /^value$/, /^price-guide$/, /^garages$/, /^users\/\d+$/, /^chargers$/, /^delalas(\/\d+)?$/, /^price-index$/];

async function auth(req) {
  if (!env.BOT_TOKEN) fail(500, 'BOT_TOKEN missing');
  if (!req.headers['x-init-data']) {
    const bearer = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '')?.[1];
    if (!bearer) return GUEST;
    const me = await run(sb.from('users').select('*').eq('id', verifySession(bearer)).maybeSingle());
    if (!me) fail(401, 'auth');
    if (me.banned) fail(403, 'banned');
    if (Date.now() - new Date(me.last_seen) > 30 * 60e3) await run(sb.from('users').update({ last_seen: now(), visits: (me.visits || 0) + 1 }).eq('id', me.id));
    return { ...me, web: true };
  }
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
// Buttons either open the Mini App at a place (home, market, sell, offers, a listing) or a web link.
const BROADCAST_TARGETS = { app: '', market: 'M', sell: 'S', offers: 'O' };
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

const birrNum = (n) => Number(n).toLocaleString('en-US');
async function rentCaption(l, st, paused) {
  const name = headline(l);
  if (paused) return `⏸ <b>Not available right now</b>\n<s>${esc(name)}</s>\n\n🔑 More cars for rent in the app.`;
  const specs = specLine(l);
  const prices = [`<b>${birrNum(l.price)} birr/day</b>`, l.rent_weekly && `${birrNum(l.rent_weekly)}/week`, l.rent_monthly && `${birrNum(l.rent_monthly)}/month`].filter(Boolean).join(' · ');
  const mode = l.rent_mode === 'both' ? `🧑‍✈️ Self-drive or with driver${l.driver_fee ? ` (+${birrNum(l.driver_fee)} birr/day)` : ''}` : l.rent_mode === 'driver' ? '🧑‍✈️ With driver' : '🔑 Self-drive';
  const extras = [l.delivery && `🚚 Delivery${l.delivery_fee ? ` (+${birrNum(l.delivery_fee)} birr)` : ''}`, l.airport && '✈️ Bole airport pickup'].filter(Boolean).join(' · ');
  const terms = [l.min_days > 1 && `Minimum ${l.min_days} days`, l.deposit && `Deposit ${birr(l.deposit)}`].filter(Boolean).join(' · ');
  if (st.post_style === 'simple') {
    return tidy([`🔑 FOR RENT: <b>${esc(name)}</b>`, `💰 ${prices}`, mode, specs && `⚙️ ${esc(specs)}`, place(l) && `📍 ${esc(place(l))}`]).slice(0, 1020);
  }
  const seller = (await run(sb.from('users').select('name,verified').eq('id', l.seller_id).maybeSingle())) || {};
  const badges = [l.featured && '⭐ Featured', seller.verified && '🛡 Verified owner', isEV(l) && '⚡ Electric', /wedding|event/i.test(l.category) && '💐 Weddings & events'].filter(Boolean);
  const sub = subTitle(l);
  const tags = ['#ForRent', hashtag(l.brand), hashtag(l.model), hashtag(l.category), hashtag(l.city || l.area)].filter(Boolean);
  const head = [
    `🔑 <b>FOR RENT</b>  ${catEmoji(l.category)} <b>${esc(name)}</b>`,
    sub ? `<i>${esc(sub)}</i>` : null,
    badges.length ? badges.join('  ') : null,
    '',
    `💰 ${prices}`,
    mode,
    extras || null,
    '',
    specs ? `⚙️ ${esc(specs)}` : null,
    isEV(l) && (l.range_km || l.battery_health) ? `🔋 ${[l.range_km && `${l.range_km} km range`, l.battery_health && `battery ${l.battery_health}%`].filter(Boolean).join(' · ')}` : null,
    place(l) ? `📍 ${esc(place(l))}` : null,
    terms ? `📅 ${terms}` : null,
    `📷 ${l.photos.length} photo${l.photos.length === 1 ? '' : 's'}`,
    '',
    `👤 ${esc(seller.name || 'Owner')}${seller.verified ? ' ✓' : ''}`,
  ].filter((x) => x !== null && x !== false);
  const tail = ['', '📅 Pick your dates in the app: the owner confirms in Telegram.', `\n${tags.join(' ')}`];
  const room = 1000 - head.join('\n').length - tail.join('\n').length;
  const descr = l.descr && room > 60 ? ['', `📝 ${esc(l.descr.length > room - 10 ? `${l.descr.slice(0, room - 12).trim()}…` : l.descr)}`] : [];
  return tidy([...head, ...descr, ...tail]).slice(0, 1024);
}

async function caption(l, sold, s) {
  const st = s || await settings();
  if (isRent(l)) return rentCaption(l, st, sold);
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
    return tidy([`${catEmoji(l.category)} <b>${esc(headline(l))}</b>`, l.broker ? '🤝 Broker listing' : null, `💰 ${birr(l.price)} (${priceTerms(l)})`, specs && `⚙️ ${esc(specs)}`, where && `📍 ${esc(where)}`,
      '', l.descr ? esc(l.descr).slice(0, 600) : null, '', '⚠️ Check the libre and have a mechanic check the car before you pay.']).slice(0, 1020);
  }
  const { seller, stats, guide } = await postData(l);
  const badges = [l.featured && '⭐ Featured', l.broker && '🤝 Broker listing', seller.verified && '🛡 Verified seller', l.duty === 'paid' && '🧾 Duty paid'].filter(Boolean);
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
    '',
    `👤 ${esc(seller.name || 'Seller')}: ${sellerLevel(stats.sold)}${stats.sold ? `, ${stats.sold} sold` : ''}`,
  ].filter((x) => x !== null && x !== false);
  const tail = ['', l.negotiable === false ? '🛒 Fixed price: tap below to request it at this price.' : '⚡ Make an offer in the app: the seller sees it instantly.', '🛡 Check the libre, test drive, and have a mechanic look before you pay.', tags.length ? `\n${tags.join(' ')}` : null].filter((x) => x !== null);
  const room = 1000 - head.join('\n').length - tail.join('\n').length;
  const descr = l.descr && room > 60 ? ['', `📝 ${esc(l.descr.length > room - 10 ? `${l.descr.slice(0, room - 12).trim()}…` : l.descr)}`] : [];
  return tidy([...head, ...descr, ...tail]).slice(0, 1024);
}
const priceTerms = (l) => (l.negotiable === false ? 'fixed price' : 'negotiable');
const channelButton = (l) => ({ inline_keyboard: [
  [{ text: isRent(l) ? '📅 View & book' : l.negotiable === false ? '🛒 View & buy' : '👀 View & make an offer', url: deepLink(`L${l.id}`) }],
  [{ text: '📤 Share', url: `https://t.me/share/url?url=${encodeURIComponent(deepLink(`L${l.id}`))}&text=${encodeURIComponent(`${headline(l)} · ${birr(l.price)} on Mekina360`)}` }],
] });
const soldButton = (l) => ({ inline_keyboard: [[isRent(l) ? { text: '🔑 See cars for rent', url: deepLink('R') } : { text: '➕ Sell your car', url: `https://t.me/${botName}?start=sell` }]] });

async function publish(l, s) {
  if (!s.channel_enabled || !env.CHANNEL_ID || l.msg_id || !l.photos?.length) return null;
  const r = await tg('sendPhoto', { chat_id: env.CHANNEL_ID, photo: l.photos[0], caption: await caption(l, false, s), parse_mode: 'HTML', reply_markup: channelButton(l) });
  if (r.ok) await run(sb.from('listings').update({ msg_id: r.result.message_id }).eq('id', l.id));
  return r;
}
async function syncCaption(l, sold = false) {
  if (['approved', 'paused', 'sold'].includes(l.status)) await announce(l);
  if (!l.msg_id || !env.CHANNEL_ID) return;
  const s = await settings();
  await tg('editMessageCaption', {
    chat_id: env.CHANNEL_ID, message_id: l.msg_id, caption: await caption(l, sold, s), parse_mode: 'HTML',
    reply_markup: sold ? (s.post_style === 'simple' ? { inline_keyboard: [] } : soldButton(l)) : channelButton(l),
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

// Search engines: tell IndexNow engines (Bing, Yandex, …) about a car page and the lists it appears on.
const announce = (l) => pingIndexNow(APP_URL, env.BOT_TOKEN, l ? [listingPath(l), isRent(l) ? '/rent' : '/cars'] : []);
const SEO_CTX = { sb, run, settings, get appUrl() { return APP_URL; }, get botToken() { return env.BOT_TOKEN; }, get channel() { return (env.CHANNEL_ID || '').replace(/^@/, ''); } };

async function approve(l, me, s) {
  const [row] = await run(sb.from('listings').update({ status: 'approved', reject_reason: null, approved_at: l.approved_at || now(), updated_at: now() }).eq('id', l.id).select());
  await Promise.all([publish(row, s), announce(row)]);
  await notify(row.seller_id, `✅ Your listing “${esc(row.title)}” is live.`, `L${row.id}`);
  if (me) await logAction(me, 'approve_listing', row.id, row.title);
  return row;
}

async function notifyNewListing(row) {
  const admins = (await staffIds('moderate')).map((id) => ({ id }));
  const specs = specLine(row);
  const low = !isRent(row) && mileageCheck(row, (await settings()).low_km_per_year);
  const cap = `🆕 Waiting for review${isRent(row) ? ' · 🔑 FOR RENT' : ''}\n<b>${esc(row.title)}</b>\n💰 ${isRent(row) ? `${birr(row.price)}/day` : `${birr(row.price)} (${priceTerms(row)})`} · ${esc(row.category)}${low ? `\n⚠️ Low mileage for its age: about ${birrNum(low.avg)} km a year` : ''}${specs ? `\n⚙️ ${esc(specs)}` : ''}${place(row) ? `\n📍 ${esc(place(row))}` : ''}${row.descr ? `\n\n${esc(row.descr).slice(0, 400)}` : ''}`;
  const kb = { inline_keyboard: [
    [{ text: '✅ Approve', callback_data: `ap:${row.id}` }, { text: '❌ Reject', callback_data: `rj:${row.id}` }],
    ...(APP_URL ? [[{ text: 'Open in app', web_app: { url: `${APP_URL}/?open=L${row.id}` } }]] : []),
  ] };
  await Promise.all(admins.map((a) => tg('sendPhoto', { chat_id: a.id, photo: row.photos[0], caption: cap.slice(0, 1020), parse_mode: 'HTML', reply_markup: kb })));
}

// lenient: listings made in the bot chat skip the in-app-only steps (chassis number, live photo).
async function createListing(me, B, s, opts = {}) {
  if (!me.phone) fail(400, 'phone');
  const v = validate(B, s, me.id, false, {}, opts);
  if (!me.username && !v.show_phone) fail(400, 'contact');
  const today = await cnt(sb.from('listings').select('id', { count: 'exact', head: true }).eq('seller_id', me.id).gte('created_at', ago(1)));
  if (today >= s.daily_limit && !(featureOn(s, 'delala_pro') && isPro(me))) fail(429, 'daily_limit');
  const [row] = await run(sb.from('listings').insert({ ...v, seller_id: me.id, ...(v.proof_photo ? { proof_code: me.proof_code || null } : {}) }).select());
  await afterSave(FCTX, row, s);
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
  if (isRent(l)) fail(400, 'rent_listing');
  if (l.status !== 'approved') fail(400, 'not_live');
  const sp = parseInt(price, 10);
  const [row] = await run(sb.from('listings').update({ status: 'sold', sold_at: now(), sold_price: sp > 0 ? sp : l.price, updated_at: now() }).eq('id', l.id).select());
  await announce(row);
  await syncCaption(row, true);
  const open = await run(sb.from('offers').update({ status: 'closed' }).eq('listing_id', l.id).in('status', ['pending', 'countered']).select('buyer_id'));
  for (const o of open) await notify(o.buyer_id, `“${esc(l.title)}” has been sold, so your offer was closed.`);
  if (l.seller_id !== me.id) await logAction(me, 'mark_sold', l.id, l.title);
}

async function removeListing(l, me) {
  await run(sb.from('listings').update({ status: 'removed', updated_at: now() }).eq('id', l.id));
  await announce(l);
  await unpublish(l);
  await run(sb.from('offers').update({ status: 'closed' }).eq('listing_id', l.id).in('status', ['pending', 'countered']));
  await run(sb.from('bookings').update({ status: 'cancelled' }).eq('listing_id', l.id).eq('status', 'requested'));
  if (l.seller_id !== me.id) await logAction(me, 'remove_listing', l.id, l.title);
}

// ---------- rental bookings ----------
async function overlapping(listingId, start, end, exceptId) {
  let q = sb.from('bookings').select('id', { count: 'exact', head: true }).eq('listing_id', listingId).eq('status', 'accepted').lte('start_date', end).gte('end_date', start);
  if (exceptId) q = q.neq('id', exceptId);
  return cnt(q);
}
// Owner accepts or declines a request, from the app or from the buttons in their Telegram message.
async function respondBooking(id, me, action, note) {
  const b = await run(sb.from('bookings').select(BSEL).eq('id', id).maybeSingle());
  if (!b) fail(404, 'not_found');
  if (b.owner_id !== me.id && !me.is_admin) fail(403, 'forbidden');
  if (b.status !== 'requested') fail(400, 'state');
  const title = esc(b.listing.title), when = dateRange(b.start_date, b.end_date);
  const ownerNote = String(note || '').trim().slice(0, 300);
  if (action === 'accept') {
    if (await overlapping(b.listing_id, b.start_date, b.end_date, b.id)) fail(400, 'dates_taken');
    await run(sb.from('bookings').update({ status: 'accepted', owner_note: ownerNote, responded_at: now() }).eq('id', b.id));
    const owner = await run(sb.from('users').select('name,username,phone').eq('id', b.owner_id).single());
    const contact = owner.username ? `@${owner.username}` : owner.phone ? owner.phone : 'the owner in the app';
    await notify(b.renter_id, `🎉 Booking confirmed: <b>${title}</b>, ${when}.${ownerNote ? `\n“${esc(ownerNote)}”` : ''}\nContact ${esc(contact)} to arrange pick-up, the deposit and payment. Check the car, the bolo and the insurance before you drive off.`, `L${b.listing_id}`);
    // Other requests for the same dates can no longer be accepted.
    const clash = await run(sb.from('bookings').update({ status: 'declined', owner_note: 'Those dates were booked by someone else.', responded_at: now() })
      .eq('listing_id', b.listing_id).eq('status', 'requested').lte('start_date', b.end_date).gte('end_date', b.start_date).select('renter_id'));
    for (const c of clash) await notify(c.renter_id, `Sorry, <b>${title}</b> was booked by someone else for those dates. Try other dates or another car.`, 'R');
  } else if (action === 'decline') {
    await run(sb.from('bookings').update({ status: 'declined', owner_note: ownerNote, responded_at: now() }).eq('id', b.id));
    await notify(b.renter_id, `Your booking request for <b>${title}</b> (${when}) was declined.${ownerNote ? `\n“${esc(ownerNote)}”` : ''}`, 'R');
  } else fail(400, 'action');
  if (b.owner_id !== me.id) await logAction(me, `${action}_booking`, b.id, b.listing.title);
  return b;
}

// ---------- price trends, valuation and the weekly price index ----------
const median = (a) => (a.length ? pct([...a].sort((x, y) => x - y), 0.5) : null);
const monthKey = (iso) => String(iso).slice(0, 7);
// Monthly asking prices (cars listed) and selling prices for a make/model, within two years of `year`.
async function trendFor({ brand, model, year }) {
  const b = clean(brand), m = clean(model);
  if (!b || !m) return { months: [], change_3m: null };
  const y = parseInt(year, 10) || null;
  let q = sb.from('listings').select('price,sold_price,approved_at,sold_at,status').eq('kind', 'sale').in('status', ['approved', 'sold'])
    .ilike('brand', b).ilike('model', `%${m}%`).gte('approved_at', ago(400));
  if (y) q = q.gte('year', y - 2).lte('year', y + 2);
  const rows = await run(q.limit(2000));
  const months = [];
  const d = new Date();
  for (let i = 11; i >= 0; i--) months.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  const out = months.map((mk) => {
    const ask = rows.filter((r) => monthKey(r.approved_at) === mk).map((r) => r.price);
    const sold = rows.filter((r) => r.sold_at && monthKey(r.sold_at) === mk).map((r) => r.sold_price || r.price);
    return { month: mk, asking: median(ask), asking_n: ask.length, sold: median(sold), sold_n: sold.length };
  });
  // Change over three months, from the last month with prices against the months three before it.
  const withData = out.filter((x) => x.asking);
  let change_3m = null;
  if (withData.length >= 2) {
    const last = withData[withData.length - 1];
    const prev = withData.filter((x) => x.month <= months[Math.max(0, months.indexOf(last.month) - 3)]).pop();
    if (prev && prev !== last) change_3m = Math.round(((last.asking - prev.asking) / prev.asking) * 100);
  }
  return { months: out, change_3m, count: rows.length };
}

// "What is my car worth?": real sales first, then the admin guide, then current asking prices.
async function valuation({ brand, model, year, mileage }) {
  const b = clean(brand), m = clean(model), y = parseInt(year, 10) || null;
  const km = mileage === '' || mileage === undefined || mileage === null ? null : parseInt(String(mileage).replace(/[^\d]/g, ''), 10);
  if (!b || !m || !y) fail(400, 'missing_car');
  let cq = sb.from('listings').select(LSEL).eq('kind', 'sale').eq('status', 'approved').ilike('brand', b).ilike('model', `%${m}%`).gte('year', y - 2).lte('year', y + 2);
  const s = await settings();
  const [guide, comps, trend, market] = await Promise.all([guideFor({ brand: b, model: m, year: y, mileage: km }), run(cq.order('approved_at', { ascending: false }).limit(60)), trendFor({ brand: b, model: m, year: y }), featureOn(s, 'market_prices') ? marketFor(FCTX, { brand: b, model: m, year: y }).catch(() => null) : null]);
  let base = null, basis = null, count = 0;
  if (guide.band) { base = guide.band; basis = 'sales_band'; count = guide.band.count; }
  else if (guide.sold) { base = guide.sold; basis = 'sales'; count = guide.sold.count; }
  else if (guide.entries?.[0]) { const e = guide.entries[0]; base = { low: e.low, high: e.high, median: Math.round((e.low + e.high) / 2) }; basis = 'guide'; }
  else if (comps.length + (market?.asking?.count || 0) >= 2) {
    // Asking prices (on Mekina360 and, with Market prices on, other Ethiopian listings) are usually above what cars sell for, so take 5% off.
    const st = priceStats([...comps.map((c) => c.price), ...(market?.asking?.prices || [])]);
    base = { low: Math.round(st.low * 0.95), median: Math.round(st.median * 0.95), high: Math.round(st.high * 0.95) };
    basis = market?.asking ? 'asking_web' : 'asking'; count = comps.length + (market?.asking?.count || 0);
  }
  const marketOut = market ? { asking: market.asking ? { count: market.asking.count, sources: market.asking.sources, low: market.asking.low, median: market.asking.median, high: market.asking.high } : null, new_price: market.new_price || null } : null;
  if (!base) return { estimate: null, comps: [], trend, market: marketOut };
  // Adjust for mileage against similar cars (about 3% per 20,000 km), unless the estimate already matches the mileage band.
  let adjust = 0;
  const kms = comps.map((c) => c.mileage).filter((x) => x || x === 0);
  if (basis !== 'sales_band' && km !== null && kms.length >= 2) adjust = Math.max(-0.2, Math.min(0.15, (-(km - median(kms)) / 20000) * 0.03));
  const f = (v) => Math.round((v * (1 + adjust)) / 1000) * 1000;
  return {
    estimate: { low: f(base.low), mid: f(base.median), high: f(base.high), basis, count, adjust_pct: Math.round(adjust * 100) },
    comps: comps.slice(0, 6).map(({ msg_id, ...r }) => r), trend, market: marketOut,
  };
}

// Weekly channel post: typical asking prices for the most-listed models, last 30 days against the 30 before.
async function priceIndex() {
  const rows = await run(sb.from('listings').select('brand,model,year,price,approved_at,kind').in('status', ['approved', 'sold']).gte('approved_at', ago(60)).limit(5000));
  const s = await settings();
  const web = featureOn(s, 'market_prices') ? await run(sb.from('market_prices').select('brand,model,year,price,seen_at,condition').gte('seen_at', ago(60)).neq('condition', 'dealer').limit(20000)).catch(() => []) : [];
  const sale = [...rows, ...web.map((w) => ({ ...w, approved_at: w.seen_at, kind: 'sale' }))].filter((r) => r.kind !== 'rent' && r.brand && r.model && r.year);
  const g = new Map();
  for (const r of sale) {
    const yb = yearBand(r.year), k = `${r.brand.toLowerCase()}|${r.model.toLowerCase()}|${yb}`;
    if (!g.has(k)) g.set(k, { name: `${r.brand} ${r.model} ${yearBandLabel(yb)}`, now: [], before: [] });
    (r.approved_at >= ago(30) ? g.get(k).now : g.get(k).before).push(r.price);
  }
  const items = [...g.values()].filter((x) => x.now.length >= 3).map((x) => ({
    name: x.name, count: x.now.length, median: median(x.now),
    change: x.before.length >= 2 ? Math.round(((median(x.now) - median(x.before)) / median(x.before)) * 100) : null,
  })).sort((a, b) => b.count - a.count).slice(0, 8);
  const week = rows.filter((r) => r.approved_at >= ago(7));
  const short = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(2).replace(/\.?0+$/, '')}M` : `${Math.round(v / 1000)}K`);
  const arrow = (c) => (c === null ? '🆕' : c >= 2 ? '🔺' : c <= -2 ? '🔻' : '➖');
  const text = [
    `📊 <b>Mekina360 Price Index</b> · week of ${niceDate(today())}`,
    'Typical asking prices on Mekina360, last 30 days vs the 30 days before:',
    '',
    ...items.map((x) => `${arrow(x.change)} ${esc(x.name)}: <b>${short(x.median)} birr</b>${x.change === null ? '' : ` (${x.change > 0 ? '+' : ''}${x.change}%)`}`),
    '',
    `🚗 ${week.filter((r) => r.kind !== 'rent').length} cars listed for sale this week · 🔑 ${week.filter((r) => r.kind === 'rent').length} for rent`,
    'Check what your car is worth in the app 👇',
  ].join('\n');
  return { items, text };
}
async function postPriceIndex() {
  const idx = await priceIndex();
  if (idx.items.length < 3 || !env.CHANNEL_ID) return { posted: false, ...idx };
  const r = await tg('sendMessage', { chat_id: env.CHANNEL_ID, text: idx.text, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: '💰 What is my car worth?', url: deepLink('W') }], [{ text: '📊 Price guide', url: deepLink('G') }]] } });
  if (r.ok) await run(sb.from('settings').upsert({ key: 'price_index_last', value: today() }));
  return { posted: !!r.ok, ...idx };
}

// ---------- validation ----------
const OPT = { transmission: TRANSMISSIONS, fuel: FUELS, drive: DRIVES, duty: DUTY, libre: LIBRE, accident: ACCIDENTS, service_history: SERVICE, rent_mode: RENT_MODES, charging: CHARGING };
const MAX_PRICE = 2_000_000_000;
function validate(b, s, ownerId, partial, current = {}, opts = {}) {
  const out = {};
  // Sale or rental is fixed when the listing is created.
  const kind = partial ? (current.kind || 'sale') : (b.kind === 'rent' ? 'rent' : 'sale');
  if (!partial) out.kind = kind;
  const rent = kind === 'rent';
  const str = (k, max) => { if (b[k] !== undefined) out[k] = String(b[k] ?? '').trim().slice(0, max); };
  str('title', 80); str('brand', 40); str('model', 60); str('descr', 2000); str('area', 60); str('city', 40);
  str('engine_size', 20); str('color', 30); str('plate_region', 40); str('battery_warranty', 60);
  if (rent) str('rent_terms', 500);
  const cats = rent ? s.rent_categories : s.categories;
  if (b.category !== undefined) { if (!cats.includes(b.category)) fail(400, 'invalid_category'); out.category = b.category; }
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
  int('battery_health', 1, 100, 'invalid_battery_health');
  int('range_km', 10, 2000, 'invalid_range_km');
  if (rent) {
    int('rent_weekly', 1, MAX_PRICE, 'invalid_price');
    int('rent_monthly', 1, MAX_PRICE, 'invalid_price');
    int('driver_fee', 0, 1_000_000, 'invalid_price');
    int('delivery_fee', 0, 1_000_000, 'invalid_price');
    int('deposit', 0, MAX_PRICE, 'invalid_price');
    int('min_days', 1, 90, 'invalid_min_days');
    if (out.min_days === null) out.min_days = 1;
    if (b.delivery !== undefined) out.delivery = !!b.delivery;
    if (b.airport !== undefined) out.airport = !!b.airport;
  }
  for (const [k, list] of Object.entries(OPT)) {
    if (b[k] === undefined || (k === 'rent_mode' && !rent)) continue;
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
  const vehicle = rent || !isPartsCategory(m.category);
  if (rent && !partial && !m.rent_mode) out.rent_mode = 'self';
  if (vehicle) {
    if (!partial || ['brand', 'model', 'year', 'mileage', 'category'].some((k) => k in out)) {
      if (!m.brand) fail(400, 'missing_make');
      if (!m.model) fail(400, 'missing_model');
      if (!m.year) fail(400, 'missing_year');
      if (!rent && (m.mileage === null || m.mileage === undefined)) fail(400, 'missing_mileage');
    }
    if (!partial && !m.fuel) fail(400, 'missing_fuel');
    if (!partial && !m.transmission && !isTwoOrThreeWheeler(m.category)) fail(400, 'missing_transmission');
    if (!m.body_type && (!partial || 'category' in out)) out.body_type = bodyForCategory(m.category) || null;
    // The title defaults to "2015 Toyota Vitz"; sellers may write their own.
    if ((!partial && !out.title) || (partial && 'title' in out && !out.title)) out.title = carName(m).slice(0, 80);
  }
  validateExtra(b, s, ownerId, out, { partial, current, rent, vehicle, photoBase: photoBase(), fail, lenient: opts.lenient });
  if (out.title !== undefined && out.title.length < 3) fail(400, 'invalid_title');
  if (!partial) for (const k of ['title', 'category', 'price', 'photos']) if (out[k] === undefined) fail(400, `missing_${k}`);
  return out;
}

// ---------- shared reads ----------
const LSEL = '*, seller:users!listings_seller_id_fkey(id,name,username,verified,delala_verified,business_verified,pro_until)';
const BSEL = '*, listing:listings(id,title,price,photos,status,kind,rent_mode,driver_fee,delivery,delivery_fee,airport,rent_weekly,rent_monthly), renter:users!bookings_renter_id_fkey(id,name,username), owner:users!bookings_owner_id_fkey(id,name,username)';
// Today's date in Addis Ababa (YYYY-MM-DD).
const today = () => new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));
const niceDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dateRange = (a, b) => (a === b ? niceDate(a) : `${niceDate(a)} – ${niceDate(b)}`);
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
  const [active, sold, resp] = await Promise.all([
    cnt(sb.from('listings').select('id', { count: 'exact', head: true }).eq('seller_id', id).eq('status', 'approved')),
    cnt(sb.from('listings').select('id', { count: 'exact', head: true }).eq('seller_id', id).eq('status', 'sold')),
    run(sb.from('offers').select('created_at,responded_at').eq('seller_id', id).not('responded_at', 'is', null).order('created_at', { ascending: false }).limit(30)),
  ]);
  const hrs = resp.map((o) => (new Date(o.responded_at) - new Date(o.created_at)) / 36e5).sort((a, b) => a - b);
  return { active, sold, response_hours: hrs.length >= 2 ? Math.round(pct(hrs, 0.5) * 10) / 10 : null };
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

// Search words used to filter price-guide groups.
const STOP = new Set(['for', 'a', 'an', 'the', 'used', 'good', 'any', 'to', 'and', 'or', 'in', 'with']);
const tokens = (s) => String(s || '').toLowerCase().split(/[^a-z0-9ሀ-፿]+/).filter((t) => t.length >= 2 && !STOP.has(t));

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

// ---------- listing comments ----------
const USEL = (fk) => `user:users!${fk}(id,name,username,verified,is_admin)`;
const CSEL = `*, ${USEL('comments_user_id_fkey')}`;
const FLAG_TABLES = { comment: 'comments' };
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
// ---------- personalisation ("For you", similar cars) ----------
// Logs a signal about what this person is interested in. Never blocks or breaks the request.
async function track(me, kind, listingId, q) {
  if (me.guest) return;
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
    run(sb.from('listings').select(LSEL).eq('status', 'approved').eq('kind', anchor.kind || 'sale').eq('category', anchor.category).neq('id', anchor.id).order('approved_at', { ascending: false }).limit(150)),
    anchor.brand ? run(sb.from('listings').select(LSEL).eq('status', 'approved').eq('kind', anchor.kind || 'sale').ilike('brand', clean(anchor.brand) || '-').neq('id', anchor.id).order('approved_at', { ascending: false }).limit(80)) : [],
  ]);
  const seen = new Set(exclude.map(Number));
  const pool = [...new Map([...sameCat, ...sameBrand].filter((l) => !seen.has(l.id)).map((l) => [l.id, l])).values()];
  return rankSimilar(anchor, pool).slice(0, limit).map(({ msg_id, ...r }) => r);
}

// ---------- routes ----------
const publicSettings = (s) => ({
  categories: s.categories, makes: s.makes, plate_regions: s.plate_regions, rules: s.rules, announcement: s.announcement, min_photos: s.min_photos, max_photos: s.max_photos,
  support_username: s.support_username, comments_enabled: s.comments_enabled, rent_categories: s.rent_categories, rent_rules: s.rent_rules,
  fuel_petrol: s.fuel_petrol, fuel_diesel: s.fuel_diesel, power_home: s.power_home, power_public: s.power_public,
  loan_rate: s.loan_rate, loan_min_down: s.loan_min_down, loan_max_months: s.loan_max_months, finance_partners: s.finance_partners, low_km_per_year: s.low_km_per_year,
  ...publicFeatures(s),
});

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
  // Admin routes: full admins, or staff with the permission that route needs (lib/staff.js).
  if (seg[0] === 'admin' && !me.is_admin) {
    const need = routePerm(seg, req.method);
    const ok = need === 'any' || need === 'settings' ? isStaff(me) : need ? can(me, need) : false;
    if (!ok) fail(403, 'admin');
  }

  // ----- session -----
  if (is('GET', 'me')) {
    const s = await settings();
    if (me.guest) {
      return { user: { id: 0, guest: true, name: 'Guest', is_admin: false, has_phone: false }, settings: publicSettings(s), bot: botName, offers_waiting: 0, bookings_waiting: 0 };
    }
    const pending = await cnt(sb.from('offers').select('id', { count: 'exact', head: true }).eq('seller_id', me.id).eq('status', 'pending'));
    const countered = await cnt(sb.from('offers').select('id', { count: 'exact', head: true }).eq('buyer_id', me.id).eq('status', 'countered'));
    const bookings = await cnt(sb.from('bookings').select('id', { count: 'exact', head: true }).eq('owner_id', me.id).eq('status', 'requested'));
    return {
      user: { id: me.id, name: me.name, username: me.username, verified: me.verified, is_admin: me.is_admin, has_phone: !!me.phone, created_at: me.created_at, pro: isPro(me), pro_until: me.pro_until || null, delala_verified: !!me.delala_verified, business_verified: !!me.business_verified, org_name: me.org_name || '', garage_id: me.garage_id || null, lang: me.lang || null, staff_role: me.is_admin ? 'admin' : me.staff_role || null, perms: me.is_admin ? PERM_KEYS : can(me) ? me.staff_perms : [] },
      settings: publicSettings(s),
      bot: botName, offers_waiting: pending + countered, bookings_waiting: bookings,
    };
  }

  // Language for the app and the bot ('am' or 'en').
  if (is('POST', 'me/lang')) {
    const l = B.lang === 'am' ? 'am' : 'en';
    await run(sb.from('users').update({ lang: l }).eq('id', me.id));
    return { lang: l };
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
    let q = Q.verified || Q.business || Q.brokers
      ? sb.from('listings').select('*, seller:users!listings_seller_id_fkey!inner(id,name,username,verified,delala_verified,business_verified,pro_until)').eq(Q.business ? 'seller.business_verified' : Q.brokers ? 'seller.delala_verified' : 'seller.verified', true)
      : sb.from('listings').select(LSEL);
    if (Q.saved) {
      if (me.guest) fail(401, 'login_required');
      const f = await run(sb.from('favs').select('listing_id').eq('user_id', me.id));
      q = q.in('id', f.length ? f.map((x) => x.listing_id) : [0]).in('status', ['approved', 'sold']);
    } else q = q.eq('status', 'approved').eq('kind', Q.kind === 'rent' ? 'rent' : 'sale');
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
    if (Q.negotiable) q = q.eq('negotiable', true);
    if (Q.soh_min) q = q.gte('battery_health', n(Q.soh_min));
    if (Q.range_min) q = q.gte('range_km', n(Q.range_min));
    if (Q.mode === 'self') q = q.in('rent_mode', ['self', 'both']);
    if (Q.mode === 'driver') q = q.in('rent_mode', ['driver', 'both']);
    if (Q.delivery) q = q.eq('delivery', true);
    if (Q.airport) q = q.eq('airport', true);
    if (Q.drivers) q = q.eq('for_drivers', true);
    if (Q.own) q = q.eq('rent_to_own', true);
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
      const grouped = Q.kind === 'rent' ? ranked : groupListings(s, ranked);
      const rows = grouped.slice(page * 30, page * 30 + 30);
      return { items: await withFavs(rows, me), more: grouped.length > page * 30 + 30, personalised: s.personalized_feed };
    }
    if (Q.sort === 'price_asc') q = q.order('price', { ascending: true });
    else if (Q.sort === 'price_desc') q = q.order('price', { ascending: false });
    else if (Q.sort === 'year_desc') q = q.order('year', { ascending: false, nullsFirst: false });
    else if (Q.sort === 'km_asc') q = q.order('mileage', { ascending: true, nullsFirst: false });
    else q = q.order('featured', { ascending: false }).order('approved_at', { ascending: false, nullsFirst: false });
    const rows = await run(q.range(page * 30, page * 30 + 29));
    return { items: await withFavs(Q.kind === 'rent' ? rows : groupListings(await settings(), rows), me), more: rows.length === 30 };
  }

  if ((p = is('GET', 'listings/:id'))) {
    const [l] = await Promise.all([getListing(p.id), settings()]);
    const own = l.seller_id === me.id;
    if (!['approved', 'sold', 'paused'].includes(l.status) && !own && !isMod(me)) fail(404, 'not_found');
    if (!own) await Promise.all([sb.rpc('bump_views', { lid: l.id }), track(me, 'view', l.id)]);
    const rent = isRent(l);
    const [fav, myOffer, offers, guide, stats, seller, booked, myBooking, bookings] = await Promise.all([
      run(sb.from('favs').select('listing_id').eq('user_id', me.id).eq('listing_id', l.id)),
      own || rent ? null : run(sb.from('offers').select('*').eq('listing_id', l.id).eq('buyer_id', me.id).order('created_at', { ascending: false }).limit(1)),
      !rent && (own || isMod(me)) ? run(sb.from('offers').select(OSEL).eq('listing_id', l.id).order('created_at', { ascending: false })) : null,
      rent ? null : guideFor(l),
      sellerStats(l.seller_id),
      run(sb.from('users').select('phone,created_at').eq('id', l.seller_id).single()),
      rent ? run(sb.from('bookings').select('start_date,end_date').eq('listing_id', l.id).eq('status', 'accepted').gte('end_date', today()).order('start_date')) : null,
      rent && !own ? run(sb.from('bookings').select('*').eq('listing_id', l.id).eq('renter_id', me.id).in('status', ['requested', 'accepted']).gte('end_date', today()).order('created_at', { ascending: false }).limit(1)) : null,
      rent && (own || isMod(me)) ? run(sb.from('bookings').select(BSEL).eq('listing_id', l.id).order('start_date', { ascending: true }).limit(100)) : null,
    ]);
    const { msg_id, ...rest } = l;
    const source = l.broker && (own || isMod(me)) ? await run(sb.from('listing_sources').select('url,owner_note,imported_at').eq('listing_id', l.id).maybeSingle()) : null;
    const extras = await listingExtras(FCTX, l, me, await settings(), Q);
    if (!(own || isMod(me))) { delete rest.chassis; delete rest.proof_photo; delete rest.proof_code; delete rest.libre_photo; delete rest.photo_hashes; }
    return {
      ...rest, ...extras, fav: fav.length > 0, own, source,
      my_offer: myOffer?.[0] || null, offers, booked, my_booking: myBooking?.[0] || null, bookings,
      guide, seller: { ...l.seller, ...stats, created_at: seller.created_at },
      contact: me.guest ? { login: true } : { username: l.seller.username, phone: l.show_phone || isMod(me) ? seller.phone : null },
      share_url: deepLink(`L${l.id}`), web_url: APP_URL ? `${APP_URL}${listingPath(l)}` : null,
    };
  }

  if (is('GET', 'guide')) return guideFor(Q);
  if (is('GET', 'trend')) return trendFor(Q);
  if (is('GET', 'value')) return valuation(Q);

  // ----- rentals -----
  if ((p = is('POST', 'listings/:id/pause'))) {
    const l = await getListing(p.id);
    if (l.seller_id !== me.id && !me.is_admin) fail(403, 'forbidden');
    if (!isRent(l)) fail(400, 'not_rent');
    const pause = B.paused !== false;
    if (pause ? l.status !== 'approved' : l.status !== 'paused') fail(400, 'state');
    const [row] = await run(sb.from('listings').update({ status: pause ? 'paused' : 'approved', updated_at: now() }).eq('id', l.id).select());
    await syncCaption(row, pause);
    return { ok: true };
  }
  if ((p = is('POST', 'listings/:id/bookings'))) {
    const l = await getListing(p.id);
    if (!isRent(l)) fail(400, 'not_rent');
    if (l.status !== 'approved') fail(400, 'not_live');
    if (l.seller_id === me.id) fail(400, 'own_listing');
    const start = String(B.start || ''), end = String(B.end || '');
    if (!isDate(start) || !isDate(end) || end < start) fail(400, 'invalid_dates');
    if (start < today()) fail(400, 'past_dates');
    const days = rentalDays(start, end);
    if (days > 365) fail(400, 'invalid_dates');
    if (days < (l.min_days || 1)) fail(400, 'min_days');
    if (await overlapping(l.id, start, end)) fail(400, 'dates_taken');
    await bookingCheck(FCTX, l, B, await settings());
    const with_driver = l.rent_mode === 'driver' || (l.rent_mode === 'both' && !!B.with_driver);
    const delivery = !!l.delivery && !!B.delivery, airport = !!l.airport && !!B.airport;
    const q = rentalQuote(l, { days, driver: with_driver, delivery });
    const note = String(B.note || '').trim().slice(0, 300);
    if (!me.is_admin && await cnt(sb.from('bookings').select('id', { count: 'exact', head: true }).eq('renter_id', me.id).gte('created_at', ago(1))) >= 15) fail(429, 'slow_down');
    const open = await run(sb.from('bookings').select('id').eq('listing_id', l.id).eq('renter_id', me.id).eq('status', 'requested'));
    if (open.length) await run(sb.from('bookings').update({ status: 'cancelled' }).in('id', open.map((x) => x.id)));
    const [row] = await run(sb.from('bookings').insert({ listing_id: l.id, renter_id: me.id, owner_id: l.seller_id, start_date: start, end_date: end, with_driver, delivery, airport, note, quote: q.total }).select());
    await track(me, 'offer', l.id);
    const lines = [
      `📅 <b>Booking request</b> for <b>${esc(l.title)}</b>`,
      `${dateRange(start, end)} · ${days} day${days === 1 ? '' : 's'}`,
      [with_driver ? '🧑‍✈️ With driver' : '🔑 Self-drive', delivery && '🚚 Delivery', airport && '✈️ Airport pickup'].filter(Boolean).join(' · '),
      `💰 About ${birr(q.total)}`,
      `👤 ${esc(me.name)}${me.username ? ` (@${me.username})` : ''}`,
      note ? `“${esc(note)}”` : null,
    ].filter(Boolean).join('\n');
    await tg('sendMessage', { chat_id: l.seller_id, text: lines, parse_mode: 'HTML', reply_markup: { inline_keyboard: [
      [{ text: '✅ Accept', callback_data: `bk:a:${row.id}` }, { text: '❌ Decline', callback_data: `bk:d:${row.id}` }],
      ...(APP_URL ? [[{ text: 'Open in app', web_app: { url: `${APP_URL}/?open=O` } }]] : []),
    ] } });
    return { ok: true, id: row.id, quote: q };
  }
  if (is('GET', 'bookings')) {
    const [received, sent] = await Promise.all([
      run(sb.from('bookings').select(BSEL).eq('owner_id', me.id).order('created_at', { ascending: false }).limit(100)),
      run(sb.from('bookings').select(BSEL).eq('renter_id', me.id).order('created_at', { ascending: false }).limit(100)),
    ]);
    return { received, sent };
  }
  if ((p = is('POST', 'bookings/:id/respond'))) {
    await respondBooking(p.id, me, B.action, B.note);
    return { ok: true };
  }
  if ((p = is('POST', 'bookings/:id/cancel'))) {
    const b = await run(sb.from('bookings').select(BSEL).eq('id', p.id).maybeSingle());
    if (!b || (b.renter_id !== me.id && b.owner_id !== me.id)) fail(404, 'not_found');
    if (!['requested', 'accepted'].includes(b.status) || (b.owner_id === me.id && b.status !== 'accepted')) fail(400, 'state');
    await run(sb.from('bookings').update({ status: 'cancelled', responded_at: now() }).eq('id', b.id));
    const other = b.renter_id === me.id ? b.owner_id : b.renter_id;
    await notify(other, `❌ The booking for <b>${esc(b.listing.title)}</b> (${dateRange(b.start_date, b.end_date)}) was cancelled by ${b.renter_id === me.id ? 'the renter' : 'the owner'}.`, 'O');
    return { ok: true };
  }

  // ----- car loans -----
  if (is('POST', 'finance-requests')) {
    const s = await settings();
    const int = (v) => parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10) || 0;
    const price = int(B.price), down = int(B.down_payment), months = int(B.months);
    if (!(price > 0 && price < MAX_PRICE)) fail(400, 'invalid_price');
    if (down < Math.round((price * s.loan_min_down) / 100) || down >= price) fail(400, 'invalid_down');
    if (!(months >= 6 && months <= s.loan_max_months)) fail(400, 'invalid_months');
    if (!me.phone) fail(400, 'phone');
    await slowDown('finance_requests', me, 3, 1);
    const listing_id = parseInt(B.listing_id, 10) || null;
    const row = { user_id: me.id, listing_id, price, down_payment: down, months, monthly_income: int(B.monthly_income) || null,
      employment: String(B.employment || '').slice(0, 80), note: String(B.note || '').trim().slice(0, 500) };
    await run(sb.from('finance_requests').insert(row));
    await notifyAdmins(`💳 <b>Car loan request</b>\n${esc(me.name)}${me.username ? ` (@${me.username})` : ''} · ${esc(me.phone)}\nCar price ${birr(price)}, down payment ${birr(down)}, ${months} months${row.monthly_income ? `\nIncome ${birr(row.monthly_income)}/month` : ''}${row.employment ? ` · ${esc(row.employment)}` : ''}`, 'A', 'partners');
    return { ok: true };
  }

  // ----- garages -----
  if (is('GET', 'garages')) {
    let q = sb.from('garages').select('*').eq('hidden', false).order('ev', { ascending: false }).order('name').limit(300);
    if (Q.ev) q = q.eq('ev', true);
    const t = clean(Q.q);
    if (t) q = q.or(`name.ilike.%${t}%,area.ilike.%${t}%,city.ilike.%${t}%,makes.ilike.%${t}%,services.ilike.%${t}%`);
    return run(q);
  }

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
    const s = await settings();
    return { entries: await run(q), sales: await soldGroups(Q.q, Q.cat), market: featureOn(s, 'market_prices') ? await marketGroups(FCTX, { q: t }).catch(() => []) : [] };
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
    if (me.is_admin && B.proof_ok !== undefined) v.proof_ok = !!B.proof_ok;
    if (own && l.status === 'rejected') { v.status = 'pending'; v.reject_reason = null; }
    if (v.proof_photo && v.proof_photo !== l.proof_photo) { v.proof_code = me.proof_code || null; v.proof_ok = false; }
    const [row] = await run(sb.from('listings').update({ ...v, updated_at: now() }).eq('id', l.id).select());
    if (['chassis', 'mileage', 'photos', 'export_km'].some((k) => k in v)) await afterSave(FCTX, row, s);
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
    if (!error) await notifyAdmins(`⚑ Report on <b>${esc(l.title)}</b>${reason ? `: ${esc(reason)}` : ''}`, 'A', 'moderate');
    return { ok: true };
  }

  if (is('GET', 'my/listings')) {
    const rows = await run(sb.from('listings').select('*').eq('seller_id', me.id).neq('status', 'removed').order('created_at', { ascending: false }));
    const ids = rows.map((r) => r.id);
    const offs = ids.length ? await run(sb.from('offers').select('listing_id').in('listing_id', ids).eq('status', 'pending')) : [];
    const om = {}; offs.forEach((o) => { om[o.listing_id] = (om[o.listing_id] || 0) + 1; });
    return rows.map(({ msg_id, ...r }) => ({ ...r, pending_offers: om[r.id] || 0 }));
  }

  // ----- offers -----
  if ((p = is('POST', 'listings/:id/offers'))) {
    const l = await getListing(p.id);
    if (isRent(l)) fail(400, 'rent_listing');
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
        await notify(o.buyer_id, `🎉 Your offer of ${birr(o.amount)} on <b>${title}</b> was accepted. Contact ${contact} to arrange a test drive, check the libre and have a mechanic look before paying.`, 'O');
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
    const [pending, live, sold, rejected, reports, users, newUsers, newListings, offers7, sales, cats, top, flags, rentals, bookingsWaiting, bookings7, financeNew] = await Promise.all([
      c(L().eq('status', 'pending')), c(L().eq('status', 'approved')), c(L().eq('status', 'sold')), c(L().eq('status', 'rejected')),
      c(sb.from('reports').select('id', { count: 'exact', head: true }).eq('resolved', false)),
      c(sb.from('users').select('id', { count: 'exact', head: true })),
      c(sb.from('users').select('id', { count: 'exact', head: true }).gte('created_at', ago(7))),
      c(L().gte('created_at', ago(7))),
      c(sb.from('offers').select('id', { count: 'exact', head: true }).gte('created_at', ago(7))),
      run(sb.from('listings').select('sold_price,price').eq('status', 'sold').gte('sold_at', ago(30)).limit(2000)),
      run(sb.from('listings').select('category').eq('status', 'approved').eq('kind', 'sale').limit(5000)),
      run(sb.from('listings').select('id,title,views,price,brand').eq('status', 'approved').order('views', { ascending: false }).limit(5)),
      c(sb.from('flags').select('id', { count: 'exact', head: true }).eq('resolved', false)),
      c(L().eq('status', 'approved').eq('kind', 'rent')),
      c(sb.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'requested')),
      c(sb.from('bookings').select('id', { count: 'exact', head: true }).gte('created_at', ago(7))),
      c(sb.from('finance_requests').select('id', { count: 'exact', head: true }).eq('status', 'new')),
    ]);
    const byCat = {};
    cats.forEach((r) => { byCat[r.category] = (byCat[r.category] || 0) + 1; });
    return {
      pending, live, sold, rejected, reports, flags, rentals, bookings_waiting: bookingsWaiting, bookings_7d: bookings7, finance_new: financeNew, users, new_users: newUsers, new_listings: newListings, offers_7d: offers7,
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
    if (Q.kind === 'sale' || Q.kind === 'rent') q = q.eq('kind', Q.kind);
    if (Q.broker) q = q.eq('broker', true);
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
    fd.append('caption', `Mekina360 users: ${rows.length} total, ${rows.filter((u) => u.phone).length} with a phone number.`);
    fd.append('document', new Blob(['\ufeff' + csv], { type: 'text/csv' }), `mekina360-users-${now().slice(0, 10)}.csv`);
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
  // ----- staff (full admins only: routePerm gives 'staff' to nobody else) -----
  if (is('GET', 'admin/staff')) {
    const rows = await run(sb.from('users').select('id,name,username,phone,staff_role,staff_perms,staff_since,last_seen,banned').not('staff_role', 'is', null).order('staff_since', { ascending: false }));
    const admins = await run(sb.from('users').select('id,name,username,last_seen').eq('is_admin', true));
    return { staff: rows.filter((u) => u.staff_role && !u.is_admin), admins: admins.filter((a) => a.is_admin !== false), roles: ROLES };
  }
  if ((p = is('POST', 'admin/staff/:id'))) {
    const u = await run(sb.from('users').select('*').eq('id', p.id).maybeSingle());
    if (!u) fail(404, 'not_found');
    if (u.is_admin) fail(400, 'already_admin');
    if (u.banned) fail(400, 'banned');
    if (B.remove) {
      await run(sb.from('users').update({ staff_role: null, staff_perms: null, staff_since: null }).eq('id', u.id));
      await logAction(me, 'staff_remove', u.id, u.staff_role || '');
      if (u.staff_role) await tg('sendMessage', { chat_id: u.id, parse_mode: 'HTML', text: '👋 Your Mekina360 staff access has ended. Thank you for your help!' });
      return { ok: true };
    }
    const role = ROLES.some((r) => r[0] === B.role) ? B.role : 'custom';
    const perms = cleanPerms(B.perms && B.perms.length ? B.perms : rolePerms(role));
    if (!perms.length) fail(400, 'no_permissions');
    const isNew = !u.staff_role;
    await run(sb.from('users').update({ staff_role: role, staff_perms: perms, ...(isNew ? { staff_since: now() } : {}) }).eq('id', u.id));
    await logAction(me, isNew ? 'staff_add' : 'staff_change', u.id, `${role}: ${perms.join(', ')}`);
    const label = role === 'custom' ? 'Staff' : roleLabel(role);
    await tg('sendMessage', { chat_id: u.id, parse_mode: 'HTML',
      text: `${isNew ? '🎉' : '🔧'} <b>${isNew ? `You’re now ${esc(label)} at Mekina360` : `Your Mekina360 access changed: ${esc(label)}`}</b>\nOpen the dashboard from the button below. You’ll also get alerts here for your part of the work.`,
      ...(APP_URL ? { reply_markup: { inline_keyboard: [[{ text: '🛠 Open the dashboard', web_app: { url: `${APP_URL}/?open=A` } }]] } } : {}) });
    return { ok: true, role, perms };
  }
  if ((p = is('POST', 'admin/users/:id'))) {
    const u = await run(sb.from('users').select('*').eq('id', p.id).maybeSingle());
    if (!u) fail(404, 'not_found');
    const patch = {};
    for (const k of ['verified', 'banned', 'is_admin']) if (B[k] !== undefined) patch[k] = !!B[k];
    // Support staff can verify or block ordinary users; only admins change admins or other staff.
    if (!me.is_admin && ('is_admin' in patch || u.is_admin || u.staff_role)) fail(403, 'admin');
    if (u.id === me.id && (patch.banned || patch.is_admin === false)) fail(400, 'self');
    await run(sb.from('users').update(patch).eq('id', u.id));
    if (patch.banned) {
      const live = await run(sb.from('listings').select('*').eq('seller_id', u.id).in('status', ['pending', 'approved']));
      for (const l of live) { await run(sb.from('listings').update({ status: 'removed' }).eq('id', l.id)); await unpublish(l); }
    }
    if (patch.verified && !u.verified) await notify(u.id, '✅ You are now a verified seller on Mekina360. Your listings show the Verified seller badge.');
    await logAction(me, 'update_user', u.id, `${u.name}: ${JSON.stringify(patch)}`);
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
    if (!me.is_admin) for (const k of Object.keys(B)) if (!STAFF_SETTINGS[k] || !can(me, STAFF_SETTINGS[k])) fail(403, 'admin');
    const rows = [];
    for (const [k, v] of Object.entries(B)) {
      const t = SETTING_TYPES[k];
      if (!t) continue;
      let val;
      if (t === 'bool') val = !!v;
      else if (k === 'watermark_size') { val = parseInt(v, 10); if (!(val >= 10 && val <= 60)) fail(400, 'invalid_watermark_size'); }
      else if (t === 'int') { val = parseInt(v, 10); if (!(val >= 0 && val <= 1000)) fail(400, `invalid_${k}`); }
      else if (t === 'num') { val = Math.round(parseFloat(v) * 100) / 100; if (!(val >= 0 && val <= 1_000_000)) fail(400, `invalid_${k}`); }
      else if (k === 'watermark_position') { val = String(v); if (!WM_POSITIONS.includes(val)) fail(400, 'invalid_watermark_position'); }
      else if (k === 'channel_join_url') { val = String(v || '').trim(); if (val && !/^https:\/\/t\.me\/\S+$/.test(val)) fail(400, 'invalid_join_url'); }
      else if (t === 'accounts') { val = (Array.isArray(v) ? v : []).slice(0, 10).map((x) => ({ bank: String(x?.bank || '').trim().slice(0, 40), holder: String(x?.holder || '').trim().slice(0, 80), number: String(x?.number || '').trim().slice(0, 40), note: String(x?.note || '').trim().slice(0, 120) })).filter((x) => x.bank && x.number); }
      else if (t === 'jsonlist') { val = (Array.isArray(v) ? v : []).slice(0, 20).map((x) => ({ name: String(x?.name || '').trim().slice(0, 80), days: parseInt(x?.days, 10) || 0, price: parseInt(x?.price, 10) || 0, includes: String(x?.includes || '').trim().slice(0, 400) })).filter((x) => x.name); }
      else if (k === 'features') { val = Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([fk]) => /^[a-z_]{2,30}$/.test(fk)).map(([fk, fv]) => [fk, !!fv])); }
      else if (t === 'json') { val = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; if (JSON.stringify(val).length > 60000) fail(400, 'too_large'); }
      else if (k === 'bot_mode') { val = String(v); if (!['app', 'chat'].includes(val)) fail(400, 'invalid_bot_mode'); }
      else if (k === 'post_style') { val = String(v); if (!['fun', 'simple'].includes(val)) fail(400, 'invalid_post_style'); }
      else if (k === 'channel_link') { val = String(v); if (!['bot', 'app'].includes(val)) fail(400, 'invalid_channel_link'); }
      else if (t === 'text') val = String(v ?? '').slice(0, k === 'extra_models' ? 20000 : 2000);
      else { val = (Array.isArray(v) ? v : String(v).split('\n')).map((x) => String(x).trim().slice(0, 40)).filter(Boolean); if (!val.length) fail(400, k === 'categories' ? 'invalid_categories' : `invalid_${k}`); val = [...new Set(val)]; }
      rows.push({ key: k, value: val });
    }
    const merged = { ...(await settings()), ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
    if (merged.min_photos < 1 || merged.max_photos < merged.min_photos || merged.max_photos > 20) fail(400, 'invalid_photo_limits');
    if (merged.loan_min_down > 90 || merged.loan_max_months < 6 || merged.loan_max_months > 120) fail(400, 'invalid_loan');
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
    const appButton = B.button ? { inline_keyboard: [[{ text: '🚗 Open Mekina360', url: deepLink('M') }]] } : undefined;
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
    if (!['approved', 'sold'].includes(l.status) && l.seller_id !== me.id && !isMod(me)) fail(404, 'not_found');
    let q = sb.from('comments').select(CSEL).eq('listing_id', l.id).order('created_at', { ascending: true }).limit(300);
    if (!isMod(me)) q = q.eq('hidden', false);
    const rows = await run(q);
    return rows.map((c) => ({ ...c, is_seller: c.user_id === l.seller_id, mine: c.user_id === me.id, can_delete: c.user_id === me.id || l.seller_id === me.id || isMod(me) }));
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
    if (c.user_id !== me.id && c.listing?.seller_id !== me.id && !isMod(me)) fail(403, 'forbidden');
    await run(sb.from('comments').delete().eq('id', c.id));
    if (c.user_id !== me.id && isMod(me)) await logAction(me, 'delete_comment', c.id, c.body);
    return { ok: true };
  }

  // ----- reports on comments -----
  if ((p = is('POST', 'flag/:kind/:id'))) {
    const table = FLAG_TABLES[p.kind];
    if (!table) fail(400, 'kind');
    const t = await run(sb.from(table).select('id,user_id').eq('id', p.id).maybeSingle());
    if (!t) fail(404, 'not_found');
    if (t.user_id === me.id) fail(400, 'own_content');
    const { error } = await sb.from('flags').insert({ kind: p.kind, target_id: t.id, reporter_id: me.id, reason: String(B.reason || '').slice(0, 300) });
    if (error && error.code !== '23505') throw error;
    if (!error) await notifyAdmins(`🚩 New report on a listing comment${B.reason ? `: ${esc(String(B.reason).slice(0, 100))}` : ''}`, 'A', 'moderate');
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
        const rows = await run(sb.from(FLAG_TABLES[k]).select(`id,body,hidden,user_id,listing_id,user:users!${FLAG_TABLES[k]}_user_id_fkey(id,name,username)`).in('id', [...ids]));
        rows.forEach((r) => { targets[`${k}:${r.id}`] = r; });
      }));
      return flags.map((f) => ({ ...f, target: targets[`${f.kind}:${f.target_id}`] || null }));
    }
    if (view === 'comments') return run(sb.from('comments').select(`${CSEL}, listing:listings(id,title)`).order('created_at', { ascending: false }).limit(150));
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

  if (is('GET', 'admin/bookings')) {
    let q = sb.from('bookings').select(BSEL).order('created_at', { ascending: false }).limit(200);
    if (Q.status && Q.status !== 'all') q = q.eq('status', Q.status);
    return run(q);
  }
  if ((p = is('POST', 'admin/bookings/:id/:action'))) {
    if (!['accept', 'decline'].includes(p.action)) fail(400, 'action');
    await respondBooking(p.id, me, p.action, B.note);
    return { ok: true };
  }

  if (is('GET', 'admin/finance')) {
    let q = sb.from('finance_requests').select('*, user:users(id,name,username,phone), listing:listings(id,title,price)').order('created_at', { ascending: false }).limit(200);
    if (Q.status && Q.status !== 'all') q = q.eq('status', Q.status);
    return run(q);
  }
  if ((p = is('POST', 'admin/finance/:id'))) {
    const r = await run(sb.from('finance_requests').select('*').eq('id', p.id).maybeSingle());
    if (!r) fail(404, 'not_found');
    if (!['new', 'contacted', 'sent', 'closed'].includes(B.status)) fail(400, 'status');
    await run(sb.from('finance_requests').update({ status: B.status, admin_note: String(B.admin_note ?? r.admin_note).slice(0, 300) }).eq('id', r.id));
    if (B.notify && B.status === 'sent') await notify(r.user_id, `💳 Your car loan request was sent to ${esc(String(B.partner || 'our finance partner').slice(0, 60))}. They will contact you directly.`);
    await logAction(me, 'finance_status', r.id, B.status);
    return { ok: true };
  }

  if (is('GET', 'admin/garages')) return run(sb.from('garages').select('*').order('name').limit(500));
  if (is('POST', 'admin/garages')) {
    const str = (k, max) => String(B[k] ?? '').trim().slice(0, max);
    const row = { name: str('name', 80), city: str('city', 40) || 'Addis Ababa', area: str('area', 60), phone: str('phone', 40), telegram: str('telegram', 40).replace(/^@/, ''),
      map_url: str('map_url', 300), ev: !!B.ev, hybrid: !!B.hybrid, services: str('services', 200), makes: str('makes', 120), note: str('note', 300), hidden: !!B.hidden };
    if (row.name.length < 2) fail(400, 'invalid_name');
    if (row.map_url && !/^https:\/\/\S+$/.test(row.map_url)) fail(400, 'invalid_link');
    if (B.id) await run(sb.from('garages').update(row).eq('id', B.id));
    else await run(sb.from('garages').insert(row));
    await logAction(me, B.id ? 'edit_garage' : 'add_garage', B.id || '', row.name);
    return { ok: true };
  }
  if ((p = is('DELETE', 'admin/garages/:id'))) {
    await run(sb.from('garages').delete().eq('id', p.id));
    await logAction(me, 'delete_garage', p.id);
    return { ok: true };
  }

  if (is('GET', 'admin/price-index')) return priceIndex();
  if (is('POST', 'admin/price-index')) {
    const r = await postPriceIndex();
    if (!r.posted) fail(400, r.items.length < 3 ? 'index_too_small' : 'channel');
    await logAction(me, 'post_price_index', '', `${r.items.length} models`);
    return { ok: true };
  }

  if (is('GET', 'admin/log')) {
    return run(sb.from('admin_log').select('*, admin:users(name,username)').order('created_at', { ascending: false }).limit(200));
  }

  const extra = await featureRoute(FCTX, is, me, B, Q);
  if (extra !== undefined) return extra;
  fail(404, 'route');
}

// ---------- Telegram bot webhook (bot-only version lives in lib/bot.js) ----------
const BOT_CTX = {
  sb, tg, run, cnt, fail, env, esc, birr, now, ago, clean, settings, approve, unpublish, syncCaption, notify, logAction,
  photoBase, deepLink, headline, respondBooking, confirmLogin, loginCode, get APP_URL() { return APP_URL; }, upsertUser, createListing: (me, B, s) => createListing(me, B, s, { lenient: true }), rejectListing, markSold, removeListing, getListing, guideFor, watermark, channelGate, langChanged, get fctx() { return FCTX; },
};
// What lib/features.js needs from this file.
async function submitDraft(l, me, s) {
  // Posts an admin forwarded from another channel skip the in-app-only steps (chassis number, live photo).
  const v = validate({ ...l }, String(l.channel_src || '').startsWith('fw:') ? { ...s, min_photos: 1 } : s, l.seller_id, false, {}, { lenient: String(l.channel_src || '').startsWith('fw:') });
  const [row] = await run(sb.from('listings').update({ ...v, kind: 'sale', status: 'pending', updated_at: now() }).eq('id', l.id).select());
  await afterSave(FCTX, row, s);
  await notifyNewListing(row);
}
const FCTX = {
  sb, tg, run, cnt, fail, esc, birr, now, ago, clean, settings, notify, notifyAdmins, logAction, getListing, deepLink, photoBase, caption, priceIndex, valuation,
  watermark, upsertUser, submitDraft, validate, approve, get APP_URL() { return APP_URL; },
};
async function bot(req, res) {
  if (!env.WEBHOOK_SECRET || req.headers['x-telegram-bot-api-secret-token'] !== env.WEBHOOK_SECRET) return res.status(403).end();
  if (!botLoaded) { botLoaded = true; await loadBotName(); }
  const u = req.body || {};
  const rich = (await settings().catch(() => ({}))).bot_rich !== false;
  const from = (u.callback_query || u.message || {}).from?.id;
  try { await tgAls.run({ rich, msg: u.callback_query?.message, from, langs: new Map() }, async () => { if (!(await featureBot(u, FCTX))) await handleBot(u, BOT_CTX); }); } catch (e) { console.error(e); }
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
        webhook: await tg('setWebhook', { url: `${APP_URL}/api/bot`, secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message', 'callback_query', 'channel_post', 'my_chat_member'], max_connections: 1, drop_pending_updates: false }),
        menu: await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Open app', web_app: { url: APP_URL } } }),
        commands: await tg('setMyCommands', { commands: [
          { command: 'start', description: 'Main menu' },
          { command: 'menu', description: 'Home card with all options' },
          { command: 'find', description: 'Help me find a car, step by step' },
          { command: 'browse', description: 'Browse cars' },
          { command: 'search', description: 'Search cars' },
          { command: 'sell', description: 'Sell or rent out your car' },
          { command: 'rent', description: 'Cars for rent' },
          { command: 'worth', description: 'What is my car worth?' },
          { command: 'mine', description: 'My listings' },
          { command: 'chargers', description: 'EV chargers: report if they work' },
          { command: 'proof', description: 'My photo code for a new listing' },
          { command: 'language', description: 'ቋንቋ · Language' },
          { command: 'city', description: 'Change your city' },
          { command: 'cancel', description: 'Stop what you are doing' },
          { command: 'help', description: 'How it works' },
        ] }),
      };
      return res.status(200).json(out);
    }
    if (path === 'cron') {
      if (env.CRON_SECRET && req.headers.authorization !== `Bearer ${env.CRON_SECRET}`) return res.status(401).end();
      await run(sb.from('events').delete().lt('created_at', ago(120)));
      // Old booking requests nobody answered expire once their start date has passed.
      await run(sb.from('bookings').update({ status: 'cancelled' }).eq('status', 'requested').lt('start_date', today()));
      // The weekly price index goes out on Mondays (Addis Ababa time).
      const s = await settings();
      let index = null;
      const monday = new Date(Date.now() + 3 * 36e5).getUTCDay() === 1;
      if (s.price_index_weekly && monday && (!s.price_index_last || s.price_index_last < new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10))) index = (await postPriceIndex()).posted;
      const extras = await cronExtras(FCTX);
      if (featureOn(s, 'market_prices')) extras.market = await runMarket(FCTX, { budgetMs: 35000 }).catch((e) => String(e.message));
      return res.status(200).json({ ok: true, price_index: index, ...extras });
    }
    if (!botLoaded) { botLoaded = true; await Promise.all([loadBotName(), settings()]); }
    // Website/app login: no session needed for these two.
    if (path === 'login/start' && req.method === 'POST') {
      await sb.from('login_tokens').delete().lt('created_at', new Date(Date.now() - 30 * 60e3).toISOString());
      const token = crypto.randomBytes(18).toString('base64url');
      await run(sb.from('login_tokens').insert({ token }));
      return res.status(200).json({ token, code: loginCode(token), link: `https://t.me/${botName}?start=login_${token}`, bot: botName });
    }
    if (path === 'login/check' && req.method === 'GET') {
      const t = await run(sb.from('login_tokens').select('*').eq('token', String(req.query.token || '').slice(0, 64)).maybeSingle());
      if (!t || (!t.user_id && Date.now() - new Date(t.created_at) > 15 * 60e3)) return res.status(410).json({ error: 'login_expired' });
      if (!t.user_id) return res.status(200).json({ pending: true });
      await run(sb.from('login_tokens').delete().eq('token', t.token));
      return res.status(200).json({ session: signSession(t.user_id), days: SESSION_DAYS });
    }
    if (seg[0] === 'page' && req.method === 'GET') return await seoRoute(SEO_CTX, req, res, seg.slice(1));
    if (path.startsWith('import/')) return res.status(200).json(await importRoute(req, path));
    if (path === 'pay/callback') return res.status(200).json(await payCallback(FCTX, req));
    if (path === 'v1/valuation' && req.method === 'GET') return res.status(200).json(await valuationApi(FCTX, req));
    const me = await auth(req);
    if (me.guest && !(req.method === 'GET' && GUEST_ROUTES.some((re) => re.test(path)))) return res.status(401).json({ error: 'login_required', bot: botName });
    const s = await settings();
    // Everyone registers with their Telegram phone number first (admins are never locked out).
    if (path === 'me/contact' && req.method === 'POST') return res.status(200).json(await saveContact(me, req.body || {}));
    if (s.require_phone && !me.phone && !me.is_admin && !me.guest) return res.status(403).json({ error: 'phone_required', bot: botName });
    const gate = me.guest ? null : await channelGate(me, s, path === 'me' && req.query.recheck === '1');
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
export const __test = { validate, caption, dealRating, DEFAULTS, rentalQuote, trendFor, valuation, priceIndex };
