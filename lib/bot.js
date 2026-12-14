// Mekina360, bot-only version: browse, search and sell cars right in the Telegram chat,
// with no Mini App needed. Admins approve and reject from the chat too.
// It shares the database, the channel posting and the rules with the app (see api/index.js).
import crypto from 'node:crypto';
import { TRANSMISSIONS, FUELS, DUTY, LIBRE, isPartsCategory, isTwoOrThreeWheeler, carName, specLine, place, transLabel, fuelLabel, dutyLabel, libreLabel, km } from './cars.js';
import { pager, pickerFor, pickedValue, welcomeCard, languageCard, BUDGETS, AREAS, sendView, editView } from './botUi.js';
import { featureBot } from './features.js';
import { can } from './staff.js';

const KB_MAIN = {
  keyboard: [[{ text: '🛒 Browse' }, { text: '🔎 Search' }], [{ text: '➕ Sell' }, { text: '📋 My listings' }], [{ text: 'ℹ️ Help' }]],
  resize_keyboard: true, is_persistent: true,
};
// App-first mode (default): replies lead with buttons into the Mini App; the chat marketplace stays as a fallback.
let APP_FIRST = false;
let APP_URL = '';
const appUrl = (open = '', extra = '') => (open ? `${APP_URL}/?open=${open}${extra}` : APP_URL);
const appBtn = (text, open, extra) => ({ text, web_app: { url: appUrl(open, extra) } });
const APP_MENU = () => ({ inline_keyboard: [
  [appBtn('🚗 Open Mekina360', '')],
  [appBtn('🛒 Buy a car', 'M'), appBtn('🔑 Rent a car', 'R')],
  [appBtn('➕ Sell or rent out', 'S'), appBtn('💰 What is my car worth?', 'W')],
  [appBtn('🏷 Price guide', 'G'), appBtn('❤️ Saved cars', 'V')],
] });
const mainKb = () => (APP_FIRST ? APP_MENU() : { inline_keyboard: [[{ text: '🛒 Browse', callback_data: 'hm:buy' }, { text: '🔎 Find a car', callback_data: 'hm:find' }], [{ text: '➕ Sell', callback_data: 'hm:sell', style: 'success' }, { text: '📋 My listings', callback_data: 'hm:mine' }], [{ text: '🏠 Menu', callback_data: 'hm:home' }]] });
function setMode(C, s) { APP_URL = C.APP_URL || ''; APP_FIRST = !!APP_URL && s.bot_mode !== 'chat'; }
const KB_CANCEL = { keyboard: [[{ text: '❌ Cancel' }]], resize_keyboard: true };
const KB_SKIP = { keyboard: [[{ text: 'Skip' }], [{ text: '❌ Cancel' }]], resize_keyboard: true };
const KB_PHOTOS = { keyboard: [[{ text: '✅ Done with photos' }], [{ text: '❌ Cancel' }]], resize_keyboard: true };
const KB_PHONE = { keyboard: [[{ text: '📱 Share my number', request_contact: true }], [{ text: '❌ Cancel' }]], resize_keyboard: true, one_time_keyboard: true };
const REJECT_REASONS = ['Photos are unclear or not real', 'Price looks wrong', 'Missing details or papers', 'Mileage or year looks wrong', 'Duplicate listing'];
const PAGE = 5;
const LSEL = '*, seller:users!listings_seller_id_fkey(id,name,username,verified,phone)';
const ERR = {
  phone: 'Share your phone number first: tap ➕ Sell again.',
  contact: 'You have no Telegram username, so your phone number will be shown to buyers.',
  daily_limit: 'You reached today’s listing limit. Try again tomorrow.',
  photos: 'Add more photos.',
  missing_make: 'Add the make.', missing_model: 'Add the model.', missing_year: 'Add the year.', missing_mileage: 'Add the mileage.',
  missing_fuel: 'Choose the fuel.', missing_transmission: 'Choose the gearbox.', invalid_year: 'That year doesn’t look right.', invalid_mileage: 'That mileage doesn’t look right.',
  not_live: 'This listing is not live any more.',
};
const errText = (e) => ERR[e?.message] || (e?.status ? 'That didn’t work. Check the details and try again.' : 'Something went wrong. Try again in a moment.');

function session(C, uid) {
  return {
    async get() { const r = await C.run(C.sb.from('bot_sessions').select('state').eq('user_id', uid).maybeSingle()); return r?.state || {}; },
    set: (state) => C.run(C.sb.from('bot_sessions').upsert({ user_id: uid, state, updated_at: C.now() })),
    clear: () => C.run(C.sb.from('bot_sessions').delete().eq('user_id', uid)),
  };
}

const sender = (C, chat_id) => (text, extra = {}) => C.tg('sendMessage', { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });
const appButton = (C, id) => (C.APP_URL ? [{ text: '📱 Open in app', web_app: { url: `${C.APP_URL}/?open=L${id}` } }] : []);

const headline = (l) => (isPartsCategory(l.category) ? l.title : carName(l) || l.title);
function cardCaption(C, l) {
  const s = l.seller || {};
  const specs = isPartsCategory(l.category) ? '' : specLine(l);
  return [
    l.status === 'sold' ? '❌ <b>SOLD</b>' : null,
    `🚗 <b>${C.esc(headline(l))}</b>`,
    l.kind === 'rent' ? `🔑 For rent: ${C.birr(l.price)}/day${l.rent_mode === 'driver' ? ' with driver' : l.rent_mode === 'both' ? ', self-drive or with driver' : ', self-drive'}` : `💰 ${C.birr(l.price)} (${l.negotiable === false ? 'fixed price' : 'negotiable'})`,
    specs ? `⚙️ ${C.esc(specs)}` : null,
    place(l) ? `📍 ${C.esc(place(l))}` : null,
    [l.duty === 'paid' ? '🧾 Duty paid' : l.duty === 'free' ? '🧾 Duty free' : null, l.libre === 'yes' ? '📄 Libre in seller’s name' : null].filter(Boolean).join('  ') || null,
    `👤 ${C.esc(s.name || 'Seller')}${s.verified ? ' ✓ verified' : ''}`,
    !s.username && l.show_phone && s.phone ? `📞 ${C.esc(s.phone)}` : null,
    l.photos.length > 1 ? `📷 ${l.photos.length} photos` : null,
    l.descr ? `\n${C.esc(l.descr).slice(0, 350)}` : null,
  ].filter(Boolean).join('\n').slice(0, 1020);
}

async function sendCard(C, chat_id, l) {
  const row = [];
  if (l.status === 'approved' && l.seller?.username) row.push({ text: '💬 Message seller', url: `https://t.me/${l.seller.username}` });
  const rows = APP_FIRST && l.status === 'approved'
    ? [[appBtn(l.negotiable === false ? '🛒 View & buy' : '👀 View & make an offer', `L${l.id}`)], row].filter((r) => r.length)
    : [row, appButton(C, l.id)].filter((r) => r.length);
  return C.tg('sendPhoto', { chat_id, photo: l.photos[0], caption: cardCaption(C, l), parse_mode: 'HTML', reply_markup: { inline_keyboard: rows } });
}

function adminCaption(C, l) {
  return [
    '🆕 Waiting for review',
    `<b>${C.esc(l.title)}</b>`,
    `💰 ${C.birr(l.price)} (${l.negotiable === false ? 'fixed price' : 'negotiable'}) · ${C.esc(l.category)}`,
    specLine(l) ? `⚙️ ${C.esc(specLine(l))}` : null,
    place(l) ? `📍 ${C.esc(place(l))}` : null,
    l.seller ? `👤 ${C.esc(l.seller.name)}${l.seller.username ? ` @${l.seller.username}` : ''}` : null,
    l.descr ? `\n${C.esc(l.descr).slice(0, 400)}` : null,
  ].filter(Boolean).join('\n').slice(0, 1020);
}
const adminKb = (C, id) => ({ inline_keyboard: [[{ text: '✅ Approve', callback_data: `ap:${id}` }, { text: '❌ Reject', callback_data: `rj:${id}` }], appButton(C, id)].filter((r) => r.length) });

// ---------- browsing ----------
async function sendPage(C, chat_id, { cat, q, make, model, min, max }, page, moreData) {
  const per = APP_FIRST ? 3 : PAGE;
  const s = await C.settings();
  let qb = C.sb.from('listings').select(LSEL).eq('status', 'approved').eq('kind', 'sale');
  if (cat !== undefined && s.categories[cat]) qb = qb.eq('category', s.categories[cat]);
  if (make) qb = qb.ilike('brand', make);
  if (model) qb = qb.ilike('model', `%${C.clean(model)}%`);
  if (min) qb = qb.gte('price', min);
  if (max) qb = qb.lte('price', max);
  const t = C.clean(q);
  for (const w of (t ? t.split(' ').slice(0, 5) : [])) qb = /^\d{4}$/.test(w) ? qb.or(`year.eq.${w},title.ilike.%${w}%`) : qb.or(`title.ilike.%${w}%,brand.ilike.%${w}%,model.ilike.%${w}%,descr.ilike.%${w}%`);
  const rows = await C.run(qb.order('featured', { ascending: false }).order('approved_at', { ascending: false, nullsFirst: false }).range(page * per, page * per + per));
  const say = sender(C, chat_id);
  if (!rows.length) {
    return say(page ? 'That’s everything.' : `Nothing found${t ? ` for “${C.esc(t)}”` : ' here yet'}. Try another search, or check again soon: new cars are added every day.`, { reply_markup: mainKb() });
  }
  for (const l of rows.slice(0, per)) await sendCard(C, chat_id, l);
  if (APP_FIRST) {
    const qq = t || [make, model].filter(Boolean).join(' ');
    const extra = `${qq ? `&q=${encodeURIComponent(qq)}` : ''}${cat !== undefined && s.categories[cat] ? `&cat=${encodeURIComponent(s.categories[cat])}` : ''}`;
    return say(rows.length > per ? '👆 Top results. There’s more in the app, with photos, filters and offers:' : 'Open the app to make offers, save items and get price-drop alerts:',
      { reply_markup: { inline_keyboard: [[appBtn(rows.length > per ? '🛒 See all in the app' : '🚗 Open Mekina360', 'M', extra)]] } });
  }
  if (rows.length > per) return say('More results:', { reply_markup: { inline_keyboard: [[{ text: 'Show more ▶', callback_data: moreData(page + 1) }]] } });
  return null;
}

function browseMenu(C, chat_id, s) {
  const cats = s.categories.map((c, i) => ({ text: c, callback_data: `br:${i}:0` }));
  const rows = [[{ text: 'All cars', callback_data: 'br:a:0' }]];
  for (let i = 0; i < cats.length; i += 2) rows.push(cats.slice(i, i + 2));
  return sender(C, chat_id)('What are you looking for?', { reply_markup: { inline_keyboard: rows } });
}

// ---------- selling ----------
async function savePhoto(C, uid, sizes) {
  const pick = [...sizes].sort((a, b) => (b.width || 0) - (a.width || 0)).find((p) => !p.file_size || p.file_size <= 3_000_000) || sizes[0];
  const f = await C.tg('getFile', { file_id: pick.file_id });
  if (!f.ok) throw new Error('getFile');
  const r = await fetch(`https://api.telegram.org/file/bot${C.env.BOT_TOKEN}/${f.result.file_path}`);
  if (!r.ok) throw new Error('download');
  const raw = Buffer.from(await r.arrayBuffer());
  const s = await C.settings();
  const buf = await C.watermark(raw, { enabled: s.watermark, position: s.watermark_position, size: s.watermark_size });
  const path = `${uid}/${crypto.randomUUID()}.jpg`;
  const { error } = await C.sb.storage.from('photos').upload(path, buf, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return C.photoBase() + path;
}

async function startSell(C, me, S, say) {
  if (!me.phone) {
    await S.set({ step: 'sell_phone' });
    return say('To sell, share your phone number once. It ties listings to real people. Buyers only see it if you have no Telegram username.', { reply_markup: KB_PHONE });
  }
  const s = await C.settings();
  await S.set({ step: 'sell_cat', d: { photos: [] } });
  await say('➕ <b>Sell in the chat</b>', { reply_markup: KB_CANCEL });
  return say('📂 What are you selling?', { reply_markup: { inline_keyboard: twoCols(s.categories.map((c, i) => ({ text: c, callback_data: `sc:${i}` }))) } });
}
const minPhotos = (s, d) => (isPartsCategory(d.category) ? 1 : s.min_photos);
const photoAsk = (s, d) => (isPartsCategory(d.category)
  ? `📷 Send 1 to ${s.max_photos} photos of the item. Tap <b>✅ Done with photos</b> when finished.`
  : `📷 Send ${s.min_photos} to ${s.max_photos} photos of the car, in this order if you can:\n1. Front  2. Back  3. Left side  4. Right side\n5. Interior  6. Dashboard showing the mileage  7. Engine\nThe first photo is the cover. Tap <b>✅ Done with photos</b> when finished.`);

function twoCols(items) { const rows = []; for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2)); return rows; }
const optKb = (prefix, list, skip) => ({ inline_keyboard: [...twoCols(list.map(([v, l]) => ({ text: l, callback_data: `${prefix}:${v}` }))), ...(skip ? [[{ text: 'Skip', callback_data: `${prefix}:-` }]] : [])] });

function previewText(C, me, nd) {
  const specs = specLine(nd);
  return [
    '👀 <b>Check your listing</b>',
    '',
    `🚗 <b>${C.esc(nd.title || carName(nd))}</b>`,
    `💰 ${C.birr(nd.price)} (${nd.negotiable === false ? 'fixed price' : 'negotiable'}) · ${C.esc(nd.category)}`,
    specs ? `⚙️ ${C.esc(specs)}` : null,
    nd.duty ? `🧾 ${dutyLabel(nd.duty)}` : null,
    nd.libre ? `📄 Libre: ${libreLabel(nd.libre)}` : null,
    place(nd) ? `📍 ${C.esc(place(nd))}` : null,
    `📷 ${nd.photos.length} photos`,
    nd.descr ? `\n${C.esc(nd.descr).slice(0, 400)}` : null,
    !me.username ? '\n📞 You have no Telegram username, so buyers will see your phone number.' : null,
    '\nAdd colour, engine size, owners, plate and service history later in the app.',
  ].filter((x) => x !== null).join('\n');
}

async function sellStep(C, me, S, st, m, say) {
  const s = await C.settings();
  const d = st.d || {};
  const text = (m.text || '').trim();
  const skip = text === 'Skip';
  const next = (step, extra = {}) => S.set({ step, d: { ...d, ...extra } });
  const BUTTON_STEPS = ['sell_cat', 'sell_trans', 'sell_fuel', 'sell_duty', 'sell_libre', 'sell_neg'];
  if (BUTTON_STEPS.includes(st.step)) return say('Tap one of the buttons above, or ❌ Cancel.', { reply_markup: KB_CANCEL });

  switch (st.step) {
    case 'sell_phone':
      return say('Tap <b>📱 Share my number</b> below, or ❌ Cancel.', { reply_markup: KB_PHONE });
    case 'sell_photos': {
      if (m.photo) {
        if (d.photos.length >= s.max_photos) return say(`That’s the maximum of ${s.max_photos} photos. Tap ✅ Done with photos.`, { reply_markup: KB_PHOTOS });
        try { d.photos.push(await savePhoto(C, me.id, m.photo)); }
        catch { return say('That photo didn’t upload. Please send it again.', { reply_markup: KB_PHOTOS }); }
        await S.set({ step: 'sell_photos', d });
        return say(`Photo ${d.photos.length} added.${d.photos.length >= s.max_photos ? ' That’s the maximum.' : ''} Send more or tap ✅ Done with photos.`, { reply_markup: KB_PHOTOS });
      }
      if (m.document) return say('Please send it as a photo (not as a file).', { reply_markup: KB_PHOTOS });
      if (text === '✅ Done with photos') {
        if (d.photos.length < minPhotos(s, d)) return say(`Add at least ${minPhotos(s, d)} photos first (${d.photos.length} so far).`, { reply_markup: KB_PHOTOS });
        if (isPartsCategory(d.category)) {
          await next('sell_title');
          return say('✏️ What are you selling? e.g. <i>Toyota Vitz alloy wheels, set of 4</i>', { reply_markup: KB_CANCEL });
        }
        await next('sell_make');
        await say('📷 Photos saved.', { reply_markup: KB_CANCEL });
        return sendPicker(C, m.chat.id, 'sm', d, s);
      }
      return say('Send a photo, or tap ✅ Done with photos.', { reply_markup: KB_PHOTOS });
    }
    case 'sell_title': {
      if (text.length < 3 || text.length > 80) return say('Send a title between 3 and 80 characters, e.g. <i>Toyota Vitz alloy wheels, set of 4</i>', { reply_markup: KB_CANCEL });
      await next('sell_price', { title: text });
      return say('💰 What’s your price in birr?', { reply_markup: KB_CANCEL });
    }
    case 'sell_make': {
      if (text.length < 2 || text.length > 40) return say('Send the make, e.g. <i>Toyota</i>', { reply_markup: KB_CANCEL });
      const match = s.makes.find((x) => x.toLowerCase() === text.toLowerCase());
      await next('sell_model', { brand: match || text });
      return sendPicker(C, m.chat.id, 'so', { ...d, brand: match || text }, s);
    }
    case 'sell_model': {
      if (text.length < 1 || text.length > 60) return say('Send the model, e.g. <i>Vitz</i>', { reply_markup: KB_CANCEL });
      await next('sell_year', { model: text });
      return sendPicker(C, m.chat.id, 'sy', d, s);
    }
    case 'sell_year': {
      const y = parseInt(text, 10);
      if (!(y >= 1950 && y <= new Date().getFullYear() + 1)) return say('Send the year as 4 digits, e.g. <i>2015</i>', { reply_markup: KB_CANCEL });
      await next('sell_km', { year: y });
      return say('🛣 What’s the mileage in km? Read it off the dashboard, e.g. <i>85000</i>', { reply_markup: KB_CANCEL });
    }
    case 'sell_km': {
      const k = parseInt(text.replace(/[^\d]/g, ''), 10);
      if (!(k >= 0 && k <= 3000000) || !/\d/.test(text)) return say('Send the mileage in km as a number, e.g. <i>85000</i>', { reply_markup: KB_CANCEL });
      if (isTwoOrThreeWheeler(d.category)) {
        await next('sell_fuel', { mileage: k });
        return say(`🛣 ${km(k)}\n\n⛽ Fuel?`, { reply_markup: optKb('sf', FUELS) });
      }
      await next('sell_trans', { mileage: k });
      return say(`🛣 ${km(k)}\n\n⚙️ Gearbox?`, { reply_markup: optKb('st', TRANSMISSIONS) });
    }
    case 'sell_price': {
      const p = parseInt(text.replace(/[^\d]/g, ''), 10);
      if (!(p > 0 && p < 2000000000)) return say('Send the price in birr as a number, e.g. <i>1850000</i>.', { reply_markup: KB_CANCEL });
      await next('sell_neg', { price: p });
      let hint = '';
      if (d.brand && d.model) {
        const g = await C.guideFor({ brand: d.brand, model: d.model, year: d.year, mileage: d.mileage });
        const r = g.band || g.sold || g.entries?.[0];
        if (r) hint = `\n📘 Typical price for this car: ${C.birr(r.low)} – ${C.birr(r.high)}.`;
      }
      await say(`💰 ${C.birr(p)}${hint}`, { reply_markup: KB_CANCEL });
      return say('🤝 Is the price negotiable?', { reply_markup: { inline_keyboard: [[{ text: '🤝 Negotiable', callback_data: 'sn:1', style: 'primary' }, { text: '🔒 Fixed price', callback_data: 'sn:0' }]] } });
    }
    case 'sell_place': {
      let area = '', city = '';
      if (!skip && text) { const parts = text.split(',').map((x) => x.trim()).filter(Boolean); area = parts[0] || ''; city = parts.slice(1).join(', ') || (parts.length === 1 ? 'Addis Ababa' : ''); }
      await next('sell_descr', { area: area.slice(0, 60), city: city.slice(0, 40) });
      return say(isPartsCategory(d.category)
        ? '📝 Describe it: which cars it fits, condition, what’s included.'
        : '📝 Describe the car: condition, recent service, new tyres or battery, any faults or repairs. Honest listings sell faster.', { reply_markup: KB_SKIP });
    }
    case 'sell_descr': {
      const nd = { ...d, descr: skip ? '' : text.slice(0, 2000), show_phone: !me.username };
      await S.set({ step: 'sell_confirm', d: nd });
      await say('Almost done.', { reply_markup: { remove_keyboard: true } });
      return C.tg('sendPhoto', {
        chat_id: m.chat.id, photo: nd.photos[0], caption: previewText(C, me, nd).slice(0, 1020), parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [[{ text: '✅ Send for review', callback_data: 'ss', style: 'success' }, { text: '❌ Cancel', callback_data: 'sx', style: 'danger' }]] },
      });
    }
    case 'sell_confirm':
      return say('Tap ✅ Send for review or ❌ Cancel on the preview above.');
    default:
      await S.clear();
      return say('Let’s start again.', { reply_markup: mainKb() });
  }
}

// ---------- my listings ----------
async function myListings(C, me, say, chat_id) {
  const rows = await C.run(C.sb.from('listings').select('*').eq('seller_id', me.id).neq('status', 'removed').order('created_at', { ascending: false }).limit(15));
  if (!rows.length) return say('You have no listings yet. Tap ➕ Sell to list your car.', { reply_markup: mainKb() });
  const label = { pending: '⏳ In review', approved: '🟢 Live', rejected: '🔴 Not approved', sold: '✅ Sold' };
  for (const l of rows) {
    const btns = [];
    if (l.status === 'approved' && l.kind !== 'rent') btns.push({ text: '✅ Mark sold', callback_data: `ms:${l.id}` });
    if (['approved', 'pending', 'rejected'].includes(l.status)) btns.push({ text: '🗑 Delete', callback_data: `md:${l.id}` });
    await C.tg('sendMessage', {
      chat_id, parse_mode: 'HTML',
      text: `<b>${C.esc(l.title)}</b>\n💰 ${C.birr(l.status === 'sold' ? l.sold_price || l.price : l.price)} · ${label[l.status] || l.status} · 👁 ${l.views}${l.status === 'rejected' && l.reject_reason ? `\nReason: ${C.esc(l.reject_reason)}\nEdit it in the app to resubmit.` : ''}`,
      reply_markup: { inline_keyboard: [btns, appButton(C, l.id)].filter((r) => r.length) },
    });
  }
  return null;
}

// ---------- join-the-channel check ----------
function joinPrompt(say, gate) {
  const rows = [];
  if (gate.join_url) rows.push([{ text: '📢 Join the channel', url: gate.join_url }]);
  rows.push([{ text: '✅ I’ve joined', callback_data: 'jc' }]);
  return say(`🔒 ${gate.text}`, { reply_markup: { inline_keyboard: rows } });
}

// ---------- messages ----------
export async function handleBot(update, C) {
  if (update.callback_query) return onCallback(update.callback_query, C);
  const m = update.message;
  if (!m || m.chat?.type !== 'private' || !m.from || m.from.is_bot) return null;
  const say = sender(C, m.chat.id);
  const me = await C.upsertUser(m.from);
  if (me.banned) return say('This account has been blocked.');
  const S = session(C, me.id);
  const text = (m.text || '').trim();
  // Website / installed app login: "Log in with Telegram" opens /start login_<token>.
  const login = /^\/start\s+login_([\w-]{10,64})$/.exec(text);
  if (login) {
    // Ask first: someone could send this link to another person to get into their account.
    return say(`🔐 <b>Log in to Mekina360 on a website or app?</b>\n\nCode: <b>${C.loginCode(login[1])}</b>\nCheck it matches the code on your screen.\n\nOnly tap Yes if <b>you</b> just tapped “Log in with Telegram”. If someone sent you this link, tap No.`, {
      reply_markup: { inline_keyboard: [[{ text: '✅ Yes, log me in', callback_data: `lg:y:${login[1]}`, style: 'success' }, { text: '✖ No', callback_data: `lg:n:${login[1]}`, style: 'danger' }]] },
    });
  }
  const settingsNow = await C.settings();
  setMode(C, settingsNow);
  if (!m.contact && settingsNow.require_phone && !me.phone && !me.is_admin) {
    if (text.startsWith('/start')) await say('🏷 <b>Welcome to Mekina360</b>\nBuy, sell and rent cars in Ethiopia, safely: reviewed listings and verified sellers.');
    return say('📱 To register, share your Telegram phone number with the button below. It keeps the marketplace safe: every account belongs to a real person. Buyers only see your number if you have no Telegram username.', { reply_markup: KB_PHONE });
  }
  const gate = m.contact ? null : await C.channelGate(me, settingsNow);
  if (gate) {
    if (text.startsWith('/start')) await say('🏷 <b>Welcome back to Mekina360</b>', { reply_markup: mainKb() });
    return joinPrompt(say, gate);
  }

  if (m.contact) {
    if (m.contact.user_id !== m.from.id) return say('Please share your own number using the button.', { reply_markup: KB_PHONE });
    const phone = String(m.contact.phone_number).startsWith('+') ? m.contact.phone_number : `+${m.contact.phone_number}`;
    const updated = await C.upsertUser(m.from, { phone });
    await say('✅ You’re registered. Use the menu below to browse, search or sell.', { reply_markup: mainKb() });
    if (C.APP_URL) await say('Or open the full app:', { reply_markup: { inline_keyboard: [[{ text: '📱 Open Mekina360', web_app: { url: C.APP_URL } }]] } });
    const st = await S.get();
    if (st.step === 'sell_phone') return startSell(C, updated, S, say);
    return null;
  }

  if (text.startsWith('/start')) {
    await S.clear();
    const arg = text.split(/\s+/)[1] || '';
    const lm = /^L(\d+)$/.exec(arg);
    if (lm) {
      const l = await C.run(C.sb.from('listings').select(LSEL).eq('id', lm[1]).maybeSingle());
      if (!l || !['approved', 'sold', 'paused'].includes(l.status)) return say('That listing is no longer available.', { reply_markup: mainKb() });
      await C.sb.rpc('bump_views', { lid: l.id });
      await sendCard(C, m.chat.id, l);
      if (APP_FIRST) return null;
      return say('Use the menu below to browse more, search or sell.', { reply_markup: mainKb() });
    }
    if (arg === 'sell') return APP_FIRST ? sellChoice(say) : startSell(C, me, S, say);
    const OPEN = { R: ['🔑 Cars for rent, by the day, week or month:', '🔑 Rent a car'], W: ['💰 Find out what your car is worth in seconds:', '💰 Value my car'], G: ['📊 Typical prices by make, model and year:', '📊 Open the price guide'], M: ['🛒 Cars for sale:', '🛒 Browse cars'] };
    if (OPEN[arg] && C.APP_URL) return say(OPEN[arg][0], { reply_markup: { inline_keyboard: [[appBtn(OPEN[arg][1], arg)]] } });
    if (arg === 'phone' && !me.phone) {
      await S.set({ step: 'sell_phone' });
      return say('Share your phone number once to start selling.', { reply_markup: KB_PHONE });
    }
    // First visit: choose the language before anything else.
    if (!me.lang) return sendView(C, m.chat.id, languageCard());
    return showHome(C, m.chat.id, me, settingsNow, true);
  }
  if (text === '/language' || text === '/lang') return sendView(C, m.chat.id, languageCard());
  if (text === '/menu' || text === '🏠 Menu') { await S.clear(); return showHome(C, m.chat.id, me, settingsNow, false); }
  if (text === '/city') return sendPicker(C, m.chat.id, 'hc', {}, settingsNow);
  if (text === '/find') { await S.set({ step: 'find', d: {} }); return sendPicker(C, m.chat.id, 'fm', {}, settingsNow); }
  if (text === '/cancel' || text === '❌ Cancel') { await S.clear(); return say('Cancelled.', { reply_markup: mainKb() }); }
  if (text === '/rent' || text === '/worth') {
    const k = text === '/rent' ? 'R' : 'W';
    if (!C.APP_URL) return say('Open the app from the menu button.');
    return say(k === 'R' ? '🔑 Cars for rent, by the day, week or month:' : '💰 Find out what your car is worth in seconds:', { reply_markup: { inline_keyboard: [[appBtn(k === 'R' ? '🔑 Rent a car' : '💰 Value my car', k)]] } });
  }
  if (text === '/help' || text === 'ℹ️ Help') return sendHelp(C, say);
  if (false) {
    const s = await C.settings();
    return say(`<b>How Mekina360 works</b>\n🛒 <b>Browse</b> cars by type\n🔎 <b>Search</b>: or just type what you want, e.g. <i>vitz 2014</i>\n➕ <b>Sell</b>: send photos and answer a few questions; we review every listing before it goes live in the channel\n📋 <b>My listings</b>: mark sold or delete\n🔑 <b>Rent</b>: /rent opens cars for rent in the app, by the day, week or month\n💰 <b>Value</b>: /worth tells you what your car is worth\n\n<b>Trade safely</b>\n${C.esc(s.rules)}${s.support_username ? `\n\nQuestions? @${C.esc(s.support_username.replace('@', ''))}` : ''}${APP_FIRST ? '\n\n👇 Everything is fastest in the app.' : ''}`, { reply_markup: mainKb() });
  }
  if (text === '/browse' || text === '🛒 Browse') {
    await S.clear();
    if (APP_FIRST) return say('🛒 Browse every listing with photos, filters and offers in the app:', { reply_markup: { inline_keyboard: [[appBtn('🛒 Open the Market', 'M')], [{ text: 'Browse here in the chat', callback_data: 'chatbrowse' }]] } });
    return browseMenu(C, m.chat.id, await C.settings());
  }
  if (text === '/search' || text === '🔎 Search') {
    await S.set({ step: 'search' });
    return say('🔎 What are you looking for? Send a make, model or year, e.g. <i>toyota vitz 2014</i>.', { reply_markup: KB_CANCEL });
  }
  if (text.startsWith('/search ')) return doSearch(C, m.chat.id, text.slice(8));
  if (text === '/sell' || text === '➕ Sell') return APP_FIRST ? sellChoice(say) : startSell(C, me, S, say);
  if (text === '/mine' || text === '📋 My listings') {
    await S.clear();
    if (APP_FIRST) return say('📋 Your listings, offers and bookings are in the app:', { reply_markup: { inline_keyboard: [[appBtn('📋 Open my listings', 'E')], [{ text: 'Show them here in the chat', callback_data: 'chatmine' }]] } });
    return myListings(C, me, say, m.chat.id);
  }
  if (text === '/pending' && can(me, 'moderate')) {
    const rows = await C.run(C.sb.from('listings').select(LSEL).eq('status', 'pending').order('created_at').limit(10));
    if (!rows.length) return say('Nothing is waiting for review. 🎉');
    for (const l of rows) await C.tg('sendPhoto', { chat_id: m.chat.id, photo: l.photos[0], caption: adminCaption(C, l), parse_mode: 'HTML', reply_markup: adminKb(C, l.id) });
    return null;
  }

  const st = await S.get();
  if (st.step === 'search' && text) { await S.clear(); return doSearch(C, m.chat.id, text); }
  if (st.step?.startsWith('sell_')) return sellStep(C, me, S, st, m, say);
  if (text && !text.startsWith('/')) return doSearch(C, m.chat.id, text);
  if (m.photo) return APP_FIRST ? sellChoice(say) : say('To sell your car, tap ➕ Sell first, then send the photos. To rent a car out, use the app.', { reply_markup: mainKb() });
  return say(APP_FIRST ? 'Tap below to open Mekina360 👇' : 'Use the menu below.', { reply_markup: mainKb() });
}

function sellChoice(say) {
  return say('➕ <b>Sell your car</b>\nIn the app it takes about two minutes: add photos, the details, and see the typical price for your make, model and year as you type.', {
    reply_markup: { inline_keyboard: [[appBtn('➕ Sell in the app', 'S')], [{ text: '✍️ Sell here in the chat', callback_data: 'chatsell' }]] },
  });
}

async function doSearch(C, chat_id, q) {
  const t = C.clean(q).slice(0, 40);
  if (!t) return sender(C, chat_id)('Send a word to search for.', { reply_markup: mainKb() });
  await sender(C, chat_id)(`🔎 Results for “${C.esc(t)}”:`, APP_FIRST ? {} : { reply_markup: mainKb() });
  return sendPage(C, chat_id, { q: t }, 0, (p) => `sq:${p}:${t}`.slice(0, 64));
}

// ---------- buttons ----------
async function onCallback(q, C) {
  const answer = (text, alert = false) => C.tg('answerCallbackQuery', { callback_query_id: q.id, ...(text && { text, show_alert: alert }) });
  const chat_id = q.message?.chat?.id;
  const msg_id = q.message?.message_id;
  if (!chat_id) return answer();
  const me = await C.upsertUser(q.from);
  if (me.banned) return answer('This account has been blocked.', true);
  const say = sender(C, chat_id);
  const S = session(C, me.id);
  const [kind, a, ...rest] = String(q.data || '').split(':');
  const b = rest.join(':');
  const sNow = await C.settings();
  setMode(C, sNow);
  // In-message copies of bottom-keyboard buttons (Cancel, Skip, Done with photos…): act as if typed.
  if (kind === 'tx') {
    await answer();
    const typed = String(q.data).slice(3);
    await C.tg('editMessageReplyMarkup', { chat_id, message_id: msg_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
    return handleBot({ message: { message_id: msg_id, date: Math.floor(Date.now() / 1000), chat: q.message.chat, from: q.from, text: typed } }, C);
  }
  if (kind === 'lg') {
    const edit = (text) => C.tg('editMessageText', { chat_id, message_id: msg_id, text, parse_mode: 'HTML' });
    if (a !== 'y') { await answer('Cancelled.'); return edit('✖ Login cancelled. Nobody was logged in.'); }
    const ok = await C.confirmLogin(b, me);
    await answer(ok ? 'Logged in.' : 'This link expired.', !ok);
    await edit(ok
      ? '✅ <b>You’re logged in to Mekina360.</b>\nGo back to the website or app: it continues by itself in a few seconds.'
      : '⌛ That login link has expired or was already used. Go back to the website and tap “Log in with Telegram” again.');
    if (ok && sNow.require_phone && !me.phone && !me.is_admin) return say('📱 One more step: share your Telegram phone number to register. It keeps the marketplace safe.', { reply_markup: KB_PHONE });
    return null;
  }
  if (sNow.require_phone && !me.phone && !me.is_admin) {
    await answer('Register first: share your phone number.', true);
    return say('📱 Share your Telegram phone number to register.', { reply_markup: KB_PHONE });
  }
  if (kind === 'chatsell') { await answer(); return startSell(C, me, S, say); }
  if (kind === 'chatbrowse') { await answer(); return browseMenu(C, chat_id, sNow); }
  if (kind === 'chatmine') { await answer(); return myListings(C, me, say, chat_id); }
  // Rental booking requests: the owner accepts or declines from the message.
  if (kind === 'bk') {
    if (!['a', 'd'].includes(a)) return answer();
    try {
      const bk = await C.respondBooking(b || rest[0], me, a === 'a' ? 'accept' : 'decline');
      await answer(a === 'a' ? 'Accepted. The renter was told.' : 'Declined.');
      const line = a === 'a' ? '✅ Accepted. The renter has your contact.' : '❌ Declined.';
      await C.tg('editMessageText', { chat_id, message_id: msg_id, text: `${q.message.text || ''}\n\n${line}`.slice(0, 4000), reply_markup: { inline_keyboard: [] } });
      return bk;
    } catch (e) {
      const why = { dates_taken: 'Those dates are already booked.', state: 'This request was already handled or cancelled.', forbidden: 'This isn’t your booking.' }[e.message] || 'Something went wrong. Open the app to answer.';
      return answer(why, true);
    }
  }
  if (kind === 'jc') {
    const gate = await C.channelGate(me, await C.settings(), true);
    if (gate) return answer('We can’t see you in the channel yet. Join it, then tap again.', true);
    await answer('Thanks for joining!');
    await C.tg('editMessageReplyMarkup', { chat_id, message_id: msg_id, reply_markup: { inline_keyboard: [] } });
    return say('✅ You’re all set. Use the menu below to browse, search or sell.', { reply_markup: mainKb() });
  }
  const gate = await C.channelGate(me, await C.settings());
  if (gate) { await answer(); return joinPrompt(say, gate); }
  if (kind === 'lng' && ['am', 'en'].includes(a)) {
    await C.run(C.sb.from('users').update({ lang: a }).eq('id', me.id));
    C.langChanged?.(me.id, a);
    await answer(a === 'am' ? 'አማርኛ ተመርጧል' : 'English selected');
    await C.tg('deleteMessage', { chat_id, message_id: msg_id }).catch(() => {});
    return showHome(C, chat_id, { ...me, lang: a }, sNow, false);
  }
  if (['nop', 'pk', 'pv', 'hm', 'fr'].includes(kind)) return uiCallback(C, q, me, S, sNow, kind, a, b, answer, say);
  const setButtons = (inline_keyboard) => C.tg('editMessageReplyMarkup', { chat_id, message_id: msg_id, reply_markup: { inline_keyboard } });
  const appendCaption = (line) => C.tg('editMessageCaption', { chat_id, message_id: msg_id, caption: `${q.message.caption || ''}\n\n${line}`.slice(0, 1020), reply_markup: { inline_keyboard: [] } });

  try {
    // browsing
    if (kind === 'br') {
      await answer();
      const s = await C.settings();
      const f = a === 'a' ? {} : { cat: Number(a) };
      if (f.cat !== undefined && !s.categories[f.cat]) return say('That category no longer exists. Tap 🛒 Browse again.', { reply_markup: mainKb() });
      return sendPage(C, chat_id, f, Number(b) || 0, (p) => `br:${a}:${p}`);
    }
    if (kind === 'sq') { await answer(); return sendPage(C, chat_id, { q: b }, Number(a) || 0, (p) => `sq:${p}:${b}`.slice(0, 64)); }

    // selling
    if (['sc', 'st', 'sf', 'su', 'sl', 'sn', 'ss', 'sx'].includes(kind)) {
      const st = await S.get();
      const d = st.d || {};
      if (kind === 'sx') { await S.clear(); await answer('Cancelled'); await setButtons([]); return say('Cancelled. Nothing was posted.', { reply_markup: mainKb() }); }
      const step = async (nextStep, extra, label, text, kb) => {
        await S.set({ step: nextStep, d: { ...d, ...extra } });
        await answer(label);
        await setButtons([]);
        return say(text, { reply_markup: kb || KB_CANCEL });
      };
      if (kind === 'sc' && st.step === 'sell_cat') {
        const s = await C.settings();
        const category = s.categories[a];
        if (!category) return answer('Choose again', true);
        return step('sell_photos', { category, photos: [] }, category, `📂 ${C.esc(category)}\n\n${photoAsk(s, { category })}`, KB_PHOTOS);
      }
      if (kind === 'st' && st.step === 'sell_trans' && TRANSMISSIONS.some(([v]) => v === a)) {
        return step('sell_fuel', { transmission: a }, transLabel(a), `⚙️ ${transLabel(a)}\n\n⛽ Fuel?`, optKb('sf', FUELS));
      }
      if (kind === 'sf' && st.step === 'sell_fuel' && FUELS.some(([v]) => v === a)) {
        return step('sell_duty', { fuel: a }, fuelLabel(a), `⛽ ${fuelLabel(a)}\n\n🧾 Customs duty?`, optKb('su', DUTY, true));
      }
      if (kind === 'su' && st.step === 'sell_duty') {
        const duty = DUTY.some(([v]) => v === a) ? a : null;
        return step('sell_libre', { duty }, duty ? dutyLabel(duty) : 'Skipped', `${duty ? `🧾 ${dutyLabel(duty)}\n\n` : ''}📄 Is the libre (ownership booklet) available and in your name?`, optKb('sl', LIBRE, true));
      }
      if (kind === 'sl' && st.step === 'sell_libre') {
        const libre = LIBRE.some(([v]) => v === a) ? a : null;
        return step('sell_price', { libre }, libre ? 'Saved' : 'Skipped', `${libre ? `📄 ${libreLabel(libre)}\n\n` : ''}💰 What’s your price in birr?`);
      }
      if (kind === 'sn' && st.step === 'sell_neg') {
        const negotiable = a === '1';
        return step('sell_place', { negotiable }, negotiable ? 'Negotiable' : 'Fixed price',
          `${negotiable ? '🤝 Negotiable: buyers can send offers.' : '🔒 Fixed price: buyers can only request it at your price.'}`, KB_SKIP).then(() => sendPicker(C, chat_id, 'sa', d, sNow));
      }
      if (kind === 'ss' && st.step === 'sell_confirm') {
        await answer('Sending…');
        try {
          const r = await C.createListing(me, d, await C.settings());
          await S.clear();
          await setButtons([]);
          return say(r.status === 'approved' ? '🎉 Your listing is live in the channel.' : '✅ Sent for review. We’ll message you as soon as it’s live.', { reply_markup: mainKb() });
        } catch (e) {
          if (!e.status) throw e;
          return say(`❗ ${errText(e)}`, { reply_markup: mainKb() });
        }
      }
      return answer('This step has expired. Tap ➕ Sell to start again.', true);
    }

    // my listings
    if (['ms', 'md', 'my', 'dy', 'mn'].includes(kind)) {
      const l = await C.run(C.sb.from('listings').select('*').eq('id', a).maybeSingle());
      if (!l || (l.seller_id !== me.id && !me.is_admin)) return answer('Not found', true);
      if (kind === 'ms') { await answer(); return setButtons([[{ text: 'Yes, it’s sold', callback_data: `my:${l.id}` }, { text: 'No', callback_data: `mn:${l.id}` }]]); }
      if (kind === 'md') { await answer(); return setButtons([[{ text: 'Yes, delete it', callback_data: `dy:${l.id}` }, { text: 'No', callback_data: `mn:${l.id}` }]]); }
      if (kind === 'mn') { await answer('Kept'); return setButtons([]); }
      if (kind === 'my') {
        await C.markSold(l, me);
        await answer('Marked as sold');
        return C.tg('editMessageText', { chat_id, message_id: msg_id, parse_mode: 'HTML', text: `<b>${C.esc(l.title)}</b>\n✅ Sold. Congratulations! The channel post now shows SOLD.` });
      }
      if (kind === 'dy') {
        await C.removeListing(l, me);
        await answer('Deleted');
        return C.tg('editMessageText', { chat_id, message_id: msg_id, parse_mode: 'HTML', text: `<b>${C.esc(l.title)}</b>\n🗑 Deleted.` });
      }
    }

    // admin review
    if (['ap', 'rj', 'rr', 'rb'].includes(kind)) {
      if (!can(me, 'moderate')) return answer('Admins only', true);
      const l = await C.run(C.sb.from('listings').select('*').eq('id', a).maybeSingle());
      if (!l) return answer('Listing not found', true);
      if (kind === 'rb') { await answer(); return setButtons(adminKb(C, l.id).inline_keyboard); }
      if (kind === 'rj') {
        await answer();
        return setButtons([...REJECT_REASONS.map((r, i) => [{ text: r, callback_data: `rr:${l.id}:${i}` }]), [{ text: '◀ Back', callback_data: `rb:${l.id}` }]]);
      }
      if (!['pending', 'rejected'].includes(l.status) && kind === 'ap') { await answer(`Already ${l.status}`, true); return appendCaption(`Already handled: ${l.status}`); }
      if (kind === 'ap') {
        await C.approve(l, me, await C.settings());
        await answer('Approved');
        return appendCaption(`✅ Approved by ${C.esc(me.name)}`);
      }
      if (kind === 'rr') {
        if (!['pending', 'approved'].includes(l.status)) { await answer(`Already ${l.status}`, true); return appendCaption(`Already handled: ${l.status}`); }
        const reason = REJECT_REASONS[Number(b)] || REJECT_REASONS[0];
        await C.rejectListing(l, me, reason);
        await answer('Rejected');
        return appendCaption(`❌ Rejected by ${C.esc(me.name)}: ${C.esc(reason)}`);
      }
    }
    return answer();
  } catch (e) {
    console.error(e);
    return answer('Something went wrong. Try again.', true);
  }
}

// ---------- new bot UI: home card, paginated pickers, find-a-car ----------
async function sendPicker(C, chat_id, id, d, s, page = 0) {
  const opt = await pickerFor(id, C, d, s);
  if (!opt) return null;
  if (!opt.items.length && id === 'so') return sender(C, chat_id)(`🏷 ${C.esc(d.brand)}: which model? e.g. <i>Vitz</i>, <i>Corolla</i>`, { reply_markup: KB_CANCEL });
  return sendView(C, chat_id, pager(id, { ...opt, page }), s);
}
async function sendHelp(C, say) {
  const s = await C.settings();
  return say(`<b>How Mekina360 works</b>\n🛒 <b>Buy</b>: browse cars by type, or tap 🔎 Help me find a car\n🔎 <b>Search</b>: just type what you want, e.g. <i>vitz 2014</i>\n➕ <b>Sell</b>: send photos and answer a few questions; we review every listing before it goes live\n🔑 <b>Rent</b>: cars by the day, week or month in the app\n💰 <b>Value</b>: what your car is worth in seconds\n🌐 /language: change the language · 🏠 /menu: main menu\n\n<b>Trade safely</b>\n${C.esc(s.rules)}${s.support_username ? `\n\nQuestions? @${C.esc(s.support_username.replace('@', ''))}` : ''}`, { reply_markup: mainKb() });
}
async function showHome(C, chat_id, me, s, first) {
  const card = await welcomeCard(C, me, { appFirst: APP_FIRST, appUrl: C.APP_URL, features: s.features || {} });
  return sendView(C, chat_id, card, s);
}
async function uiCallback(C, q, me, S, s, kind, a, b, answer, say) {
  const chat_id = q.message.chat.id;
  const msg_id = q.message.message_id;
  const edit = (v) => editView(C, chat_id, msg_id, v);
  const done = (text) => edit({ text, reply_markup: { inline_keyboard: [] } });
  const show = async (id, d, page = 0) => { const opt = await pickerFor(id, C, d, s); return edit(pager(id, { ...opt, page })); };
  if (kind === 'nop') return answer();
  const st = await S.get();
  const d = st.d || {};
  if (kind === 'pk') { await answer(); return show(a, d, Number(b) || 0); }
  if (kind === 'fr') { await answer(); return sendPage(C, chat_id, d.f || {}, Number(a) || 0, (p) => `fr:${p}`); }
  if (kind === 'hm') {
    await answer();
    if (a === 'x') return C.tg('deleteMessage', { chat_id, message_id: msg_id }).catch(() => {});
    if (a === 'find') { await S.set({ step: 'find', d: {} }); return show('fm', {}); }
    if (a === 'buy') return browseMenu(C, chat_id, s);
    if (a === 'sell') return APP_FIRST ? sellChoice(say) : startSell(C, me, S, say);
    if (a === 'mine') return myListings(C, me, say, chat_id);
    if (a === 'help') return sendHelp(C, say);
    if (a === 'home') return showHome(C, chat_id, me, s, false);
    if (a === 'ch') return featureBot({ message: { message_id: 0, chat: { id: chat_id, type: 'private' }, from: q.from, text: '/chargers' } }, C.fctx || C);
    const open = { rent: ['R', '🔑 Cars for rent, by the day, week or month:', '🔑 Rent a car'], worth: ['W', '💰 Find out what your car is worth in seconds:', '💰 Value my car'], guide: ['G', '📊 Typical prices by make, model and year:', '📊 Open the price guide'] }[a];
    if (open) return C.APP_URL ? say(open[1], { reply_markup: { inline_keyboard: [[{ text: open[2], web_app: { url: `${C.APP_URL}/?open=${open[0]}` }, style: 'primary' }]] } }) : say('Open the app from the menu button.');
    return null;
  }
  // pv: a choice in a picker
  const v = await pickedValue(a, b, C, d, s);
  if (v === null) return answer('Choose again', true);
  if (a === 'hc') {
    await C.run(C.sb.from('users').update({ home_city: v }).eq('id', me.id));
    await answer(v === '-' ? 'Skipped' : 'Saved');
    return done(v === '-' ? '📍 No city set. Use /city any time.' : `📍 <b>${C.esc(v)}</b> saved. Change it any time with /city.`);
  }
  if (a === 'fm') {
    await answer();
    const nd = { make: v === '*' ? null : v };
    await S.set({ step: 'find', d: nd });
    if (!nd.make) return show('fb', nd);
    const opt = await pickerFor('fd', C, nd, s);
    return opt.items.length ? edit(pager('fd', opt)) : show('fb', nd);
  }
  if (a === 'fd') { await answer(); const nd = { ...d, model: v === '*' ? null : v }; await S.set({ step: 'find', d: nd }); return show('fb', nd); }
  if (a === 'fb') {
    await answer('Searching…');
    const [min, max] = v.split('-').map(Number);
    const f = { make: d.make || undefined, model: d.model || undefined, min: min || undefined, max: max || undefined };
    await S.set({ step: 'find_done', d: { ...d, f } });
    const label = (BUDGETS.find((x) => x[0] === v) || [])[1] || '';
    await done(`🔎 <b>${C.esc([d.make, d.model].filter(Boolean).join(' ') || 'Any car')}</b> · ${C.esc(label)}`);
    const r = await sendPage(C, chat_id, f, 0, (p) => `fr:${p}`);
    await sendView(C, chat_id, { text: 'Want something else?', reply_markup: { inline_keyboard: [[{ text: '🔄 New search', callback_data: 'hm:find', style: 'primary' }, { text: '🏠 Menu', callback_data: 'hm:home' }]] } }, s);
    return r;
  }
  // Sell flow pickers: only while that step is waiting.
  const need = { sm: 'sell_make', so: 'sell_model', sy: 'sell_year', sa: 'sell_place' }[a];
  if (need && st.step !== need) return answer('This step has expired. Tap ➕ Sell to start again.', true);
  const next = (step, extra) => S.set({ step, d: { ...d, ...extra } });
  if (a === 'sm') { await answer(v); await next('sell_model', { brand: v }); await done(`🏷 <b>${C.esc(v)}</b>`); return sendPicker(C, chat_id, 'so', { ...d, brand: v }, s); }
  if (a === 'so') { await answer(v); await next('sell_year', { model: v }); await done(`🏷 <b>${C.esc(d.brand)} ${C.esc(v)}</b>`); return sendPicker(C, chat_id, 'sy', d, s); }
  if (a === 'sy') {
    await answer(v);
    await next('sell_km', { year: Number(v) });
    await done(`📅 <b>${v}</b>`);
    return say('🛣 What’s the mileage in km? Read it off the dashboard, e.g. <i>85000</i>', { reply_markup: KB_CANCEL });
  }
  if (a === 'sa') {
    await answer();
    const place = v === '-' ? {} : v.startsWith('c:') ? { area: '', city: v.slice(2) } : { area: v, city: 'Addis Ababa' };
    await next('sell_descr', { area: place.area || '', city: place.city || '' });
    await done(v === '-' ? '📍 Skipped' : `📍 <b>${C.esc([place.area, place.city].filter(Boolean).join(', '))}</b>`);
    return say(isPartsCategory(d.category) ? '📝 Describe it: which cars it fits, condition, what’s included.' : '📝 Describe the car: condition, recent service, new tyres or battery, any faults or repairs. Honest listings sell faster.', { reply_markup: KB_SKIP });
  }
  return answer();
}
