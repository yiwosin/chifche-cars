// Server side of the growth and trust features (see lib/featureList.js for the list).
// Every route checks its feature switch, so turning a feature off in Admin → Features turns off
// its API, its bot commands and (through /me) its screens in the app.
import crypto from 'node:crypto';
import sharp from 'sharp';
import { FEATURE_KEYS, featureOn, REQUEST_TYPES, requestLabel, normChassis, DESTINATIONS, tripCheck, CHARGER_STATUS } from './featureList.js';
import { DEFAULT_MAKES, isEV, transLabel, fuelLabel, dutyLabel } from './cars.js';
import { readPost, contacts, cleanDescription, forwardSource, isForward, parsePost } from './forwardImport.js';
import { runMarket, marketGroups } from './marketPrices.js';
import { can } from './staff.js';

export const FEATURE_DEFAULTS = {
  features: {},
  price_battery_check: 2000,
  price_garage_check: 2000,
  price_pro_month: 1000,
  price_pro_3months: 2500,
  price_boost_week: 500,
  price_paperwork: 4000,
  boost_days: 7,
  battery_valid_days: 60,
  share_boost_views: 5,
  reserve_hours: 48,
  chassis_required: true,
  channel_bot_pro_only: false,
  extra_models: '',
  proof_required: true,
  insurers: '',
  installers: '',
  pay_instructions: 'Send the amount to one of the accounts below, then upload a screenshot of the payment. We check it and confirm, usually within a few hours.',
  // Where people send manual payments (Telebirr, CBE, Awash…). Set in Admin › Features › Payments.
  pay_accounts: [],
  diaspora_packages: [
    { name: 'Visit home: 2 weeks with driver', days: 14, price: 0, includes: 'Bole airport pickup with a name sign, sedan with driver 8 hours a day, local SIM ready' },
    { name: 'Family trip: 4 weeks self-drive', days: 28, price: 0, includes: 'Airport pickup, SUV, comprehensive insurance, one regional trip planned with you' },
  ],
};
export const FEATURE_SETTING_TYPES = {
  features: 'json', price_battery_check: 'num', price_garage_check: 'num', price_pro_month: 'num', price_pro_3months: 'num', price_boost_week: 'num', price_paperwork: 'num',
  boost_days: 'int', battery_valid_days: 'int', share_boost_views: 'int', reserve_hours: 'int', chassis_required: 'bool', channel_bot_pro_only: 'bool', extra_models: 'text', proof_required: 'bool',
  insurers: 'text', installers: 'text', pay_instructions: 'text', pay_accounts: 'accounts', diaspora_packages: 'jsonlist',
};
// What the app needs to know: which features are on, and the prices it shows.
export function publicFeatures(s) {
  const on = Object.fromEntries(FEATURE_KEYS.map((k) => [k, featureOn(s, k)]));
  return {
    features: on, price_battery_check: s.price_battery_check, price_garage_check: s.price_garage_check, price_pro_month: s.price_pro_month,
    price_boost_week: s.price_boost_week, price_paperwork: s.price_paperwork, boost_days: s.boost_days, battery_valid_days: s.battery_valid_days,
    share_boost_views: s.share_boost_views, reserve_hours: s.reserve_hours, chassis_required: s.chassis_required, channel_bot_pro_only: s.channel_bot_pro_only, proof_required: s.proof_required,
    insurers: s.insurers, installers: s.installers, diaspora_packages: s.diaspora_packages, chapa: !!process.env.CHAPA_SECRET_KEY,
    price_pro_3months: s.price_pro_3months, pay_accounts: s.pay_accounts || [], pay_instructions: s.pay_instructions,
  };
}
export const isPro = (u) => !!(u?.pro_until && new Date(u.pro_until) > new Date());
const need = (C, s, k) => { if (!featureOn(s, k)) C.fail(404, 'feature_off'); };
const int = (v) => parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10);
const txt = (v, max = 300) => String(v ?? '').trim().slice(0, max);

// ---------- listing fields ----------
// Extra listing fields, checked inside validate() in api/index.js.
export function validateExtra(b, s, ownerId, out, { partial, current = {}, rent, vehicle, photoBase, fail, lenient }) {
  const own = (u) => typeof u === 'string' && u.startsWith(`${photoBase}${ownerId}/`);
  if (b.chassis !== undefined) { const c = normChassis(b.chassis); if (c && c.length < 6) fail(400, 'invalid_chassis'); out.chassis = c || null; }
  if (b.plate_no !== undefined) out.plate_no = txt(b.plate_no, 20).toUpperCase() || null;
  if (b.export_km !== undefined) { const v = int(b.export_km); out.export_km = Number.isFinite(v) && v >= 0 && v < 3_000_000 ? v : null; }
  for (const k of ['export_doc', 'libre_photo', 'proof_photo']) if (b[k] !== undefined) out[k] = own(b[k]) ? b[k] : null;
  if (b.battery_kwh !== undefined) { const v = parseFloat(b.battery_kwh); out.battery_kwh = v >= 5 && v <= 250 ? Math.round(v * 10) / 10 : null; }
  if (rent && featureOn(s, 'driver_weekly')) {
    if (b.for_drivers !== undefined) out.for_drivers = !!b.for_drivers;
    if (b.rent_to_own !== undefined) out.rent_to_own = !!b.rent_to_own;
    if (b.own_months !== undefined) { const v = int(b.own_months); out.own_months = v >= 3 && v <= 72 ? v : null; }
    if (b.own_price !== undefined) { const v = int(b.own_price); out.own_price = v > 0 && v < 2e9 ? v : null; }
  }
  if (partial || lenient) return out;
  const m = { ...current, ...out };
  if (!rent && vehicle && featureOn(s, 'mileage_memory') && s.chassis_required && !m.chassis) fail(400, 'missing_chassis');
  if (vehicle && featureOn(s, 'live_proof') && s.proof_required && !m.proof_photo) fail(400, 'missing_proof');
  return out;
}

// ---------- photo fingerprints (One car, one listing) ----------
async function dhash(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('photo');
  const px = await sharp(Buffer.from(await r.arrayBuffer())).grayscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
  let bits = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? '1' : '0';
  return BigInt(`0b${bits}`).toString(16).padStart(16, '0');
}
const hamming = (a, b) => { let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`), n = 0; while (x) { n += Number(x & 1n); x >>= 1n; } return n; };
export const samePhoto = (a = [], b = []) => a.some((x) => b.some((y) => x && y && hamming(x, y) <= 5));

// After a listing is created or edited: mileage history, mileage warning and duplicate grouping.
export async function afterSave(C, row, s) {
  const { sb, run } = C;
  const patch = {};
  try {
    if (featureOn(s, 'mileage_memory') && row.chassis && row.kind !== 'rent' && row.mileage != null) {
      const hist = await run(sb.from('mileage_log').select('*').eq('chassis', row.chassis).order('seen_at', { ascending: true }));
      const higher = hist.filter((h) => h.listing_id !== row.id && h.mileage > row.mileage + 500).sort((a, b) => b.mileage - a.mileage)[0];
      let flag = higher ? `Listed before at ${higher.mileage.toLocaleString('en-US')} km on ${String(higher.seen_at).slice(0, 10)}` : null;
      if (!flag && row.export_km && row.mileage + 500 < row.export_km) flag = `Lower than the ${row.export_km.toLocaleString('en-US')} km on the export record`;
      if (!hist.some((h) => h.listing_id === row.id && h.mileage === row.mileage)) await run(sb.from('mileage_log').insert({ chassis: row.chassis, listing_id: row.id, mileage: row.mileage, seen_at: C.now() }));
      if ((row.mileage_flag || null) !== flag) patch.mileage_flag = flag;
    }
    if (featureOn(s, 'one_listing') && row.kind !== 'rent') {
      let hashes = row.photo_hashes || [];
      const want = (row.photos || []).slice(0, 3);
      if (hashes.length !== want.length) { hashes = (await Promise.all(want.map((u) => dhash(u).catch(() => '')))); patch.photo_hashes = hashes; }
      const pool = await run(sb.from('listings').select('id,chassis,photo_hashes,group_id,seller_id').eq('kind', 'sale').in('status', ['approved', 'pending']).limit(2000));
      const twin = pool.find((o) => o.id !== row.id && o.seller_id !== row.seller_id && ((row.chassis && o.chassis === row.chassis) || samePhoto(hashes, o.photo_hashes)));
      const group = twin ? (twin.group_id || Math.min(twin.id, row.id)) : null;
      if (twin && !twin.group_id) await run(sb.from('listings').update({ group_id: group }).eq('id', twin.id));
      if ((row.group_id || null) !== group) patch.group_id = group;
    }
  } catch (e) { console.error('afterSave', e.message); }
  if (Object.keys(patch).length) await run(sb.from('listings').update(patch).eq('id', row.id));
  if (patch.mileage_flag) await C.notifyAdmins(`⚠️ Mileage warning on listing #${row.id}: ${patch.mileage_flag}`, `L${row.id}`, 'moderate');
  return patch;
}

// Feed: one card per group (the owner's own listing, else the lowest price), with the number of sellers.
export function groupListings(s, rows) {
  if (!featureOn(s, 'one_listing')) return rows;
  const groups = new Map();
  for (const l of rows) if (l.group_id) (groups.get(l.group_id) || groups.set(l.group_id, []).get(l.group_id)).push(l);
  const keep = new Set();
  for (const g of groups.values()) {
    const best = [...g].sort((a, b) => Number(!!a.broker) - Number(!!b.broker) || a.price - b.price)[0];
    best.group_count = g.length; best.group_low = Math.min(...g.map((x) => x.price));
    keep.add(best.id);
  }
  return rows.filter((l) => !l.group_id || keep.has(l.id));
}

// Extra data for a listing page.
export async function listingExtras(C, l, me, s, Q) {
  const { sb, run } = C;
  const out = {};
  const on = (k) => featureOn(s, k);
  const tasks = [];
  if (on('one_listing') && l.group_id) tasks.push(run(sb.from('listings').select('id,price,broker,seller_id,title,status').eq('group_id', l.group_id).eq('status', 'approved')).then((g) => {
    out.group = g.filter((x) => x.id !== l.id).sort((a, b) => Number(!!a.broker) - Number(!!b.broker) || a.price - b.price);
  }));
  if (on('mileage_memory') && l.chassis) tasks.push(run(sb.from('mileage_log').select('mileage,seen_at,listing_id').eq('chassis', l.chassis).order('seen_at', { ascending: true }).limit(20)).then((h) => {
    out.mileage_history = h.map((x) => ({ mileage: x.mileage, date: String(x.seen_at).slice(0, 10), here: x.listing_id === l.id }));
  }));
  if (on('parts_score') && l.brand && l.model) tasks.push(run(sb.from('parts_scores').select('score').ilike('make', l.brand).ilike('model', l.model)).then((r) => {
    out.parts = r.length ? { score: Math.round((r.reduce((a, x) => a + x.score, 0) / r.length) * 10) / 10, garages: r.length } : null;
  }));
  if ((on('battery_passport') && isEV(l)) || on('garage_check')) {
    tasks.push(run(sb.from('garages').select('id,name,area,city,ev_partner,check_partner,check_price').or('ev_partner.eq.true,check_partner.eq.true')).then((g) => { out.partner_garages = g; }).catch(() => { out.partner_garages = []; }));
  }
  if (on('garage_check')) tasks.push(run(sb.from('requests').select('id,result,garage_id,created_at').eq('type', 'garage_check').eq('listing_id', l.id).eq('shared', true).eq('status', 'done')).then((r) => {
    out.shared_checks = r.filter((x) => x.result?.published);
  }));
  if (on('safe_handover') && !me.guest) tasks.push(run(sb.from('requests').select('id,status,details,user_id').eq('type', 'reservation').eq('listing_id', l.id).in('status', ['new', 'accepted']).order('created_at', { ascending: false }).limit(20)).then((r) => {
    out.my_reservation = r.find((x) => x.user_id === me.id) || null;
    if (l.seller_id === me.id) out.reservations = r;
  }));
  if (on('channel_bot') && l.seller_id === me.id) tasks.push(run(sb.from('partner_channels').select('chat_id,title,username').eq('owner_id', me.id).eq('active', true)).then((c) => { out.my_channels = c; }));
  await Promise.all(tasks.map((t) => t.catch((e) => console.error('extras', e.message))));
  if (on('battery_passport') && l.battery_check?.checked_at) {
    const days = (Date.now() - new Date(l.battery_check.checked_at)) / 864e5;
    out.battery_valid = days <= (s.battery_valid_days || 60);
  }
  out.reserved = l.reserved_until && new Date(l.reserved_until) > new Date() ? l.reserved_until : null;
  // Share to sell faster: the seller's own link counts unique people who open it.
  if (on('share_boost')) {
    out.share_url = C.deepLink(`L${l.id}r${l.seller_id}`);
    const ref = int(Q.ref);
    if (ref && ref === l.seller_id && !me.guest && me.id !== ref) await shareView(C, l, me, s);
    if (l.seller_id === me.id) out.share_views = await refViews(C, l.id, l.seller_id);
  }
  return out;
}
const refViews = async (C, lid, ref) => {
  const rows = await C.run(C.sb.from('events').select('user_id').eq('kind', 'refview').eq('listing_id', lid).eq('q', String(ref)));
  return new Set(rows.map((r) => r.user_id)).size;
};
async function shareView(C, l, me, s) {
  const { sb, run } = C;
  const seen = await run(sb.from('events').select('id').eq('kind', 'refview').eq('listing_id', l.id).eq('user_id', me.id).limit(1));
  if (seen.length) return;
  await run(sb.from('events').insert({ user_id: me.id, kind: 'refview', listing_id: l.id, q: String(l.seller_id) }));
  if (l.share_boosted) return;
  const n = await refViews(C, l.id, l.seller_id);
  if (n >= (s.share_boost_views || 5)) {
    const until = new Date(Date.now() + 864e5).toISOString();
    await run(sb.from('listings').update({ share_boosted: true, featured: true, boost_until: until }).eq('id', l.id));
    await C.notify(l.seller_id, `🚀 ${n} people opened your share link, so “${C.esc(l.title)}” is featured free for 24 hours.`, `L${l.id}`);
  }
}

// EV trip check for rental bookings.
export async function bookingCheck(C, l, B, s) {
  if (!featureOn(s, 'ev_trip_check') || !isEV(l) || !B.trip) return;
  const d = DESTINATIONS.find(([n]) => n === B.trip);
  if (!d) C.fail(400, 'invalid_trip');
  const cities = await chargerCities(C);
  const t = tripCheck(l.range_km, d[1], d[0], cities);
  if (t.ok === false) C.fail(400, 'trip_range');
}
async function chargerCities(C) {
  const ch = await C.run(C.sb.from('chargers').select('city').eq('active', true));
  return [...new Set(ch.map((c) => String(c.city || '').toLowerCase()))];
}

// ---------- payments ----------
const CHAPA = 'https://api.chapa.co/v1';
async function applyPayment(C, pay) {
  const { sb, run } = C;
  const s = await C.settings();
  if (pay.purpose === 'pro' || pay.purpose === 'pro3') {
    const days = pay.purpose === 'pro3' ? 90 : 30;
    const u = await run(sb.from('users').select('pro_until').eq('id', pay.user_id).single());
    const from = isPro(u) ? new Date(u.pro_until) : new Date();
    await run(sb.from('users').update({ pro_until: new Date(from.getTime() + days * 864e5).toISOString() }).eq('id', pay.user_id));
    await C.notify(pay.user_id, `⭐ Your Broker Pro plan is active for ${days} days: no daily listing limit and the Pro badge.`, 'E');
  }
  if (pay.purpose === 'service' && pay.request_id) {
    const r = await run(sb.from('requests').select('id,details').eq('id', pay.request_id).maybeSingle());
    if (r) await run(sb.from('requests').update({ details: { ...(r.details || {}), paid: true, paid_at: C.now() } }).eq('id', r.id));
    await C.notify(pay.user_id, `✅ Payment received for request #${pay.request_id}. We’ll take it from here.`, 'Q');
  }
  if (pay.purpose === 'boost' && pay.listing_id) {
    const until = new Date(Date.now() + (s.boost_days || 7) * 864e5).toISOString();
    await run(sb.from('listings').update({ featured: true, boost_until: until }).eq('id', pay.listing_id));
    await C.notify(pay.user_id, `🚀 Your listing is featured for ${s.boost_days || 7} days.`, `L${pay.listing_id}`);
  }
}
async function markPaid(C, pay, reference = '') {
  if (pay.status === 'paid') return pay;
  const [row] = await C.run(C.sb.from('payments').update({ status: 'paid', paid_at: C.now(), reference: reference || pay.reference }).eq('id', pay.id).eq('status', 'pending').select());
  if (row) await applyPayment(C, row);
  return row || pay;
}
const PURPOSE_LABEL = { pro: 'Broker Pro · 30 days', pro3: 'Broker Pro · 90 days', boost: 'Featured listing', service: 'Service' };
async function receiptUrl(C, path) {
  try { const { data } = await C.sb.storage.from('receipts').createSignedUrl(path, 3600); return data?.signedUrl || null; } catch { return null; }
}
// Tell admins on Telegram, with the screenshot and Confirm / Reject buttons.
async function alertAdmins(C, pay, me) {
  const admins = (await C.run(C.sb.from('users').select('id,is_admin,banned,staff_role,staff_perms').or('is_admin.eq.true,staff_role.not.is.null').eq('banned', false))).filter((u) => can(u, 'payments'));
  const url = pay.receipt ? await receiptUrl(C, pay.receipt) : null;
  const what = `${PURPOSE_LABEL[pay.purpose] || pay.purpose}${pay.listing_id ? ` · listing #${pay.listing_id}` : ''}${pay.request_id ? ` · request #${pay.request_id}` : ''}`;
  const text = `💳 <b>Payment to check: ${C.birr(pay.amount)}</b>\n${C.esc(what)}\nFrom ${C.esc(me.name || '')}${me.username ? ` (@${C.esc(me.username)})` : ''}${pay.account ? `\nTo: ${C.esc(pay.account)}` : ''}${pay.reference ? `\nReference: ${C.esc(pay.reference)}` : ''}\nCheck the screenshot against your account before confirming.`;
  const kb = { inline_keyboard: [[{ text: '✅ Confirm', callback_data: `py:ok:${pay.id}`, style: 'success' }, { text: '❌ Reject', callback_data: `py:no:${pay.id}`, style: 'danger' }], [{ text: '🧾 Open payments', url: C.deepLink('A') }]] };
  await Promise.all(admins.map((a) => (url
    ? C.tg('sendPhoto', { chat_id: a.id, photo: url, caption: text, parse_mode: 'HTML', reply_markup: kb })
    : C.tg('sendMessage', { chat_id: a.id, text, parse_mode: 'HTML', reply_markup: kb }))));
}
// Confirm (applies Pro / featured / service) or reject (tells the person why).
async function reviewPayment(C, pay, status, note, admin, reference = '') {
  if (pay.status !== 'pending') return pay;
  if (status === 'paid') {
    await C.run(C.sb.from('payments').update({ reviewed_by: admin.id }).eq('id', pay.id));
    await markPaid(C, pay, reference);
  } else if (status === 'rejected') {
    await C.run(C.sb.from('payments').update({ status: 'rejected', note: note || '', reviewed_by: admin.id }).eq('id', pay.id).eq('status', 'pending'));
    await C.notify(pay.user_id, `❌ We couldn’t confirm your payment of ${C.birr(pay.amount)} (${PURPOSE_LABEL[pay.purpose] || pay.purpose}).${note ? `\nReason: ${C.esc(note)}` : ''}\nCheck the account and the amount, then send the screenshot again, or contact support.`, 'E');
  } else if (status === 'cancelled') {
    await C.run(C.sb.from('payments').update({ status: 'cancelled', reviewed_by: admin.id }).eq('id', pay.id).eq('status', 'pending'));
  } else return pay;
  await C.logAction(admin, 'payment', pay.id, `${pay.purpose} ${status}${note ? `: ${note}` : ''}`);
  return pay;
}
// Bot buttons on the admin alert.
async function payCallbackBot(C, q) {
  const answer = (text, alert = false) => C.tg('answerCallbackQuery', { callback_query_id: q.id, ...(text && { text, show_alert: alert }) });
  const admin = await C.run(C.sb.from('users').select('id,name,is_admin,banned,staff_role,staff_perms').eq('id', q.from.id).maybeSingle());
  if (!can(admin, 'payments')) return answer('Only admins and finance staff can do this', true);
  const [, act, id] = q.data.split(':');
  const pay = await C.run(C.sb.from('payments').select('*').eq('id', parseInt(id, 10) || 0).maybeSingle());
  if (!pay) return answer('Not found', true);
  if (pay.status !== 'pending') { await answer(`Already ${pay.status}`, true); return true; }
  await reviewPayment(C, pay, act === 'ok' ? 'paid' : 'rejected', act === 'ok' ? '' : 'The payment could not be found in our account.', admin);
  await answer(act === 'ok' ? 'Confirmed' : 'Rejected');
  const line = act === 'ok' ? `✅ Confirmed by ${admin.name || 'admin'}` : `❌ Rejected by ${admin.name || 'admin'}`;
  const old = q.message?.caption ?? q.message?.text;
  const edit = q.message?.photo || q.message?.caption !== undefined
    ? { m: 'editMessageCaption', b: { caption: `${old || ''}\n\n${line}`.slice(0, 1020) } }
    : { m: 'editMessageText', b: { text: `${old || ''}\n\n${line}`.slice(0, 4000) } };
  if (old === undefined) await C.tg('editMessageReplyMarkup', { chat_id: q.message.chat.id, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
  else await C.tg(edit.m, { chat_id: q.message.chat.id, message_id: q.message.message_id, ...edit.b, reply_markup: { inline_keyboard: [] } }).catch(() => {});
  if (old === undefined) await C.tg('sendMessage', { chat_id: q.message.chat.id, text: line, reply_to_message_id: q.message.message_id }).catch(() => {});
  return true;
}

// Chapa calls this after a payment (and the buyer is sent back to the app). The payment is checked with Chapa before anything changes.
export async function payCallback(C, req) {
  const ref = txt(req.query.trx_ref || req.query.tx_ref || req.body?.trx_ref || req.body?.tx_ref, 80);
  if (!ref || !process.env.CHAPA_SECRET_KEY) return { ok: false };
  const pay = await C.run(C.sb.from('payments').select('*').eq('tx_ref', ref).maybeSingle());
  if (!pay) return { ok: false };
  const r = await fetch(`${CHAPA}/transaction/verify/${encodeURIComponent(ref)}`, { headers: { Authorization: `Bearer ${process.env.CHAPA_SECRET_KEY}` } }).then((x) => x.json()).catch(() => null);
  const good = r?.status === 'success' && r?.data?.status === 'success' && Number(r.data.amount) >= Number(pay.amount);
  if (good) await markPaid(C, pay, r.data.reference || '');
  return { ok: good };
}

// ---------- valuation API for banks ----------
export async function valuationApi(C, req) {
  const key = String(req.headers['x-api-key'] || '');
  const s = await C.settings();
  if (!featureOn(s, 'valuation_api')) C.fail(404, 'feature_off');
  if (key.length < 20) C.fail(401, 'api_key');
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  const k = await C.run(C.sb.from('api_keys').select('*').eq('key_hash', hash).eq('active', true).maybeSingle());
  if (!k) C.fail(401, 'api_key');
  await C.run(C.sb.from('api_keys').update({ calls: (k.calls || 0) + 1, last_used: C.now() }).eq('id', k.id));
  const Q = req.query || {};
  const v = await C.valuation({ brand: txt(Q.make, 40), model: txt(Q.model, 60), year: int(Q.year) || null, mileage: Number.isFinite(int(Q.mileage)) ? int(Q.mileage) : null });
  return { make: Q.make, model: Q.model, year: int(Q.year) || null, valuation: v, source: 'Mekina360 asking and sold prices', currency: 'ETB' };
}

// ---------- cron ----------
export async function cronExtras(C) {
  const { sb, run } = C;
  const expired = await run(sb.from('listings').select('id,boost_until').eq('featured', true).lt('boost_until', C.now()));
  for (const l of expired) if (l.boost_until) await run(sb.from('listings').update({ featured: false, boost_until: null }).eq('id', l.id));
  await run(sb.from('charger_reports').delete().lt('created_at', C.ago(30)));
  return { unboosted: expired.length };
}

// ---------- helpers for requests ----------
const LSUM = 'id,title,price,photos,status,kind,brand,model,year,seller_id,broker';
async function withListings(C, rows) {
  const ids = [...new Set(rows.flatMap((r) => [r.listing_id, ...(r.result?.cars || []).map((c) => c.listing_id), ...(r.result?.proposals || []).map((p) => p.listing_id), ...(r.result?.items || []).map((p) => p.listing_id)]).filter(Boolean))];
  const ls = ids.length ? await C.run(C.sb.from('listings').select(LSUM).in('id', ids)) : [];
  const gids = [...new Set(rows.map((r) => r.garage_id).filter(Boolean))];
  const gs = gids.length ? await C.run(C.sb.from('garages').select('id,name,area,city,phone,telegram').in('id', gids)) : [];
  const uids = [...new Set(rows.flatMap((r) => [r.user_id, r.target_id]).filter(Boolean))];
  const us = uids.length ? await C.run(C.sb.from('users').select('id,name,username').in('id', uids)) : [];
  const L = Object.fromEntries(ls.map((x) => [x.id, x])), G = Object.fromEntries(gs.map((x) => [x.id, x])), U = Object.fromEntries(us.map((x) => [x.id, x]));
  return rows.map((r) => ({ ...r, label: requestLabel(r.type), listing: L[r.listing_id] || null, garage: G[r.garage_id] || null, user: U[r.user_id] || null, target: U[r.target_id] || null, listings: L }));
}
async function staffOf(C, garageId) {
  return garageId ? C.run(C.sb.from('users').select('id').eq('garage_id', garageId)) : [];
}
async function tellGarage(C, garageId, text) {
  for (const u of await staffOf(C, garageId)) await C.notify(u.id, text, 'Q');
}
async function contactOf(C, id) {
  const u = await C.run(C.sb.from('users').select('id,name,username,phone').eq('id', id).single());
  return { name: u.name, username: u.username, phone: u.phone };
}
const typeFeature = (t) => REQUEST_TYPES.find((x) => x[0] === t)?.[2];

// ---------- routes ----------
export async function featureRoute(C, is, me, B, Q) {
  const { sb, run, cnt, fail, notify, notifyAdmins, esc } = C;
  let p;
  const s = await C.settings();
  const on = (k) => featureOn(s, k);
  const admin = me.is_admin || can(me, 'support');
  const login = () => { if (me.guest) fail(401, 'login_required'); };

  // ----- requests -----
  if (is('POST', 'requests')) {
    login();
    const type = txt(B.type, 20);
    const feat = typeFeature(type);
    if (!feat) fail(400, 'invalid_type');
    need(C, s, feat);
    if (type === 'cobroker' && !me.delala_verified && !admin) fail(403, 'verified_broker_only');
    const recent = await cnt(sb.from('requests').select('id', { count: 'exact', head: true }).eq('user_id', me.id).gte('created_at', C.ago(1)));
    if (recent >= 10) fail(429, 'daily_limit');
    const D = B.details && typeof B.details === 'object' ? B.details : {};
    const details = Object.fromEntries(Object.entries(D).slice(0, 20).map(([k, v]) => [txt(k, 30), typeof v === 'number' || typeof v === 'boolean' ? v : txt(v, 500)]));
    const row = { type, user_id: me.id, details, status: 'new', result: {} };
    const l = B.listing_id ? await C.getListing(int(B.listing_id)) : null;
    if (l) row.listing_id = l.id;
    if (['battery_check', 'garage_check'].includes(type)) {
      if (!l) fail(400, 'listing');
      const g = await run(sb.from('garages').select('*').eq('id', int(B.garage_id)).maybeSingle());
      if (!g || !(type === 'battery_check' ? g.ev_partner : g.check_partner)) fail(400, 'invalid_garage');
      if (type === 'battery_check' && l.seller_id !== me.id) fail(403, 'own_listing_only');
      if (type === 'garage_check' && l.seller_id === me.id) fail(400, 'own_listing');
      row.garage_id = g.id; row.target_id = l.seller_id;
      details.price = type === 'battery_check' ? s.price_battery_check : (g.check_price || s.price_garage_check);
    }
    if (type === 'reservation') {
      if (!l || l.kind === 'rent' || l.status !== 'approved') fail(400, 'not_live');
      if (l.seller_id === me.id) fail(400, 'own_listing');
      if (l.reserved_until && new Date(l.reserved_until) > new Date()) fail(400, 'reserved');
      const amount = int(D.amount);
      if (!(amount >= 500 && amount <= l.price)) fail(400, 'invalid_amount');
      details.amount = amount;
      row.target_id = l.seller_id;
    }
    if (type === 'cobroker') {
      if (!l || l.status !== 'approved' || l.seller_id === me.id) fail(400, 'listing');
      const split = int(D.split_pct);
      if (!(split >= 10 && split <= 90)) fail(400, 'invalid_split');
      details.split_pct = split; row.target_id = l.seller_id;
    }
    if (type === 'want' && !txt(D.make)) fail(400, 'missing_make');
    if (type === 'convoy' && !(int(D.cars) >= 2 && int(D.cars) <= 30)) fail(400, 'invalid_cars');
    const [r] = await run(sb.from('requests').insert(row).select());
    const who = `${esc(me.name)}${me.username ? ` (@${me.username})` : ''}`;
    const what = `${requestLabel(type)}${l ? ` for “${esc(l.title)}”` : ''}`;
    if (row.garage_id) await tellGarage(C, row.garage_id, `🔧 New ${what} from ${who}. Open Mekina360 → My requests.`);
    if (type === 'reservation') await notify(l.seller_id, `🔒 ${who} wants to reserve “${esc(l.title)}” with a ${Number(details.amount).toLocaleString('en-US')} birr deposit (${esc(details.method || 'payment')} ${esc(details.reference || '')}). Check you received it, then confirm in the app.`, 'Q');
    if (type === 'cobroker') await notify(l.seller_id, `🤝 Broker ${who} has a buyer for “${esc(l.title)}” and proposes a ${details.split_pct}% / ${100 - details.split_pct}% commission split. Accept or decline in the app.`, 'Q');
    if (type === 'want') await routeWant(C, r, me);
    if (!['reservation', 'cobroker', 'want'].includes(type)) await notifyAdmins(`📥 ${what} from ${who}.`, 'A', 'support');
    return { id: r.id };
  }
  if (is('GET', 'requests/mine')) {
    login();
    const [mine, incoming, garage, wants] = await Promise.all([
      run(sb.from('requests').select('*').eq('user_id', me.id).order('created_at', { ascending: false }).limit(50)),
      run(sb.from('requests').select('*').eq('target_id', me.id).neq('user_id', me.id).order('created_at', { ascending: false }).limit(50)),
      me.garage_id ? run(sb.from('requests').select('*').eq('garage_id', me.garage_id).order('created_at', { ascending: false }).limit(50)) : [],
      on('buyer_requests') && me.delala_verified ? run(sb.from('requests').select('*').eq('type', 'want').eq('status', 'new').order('created_at', { ascending: false }).limit(30)) : [],
    ]);
    const convoyCars = on('wedding_convoy') ? (await run(sb.from('requests').select('*').eq('type', 'convoy').in('status', ['new', 'in_progress']).limit(100))).filter((r) => (r.result?.cars || []).some((c) => c.owner_id === me.id)) : [];
    const fix = async (rows) => (await withListings(C, rows)).map(({ listings, ...r }) => r);
    return { mine: await fix(mine), incoming: await fix([...incoming, ...convoyCars]), garage: await fix(garage), wants: await fix(wants.filter((w) => w.user_id !== me.id)) };
  }
  if ((p = is('GET', 'requests/:id'))) {
    login();
    const r = await run(sb.from('requests').select('*').eq('id', int(p.id)).maybeSingle());
    if (!r) fail(404, 'not_found');
    const staff = me.garage_id && r.garage_id === me.garage_id;
    const convoyOwner = r.type === 'convoy' && (r.result?.cars || []).some((c) => c.owner_id === me.id);
    const broker = r.type === 'want' && me.delala_verified;
    if (!(r.user_id === me.id || r.target_id === me.id || staff || admin || convoyOwner || broker)) fail(404, 'not_found');
    const [full] = await withListings(C, [r]);
    // Contacts are shared once the other side agrees.
    if (["accepted", "done", "in_progress"].includes(r.status) && (r.user_id === me.id || r.target_id === me.id) && r.target_id) {
      full.contact = await contactOf(C, r.user_id === me.id ? r.target_id : r.user_id);
    }
    if (r.type === 'want' && r.user_id === me.id && r.result?.picked != null) full.contact = await contactOf(C, r.result.proposals[r.result.picked].broker_id);
    if (r.type === 'want' && broker && r.result?.picked != null && r.result.proposals[r.result.picked].broker_id === me.id) full.contact = await contactOf(C, r.user_id);
    if (r.type === 'garage_check' && r.target_id === me.id && !r.shared) full.result = {};
    if (r.type === 'want' && r.user_id !== me.id && !admin) full.result = { proposals: (r.result?.proposals || []).filter((x) => x.broker_id === me.id) };
    if (['reservation', 'paperwork', 'insurance'].includes(r.type) && r.listing_id) full.seller_name = (await contactOf(C, full.listing?.seller_id || r.target_id)).name;
    full.buyer_name = full.user?.name;
    return full;
  }
  if ((p = is('POST', 'requests/:id/action'))) {
    login();
    const r = await run(sb.from('requests').select('*').eq('id', int(p.id)).maybeSingle());
    if (!r) fail(404, 'not_found');
    const a = txt(B.action, 20);
    const upd = (patch) => run(sb.from('requests').update({ ...patch, updated_at: C.now() }).eq('id', r.id));
    const staff = (me.garage_id && r.garage_id === me.garage_id) || admin;
    const l = r.listing_id ? await C.getListing(r.listing_id).catch(() => null) : null;
    if (a === 'cancel') {
      if (r.user_id !== me.id && !admin) fail(403, 'forbidden');
      if (['done', 'cancelled'].includes(r.status)) fail(400, 'state');
      await upd({ status: 'cancelled' });
      if (r.type === 'reservation' && r.status === 'accepted' && l) await run(sb.from('listings').update({ reserved_until: null }).eq('id', l.id));
      if (r.target_id && r.target_id !== me.id) await notify(r.target_id, `${requestLabel(r.type)} #${r.id} was cancelled.`, 'Q');
      return { ok: true };
    }
    if (a === 'accept' || a === 'decline') {
      if (r.target_id !== me.id && !admin) fail(403, 'forbidden');
      if (r.status !== 'new') fail(400, 'state');
      const yes = a === 'accept';
      await upd({ status: yes ? 'accepted' : 'declined' });
      if (r.type === 'reservation' && yes && l) {
        await run(sb.from('listings').update({ reserved_until: new Date(Date.now() + (s.reserve_hours || 48) * 36e5).toISOString() }).eq('id', l.id));
        // Other reservation requests for this car are closed.
        const others = await run(sb.from('requests').select('id,user_id').eq('type', 'reservation').eq('listing_id', l.id).eq('status', 'new'));
        for (const o of others) { await run(sb.from('requests').update({ status: 'declined' }).eq('id', o.id)); await notify(o.user_id, `“${esc(l.title)}” was reserved by another buyer.`, `L${l.id}`); }
      }
      const msg = r.type === 'reservation'
        ? (yes ? `✅ The seller confirmed your deposit. “${esc(l?.title || '')}” is reserved for you for ${s.reserve_hours || 48} hours. Open the handover checklist in the app.` : `The seller didn’t confirm your reservation of “${esc(l?.title || '')}”. If you paid, contact them to get it back.`)
        : `${requestLabel(r.type)} for “${esc(l?.title || '')}” was ${yes ? 'accepted' : 'declined'}.`;
      await notify(r.user_id, msg, 'Q');
      return { ok: true };
    }
    if (a === 'result') {
      if (!staff) fail(403, 'forbidden');
      if (!['battery_check', 'garage_check'].includes(r.type)) fail(400, 'type');
      const res = { notes: txt(B.notes, 1500), photo: typeof B.photo === 'string' && B.photo.startsWith(C.photoBase()) ? B.photo : null, checked_at: C.now(), garage: (await run(sb.from('garages').select('name').eq('id', r.garage_id).maybeSingle()))?.name || '', by: me.id };
      if (r.type === 'battery_check') {
        const soh = int(B.soh);
        if (!(soh >= 1 && soh <= 100)) fail(400, 'invalid_battery_health');
        Object.assign(res, { soh, cells_mv: int(B.cells_mv) || null, fast_charges: Number.isFinite(int(B.fast_charges)) ? int(B.fast_charges) : null });
        if (l) await run(sb.from('listings').update({ battery_check: res, battery_health: soh }).eq('id', l.id));
        await notify(r.user_id, `🔋 Battery check done: ${soh}% health. The Battery Passport badge is on your listing.`, l ? `L${l.id}` : 'Q');
      } else {
        const score = int(B.score);
        res.score = score >= 1 && score <= 5 ? score : null;
        await notify(r.user_id, `🔧 Your garage check of “${esc(l?.title || '')}” is ready. Open My requests to read it.`, 'Q');
      }
      await upd({ status: 'done', result: res });
      return { ok: true };
    }
    if (a === 'share') {
      if (r.user_id !== me.id || r.type !== 'garage_check' || r.status !== 'done') fail(400, 'state');
      await upd({ shared: true });
      await notify(r.target_id, `🔧 A buyer shared a garage check of “${esc(l?.title || '')}” with you. You can show it on your listing if you want.`, 'Q');
      return { ok: true };
    }
    if (a === 'publish') {
      if (r.target_id !== me.id || r.type !== 'garage_check' || !r.shared) fail(400, 'state');
      await upd({ result: { ...r.result, published: !!B.on } });
      return { ok: true };
    }
    if (a === 'propose') {
      need(C, s, 'buyer_requests');
      if (r.type !== 'want' || r.status !== 'new' || !me.delala_verified) fail(403, 'verified_broker_only');
      const pl = await C.getListing(int(B.listing_id));
      if (pl.seller_id !== me.id || pl.status !== 'approved') fail(400, 'listing');
      const props = (r.result?.proposals || []).filter((x) => x.broker_id !== me.id);
      props.push({ broker_id: me.id, broker: me.name, listing_id: pl.id, note: txt(B.note, 300), at: C.now() });
      await upd({ result: { ...r.result, proposals: props.slice(-20) } });
      await notify(r.user_id, `🚗 A verified broker proposed “${esc(pl.title)}” for your request. Open My requests to compare.`, 'Q');
      return { ok: true };
    }
    if (a === 'pick') {
      if (r.user_id !== me.id || r.type !== 'want' || r.status !== 'new') fail(400, 'state');
      const i = int(B.index);
      const pr = r.result?.proposals?.[i];
      if (!pr) fail(400, 'invalid');
      await upd({ status: 'accepted', target_id: pr.broker_id, result: { ...r.result, picked: i } });
      await notify(pr.broker_id, `🎉 ${esc(me.name)} picked your car for their request. Their contact is in My requests.`, 'Q');
      for (const o of r.result.proposals) if (o.broker_id !== pr.broker_id) await notify(o.broker_id, 'The buyer picked another car for a request you answered. Thanks for proposing.', 'Q');
      return { ok: true };
    }
    if (a === 'car') {
      need(C, s, 'wedding_convoy');
      const cars = r.result?.cars || [];
      const c = cars.find((x) => x.listing_id === int(B.listing_id) && x.owner_id === me.id);
      if (!c) fail(403, 'forbidden');
      c.status = B.answer === 'yes' ? 'accepted' : 'declined';
      await upd({ result: { ...r.result, cars } });
      await notifyAdmins(`💐 Convoy #${r.id}: owner ${esc(me.name)} ${c.status} listing #${c.listing_id}.`, 'A', 'support');
      return { ok: true };
    }
    // ----- admin actions -----
    if (!admin) fail(403, 'admin');
    if (a === 'status') {
      const st = txt(B.status, 20);
      await upd({ status: st, result: { ...r.result, admin_note: txt(B.note, 1000) || r.result?.admin_note } });
      if (B.tell !== false) await notify(r.user_id, `${requestLabel(r.type)} #${r.id}: ${st.replace('_', ' ')}.${B.note ? `\n${esc(txt(B.note, 1000))}` : ''}`, 'Q');
      await C.logAction(me, 'request_status', r.id, `${r.type} ${st}`);
      return { ok: true };
    }
    if (a === 'assign_garage') { await upd({ garage_id: int(B.garage_id) || null }); await tellGarage(C, int(B.garage_id), `🔧 ${requestLabel(r.type)} #${r.id} was assigned to your garage.`); return { ok: true }; }
    if (a === 'convoy_cars') {
      const items = (Array.isArray(B.cars) ? B.cars : []).slice(0, 30);
      const old = r.result?.cars || [];
      const cars = [];
      for (const it of items) {
        const cl = await C.getListing(int(it.listing_id));
        if (cl.kind !== 'rent') fail(400, 'not_rent');
        const prev = old.find((x) => x.listing_id === cl.id);
        const car = { listing_id: cl.id, owner_id: cl.seller_id, title: cl.title, price: int(it.price) || cl.price, status: prev?.status || 'asked' };
        cars.push(car);
        if (!prev) await C.tg('sendMessage', { chat_id: cl.seller_id, parse_mode: 'HTML', text: `💐 <b>Wedding convoy request</b>\nDate: ${esc(r.details.date || '')}\nRoute: ${esc(r.details.route || '')}\nYour car: ${esc(cl.title)} · ${car.price.toLocaleString('en-US')} birr for the day\n\nCan your car join?`, reply_markup: { inline_keyboard: [[{ text: '✅ Yes', callback_data: `cv:${r.id}:${cl.id}:y` }, { text: '❌ No', callback_data: `cv:${r.id}:${cl.id}:n` }]] } }).catch(() => {});
      }
      await upd({ status: 'in_progress', result: { ...r.result, cars, total: cars.reduce((t, x) => t + x.price, 0) } });
      return { ok: true };
    }
    if (a === 'proposal') {
      const items = [];
      for (const it of (Array.isArray(B.items) ? B.items : []).slice(0, 20)) {
        const pl = await C.getListing(int(it.listing_id));
        items.push({ listing_id: pl.id, title: pl.title, monthly: int(it.monthly) || pl.rent_monthly || pl.price * 30, driver: !!it.driver });
      }
      await upd({ status: 'in_progress', result: { ...r.result, items, terms: txt(B.terms, 2000), valid_until: txt(B.valid_until, 10) } });
      await notify(r.user_id, `📄 Your leasing proposal #${r.id} is ready. Open My requests to view and print it.`, 'Q');
      return { ok: true };
    }
    fail(400, 'invalid_action');
  }
  if (is('GET', 'admin/requests')) {
    let q = sb.from('requests').select('*').order('created_at', { ascending: false }).limit(200);
    if (Q.type) q = q.eq('type', txt(Q.type, 20));
    if (Q.status) q = q.eq('status', txt(Q.status, 20));
    return (await withListings(C, await run(q))).map(({ listings, ...r }) => r);
  }

  // ----- chargers -----
  if (is('GET', 'chargers')) {
    need(C, s, on('charger_status') ? 'charger_status' : 'ev_trip_check');
    const [ch, rep] = await Promise.all([
      run(sb.from('chargers').select('*').eq('active', true).order('city').order('name')),
      run(sb.from('charger_reports').select('charger_id,status,created_at').gte('created_at', new Date(Date.now() - 3 * 36e5).toISOString()).order('created_at', { ascending: false })),
    ]);
    return ch.map((c) => { const r = rep.filter((x) => x.charger_id === c.id); return { ...c, status: r[0]?.status || null, reported_at: r[0]?.created_at || null, reports: r.length }; });
  }
  if ((p = is('POST', 'chargers/:id/report'))) {
    login(); need(C, s, 'charger_status');
    const st = txt(B.status, 10);
    if (!CHARGER_STATUS.some(([k]) => k === st)) fail(400, 'invalid_status');
    const recent = await cnt(sb.from('charger_reports').select('id', { count: 'exact', head: true }).eq('user_id', me.id).gte('created_at', new Date(Date.now() - 36e5).toISOString()));
    if (recent >= 10) fail(429, 'slow_down');
    await run(sb.from('charger_reports').insert({ charger_id: int(p.id), user_id: me.id, status: st }));
    return { ok: true };
  }
  if (is('POST', 'admin/chargers')) {
    const row = { name: txt(B.name, 80), operator: txt(B.operator, 60), city: txt(B.city, 40) || 'Addis Ababa', area: txt(B.area, 60), map_url: /^https:\/\//.test(B.map_url || '') ? txt(B.map_url, 300) : '', power_kw: int(B.power_kw) || null, plugs: txt(B.plugs, 60), note: txt(B.note, 300), active: B.active !== false };
    if (row.name.length < 2) fail(400, 'invalid_name');
    if (B.id) await run(sb.from('chargers').update(row).eq('id', int(B.id))); else await run(sb.from('chargers').insert(row));
    return { ok: true };
  }
  if ((p = is('DELETE', 'admin/chargers/:id'))) { await run(sb.from('chargers').delete().eq('id', int(p.id))); return { ok: true }; }
  if (is('GET', 'admin/chargers')) return run(sb.from('chargers').select('*').order('city').order('name'));

  // ----- parts score -----
  if (is('POST', 'parts-score')) {
    login(); need(C, s, 'parts_score');
    if (!me.garage_id && !admin) fail(403, 'garage_only');
    const make = txt(B.make, 40), model = txt(B.model, 60), score = int(B.score);
    if (!make || !model || !(score >= 1 && score <= 5)) fail(400, 'invalid');
    const gid = me.garage_id || int(B.garage_id) || null;
    const old = await run(sb.from('parts_scores').select('id').ilike('make', make).ilike('model', model).eq('garage_id', gid));
    if (old.length) await run(sb.from('parts_scores').update({ score, user_id: me.id, updated_at: C.now() }).eq('id', old[0].id));
    else await run(sb.from('parts_scores').insert({ make, model, score, garage_id: gid, user_id: me.id }));
    return { ok: true };
  }
  if (is('GET', 'parts-scores')) { need(C, s, 'parts_score'); return run(sb.from('parts_scores').select('*').order('make').limit(500)); }

  // ----- live-proof code -----
  if (is('GET', 'proof/code')) {
    login(); need(C, s, 'live_proof');
    return { code: await proofCode(C, me) };
  }

  // ----- Channel Bot -----
  if (is('GET', 'channels/mine')) { login(); need(C, s, 'channel_bot'); return run(sb.from('partner_channels').select('*').eq('owner_id', me.id)); }
  if ((p = is('POST', 'listings/:id/to-channel'))) {
    login(); need(C, s, 'channel_bot');
    const l = await C.getListing(int(p.id));
    if (l.seller_id !== me.id && !admin) fail(403, 'forbidden');
    if (l.status !== 'approved') fail(400, 'not_live');
    const ch = await run(sb.from('partner_channels').select('*').eq('chat_id', Number(B.chat_id) || 0).eq('owner_id', me.id).eq('active', true).maybeSingle());
    if (!ch) fail(400, 'channel');
    const cap = await C.caption(l, false, s);
    const kb = { inline_keyboard: [[{ text: '🚗 View details / Make offer', url: C.deepLink(on('share_boost') ? `L${l.id}r${l.seller_id}` : `L${l.id}`) }]] };
    const r = await C.tg('sendPhoto', { chat_id: ch.chat_id, photo: l.photos[0], caption: cap.slice(0, 1024), parse_mode: 'HTML', reply_markup: kb });
    if (!r?.ok) fail(400, 'channel_post_failed');
    return { ok: true };
  }
  if ((p = is('POST', 'listings/:id/submit'))) {
    login();
    const l = await C.getListing(int(p.id));
    if (l.seller_id !== me.id || l.status !== 'draft') fail(400, 'state');
    await C.submitDraft(l, me, s);
    return { ok: true, status: 'pending' };
  }
  if (is('GET', 'admin/channels')) {
    const ch = await run(sb.from('partner_channels').select('*').order('added_at', { ascending: false }));
    return (await withListings(C, ch.map((c) => ({ ...c, user_id: c.owner_id })))).map(({ listings, listing, garage, target, ...c }) => c);
  }
  if ((p = is('POST', 'admin/channels/:id'))) { await run(sb.from('partner_channels').update({ active: !!B.active }).eq('chat_id', Number(p.id))); return { ok: true }; }

  // ----- brokers -----
  if (is('GET', 'delalas')) {
    need(C, s, 'delala_program');
    const us = await run(sb.from('users').select('id,name,username,verified,delala_verified,pro_until,created_at').eq('delala_verified', true).limit(100));
    const out = await Promise.all(us.map(async (u) => ({ ...u, pro: isPro(u), pro_until: undefined, ...(await brokerStats(C, u.id)) })));
    return out.sort((a, b) => b.sold - a.sold);
  }
  if ((p = is('GET', 'delalas/:id'))) { need(C, s, 'delala_program'); return brokerStats(C, int(p.id)); }

  // ----- payments -----
  // Two ways to pay: Chapa (if CHAPA_SECRET_KEY is set) or a transfer to one of the admin's accounts,
  // with a screenshot that an admin checks by hand.
  if (is('POST', 'pay/start')) {
    login();
    const purpose = txt(B.purpose, 10);
    if (purpose === 'pro' || purpose === 'pro3') need(C, s, 'delala_pro'); else if (purpose === 'boost') need(C, s, 'paid_boost'); else if (purpose !== 'service') fail(400, 'invalid_purpose');
    let listing_id = null; let request_id = null; let amount = 0;
    if (purpose === 'boost') { const l = await C.getListing(int(B.listing_id)); if (l.seller_id !== me.id || l.status !== 'approved') fail(400, 'not_live'); listing_id = l.id; amount = s.price_boost_week; }
    if (purpose === 'pro') amount = s.price_pro_month;
    if (purpose === 'pro3') amount = s.price_pro_3months;
    if (purpose === 'service') {
      const r = await run(sb.from('requests').select('id,user_id,details,listing_id,type').eq('id', int(B.request_id)).maybeSingle());
      if (!r || r.user_id !== me.id) fail(404, 'not_found');
      if (r.details?.paid) fail(400, 'already_paid');
      request_id = r.id; listing_id = r.listing_id || null; amount = Number(r.details?.price) || 0;
    }
    amount = Math.round(amount);
    if (!(amount > 0)) fail(400, 'price_not_set');
    const open = await run(sb.from('payments').select('id').eq('user_id', me.id).eq('purpose', purpose).eq('status', 'pending').limit(5));
    const tx_ref = `m360-${purpose}-${me.id}-${crypto.randomBytes(5).toString('hex')}`;
    const chapa = !!process.env.CHAPA_SECRET_KEY && !B.receipt;
    if (!chapa) {
      // Manual: the screenshot is required, and stored privately (only admins see it, through short-lived links).
      if (open.length >= 3) fail(400, 'too_many_pending');
      const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(B.receipt || '');
      if (!m) fail(400, 'receipt_required');
      const raw = Buffer.from(m[2], 'base64');
      if (raw.length > 4_000_000) fail(400, 'too_large');
      const buf = await sharp(raw).rotate().resize({ width: 1600, height: 2400, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer().catch(() => fail(400, 'image'));
      const receipt = `${me.id}/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from('receipts').upload(receipt, buf, { contentType: 'image/jpeg' });
      if (error) throw error;
      const account = txt(B.account, 120);
      const [pay] = await run(sb.from('payments').insert({ user_id: me.id, purpose, listing_id, request_id, amount, tx_ref, method: 'manual', reference: txt(B.reference, 80), receipt, account, status: 'pending' }).select());
      await alertAdmins(C, pay, me);
      return { id: pay.id, manual: true, amount, status: 'pending' };
    }
    const [pay] = await run(sb.from('payments').insert({ user_id: me.id, purpose, listing_id, request_id, amount, tx_ref, method: 'chapa', status: 'pending' }).select());
    const label = purpose === 'pro' ? 'Broker Pro 30 days' : purpose === 'pro3' ? 'Broker Pro 90 days' : purpose === 'boost' ? 'Featured listing' : 'Service';
    const r = await fetch(`${CHAPA}/transaction/initialize`, {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.CHAPA_SECRET_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: String(amount), currency: 'ETB', tx_ref, first_name: (me.name || 'Mekina360').split(' ')[0].slice(0, 30), callback_url: `${C.APP_URL}/api/pay/callback`, return_url: `${C.APP_URL}/?open=E`, customization: { title: 'Mekina360', description: label } }),
    }).then((x) => x.json()).catch(() => null);
    if (r?.status === 'success' && r.data?.checkout_url) return { id: pay.id, checkout_url: r.data.checkout_url };
    await run(sb.from('payments').update({ status: 'failed' }).eq('id', pay.id));
    fail(502, 'pay_unavailable');
  }
  if (is('GET', 'payments/mine')) {
    login();
    const rows = await run(sb.from('payments').select('id,purpose,listing_id,request_id,amount,status,method,reference,account,note,created_at,paid_at').eq('user_id', me.id).order('created_at', { ascending: false }).limit(50));
    return rows.map(({ receipt, tx_ref, reviewed_by, ...x }) => x);
  }
  if (is('GET', 'admin/payments')) {
    const rows = (await withListings(C, await run(sb.from('payments').select('*').order('created_at', { ascending: false }).limit(200)))).map(({ listings, garage, target, ...x }) => x);
    // Screenshots are private: give the admin short-lived links.
    await Promise.all(rows.map(async (r) => { if (r.receipt) r.receipt_url = await receiptUrl(C, r.receipt); delete r.receipt; }));
    return rows;
  }
  if ((p = is('POST', 'admin/payments/:id'))) {
    const pay = await run(sb.from('payments').select('*').eq('id', int(p.id)).single());
    await reviewPayment(C, pay, B.status, txt(B.note, 200), me, txt(B.reference, 80));
    return { ok: true };
  }

  // ----- people: brokers, businesses, garage staff, Pro -----
  if (is('GET', 'admin/people')) {
    const t = C.clean(Q.q);
    let q = sb.from('users').select('id,name,username,verified,delala_verified,business_verified,org_name,tin,garage_id,pro_until').order('id', { ascending: false }).limit(40);
    if (t) q = q.or(`name.ilike.%${t}%,username.ilike.%${t}%`);
    else q = q.or('delala_verified.eq.true,business_verified.eq.true,garage_id.not.is.null');
    return run(q);
  }
  if ((p = is('POST', 'admin/people/:id'))) {
    const patch = {};
    for (const k of ['delala_verified', 'business_verified']) if (B[k] !== undefined) patch[k] = !!B[k];
    if (B.org_name !== undefined) patch.org_name = txt(B.org_name, 80);
    if (B.tin !== undefined) patch.tin = txt(B.tin, 20);
    if (B.garage_id !== undefined) patch.garage_id = int(B.garage_id) || null;
    if (B.pro_days !== undefined) patch.pro_until = int(B.pro_days) > 0 ? new Date(Date.now() + int(B.pro_days) * 864e5).toISOString() : null;
    await run(sb.from('users').update(patch).eq('id', int(p.id)));
    if (patch.delala_verified) await notify(int(p.id), '🤝 You are now a Verified broker on Mekina360. Your listings show the badge, and buyer requests come to you.', 'E');
    if (patch.garage_id) await notify(int(p.id), '🔧 You were added as garage staff on Mekina360. Battery and garage checks for your garage appear in My requests.', 'Q');
    await C.logAction(me, 'people', p.id, JSON.stringify(patch));
    return { ok: true };
  }
  if (is('GET', 'admin/partner-garages')) return run(sb.from('garages').select('id,name,area,city,ev,ev_partner,check_partner,check_price').order('name'));
  if ((p = is('POST', 'admin/partner-garages/:id'))) {
    const patch = {};
    for (const k of ['ev_partner', 'check_partner']) if (B[k] !== undefined) patch[k] = !!B[k];
    if (B.check_price !== undefined) patch.check_price = int(B.check_price) || null;
    await run(sb.from('garages').update(patch).eq('id', int(p.id)));
    return { ok: true };
  }

  // ----- price cards, finance leads, API keys -----
  if (is('GET', 'price-index')) { need(C, s, 'price_cards'); return C.priceIndex(); }
  if (is('POST', 'admin/price-card')) {
    need(C, s, 'price_cards');
    const url = String(B.url || '');
    if (!url.startsWith(`${C.photoBase()}broadcast/`)) fail(400, 'image');
    const chat = process.env.CHANNEL_ID;
    if (!chat) fail(400, 'no_channel');
    const r = await C.tg('sendPhoto', { chat_id: chat, photo: url, caption: txt(B.caption, 1000), parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: '💰 What is my car worth?', url: C.deepLink('W') }]] } });
    if (!r?.ok) fail(400, 'channel_post_failed');
    return { ok: true };
  }
  // ----- market prices from the web -----
  if (is('GET', 'admin/market')) {
    const [sources, dealer, total] = await Promise.all([
      run(sb.from('market_sources').select('*').order('kind').order('name')),
      run(sb.from('market_prices').select('id,brand,model,year,price,source_id,seen_at').eq('condition', 'dealer').order('brand').limit(500)),
      cnt(sb.from('market_prices').select('id', { count: 'exact', head: true }).gte('seen_at', C.ago(60)).neq('condition', 'dealer')),
    ]);
    return { sources, dealer, total, top: (await marketGroups(C, {})).filter((g) => !g.dealer).slice(0, 15) };
  }
  if (is('POST', 'admin/market/sources')) {
    const kind = ['telegram', 'web'].includes(B.kind) ? B.kind : fail(400, 'invalid_kind');
    let url = txt(B.url, 1000);
    if (kind === 'telegram') { url = url.replace(/^https?:\/\/t\.me\/(s\/)?/, '@').replace(/^([A-Za-z])/, '@$1').split(/[/?\s]/)[0]; if (!/^@[A-Za-z0-9_]{4,64}$/.test(url)) fail(400, 'invalid_channel'); }
    else if (!url.split(/\s+/).every((u) => /^https?:\/\/[^\s]+$/.test(u))) fail(400, 'invalid_url');
    const row = { kind, url, name: txt(B.name, 80) || url, link_re: txt(B.link_re, 200), active: B.active !== false, note: txt(B.note, 200) };
    if (row.link_re) { try { new RegExp(row.link_re); } catch { fail(400, 'invalid_pattern'); } }
    if (B.id) await run(sb.from('market_sources').update(row).eq('id', int(B.id))); else await run(sb.from('market_sources').insert(row));
    return { ok: true };
  }
  if ((p = is('DELETE', 'admin/market/sources/:id'))) { await run(sb.from('market_sources').delete().eq('id', int(p.id))); return { ok: true }; }
  if (is('POST', 'admin/market/run')) {
    need(C, s, 'market_prices');
    return { report: await runMarket(C, { force: true, sourceId: B.id ? int(B.id) : null, budgetMs: 45000 }) };
  }
  if (is('POST', 'admin/market/dealer')) {
    const dealer = txt(B.dealer, 60) || 'Dealer';
    const make = txt(B.make, 40), model = txt(B.model, 60), year = int(B.year), price = int(B.price);
    if (!make || !model || !(price > 50000)) fail(400, 'invalid');
    let src = await run(sb.from('market_sources').select('id').eq('name', `Dealer: ${dealer}`).maybeSingle());
    if (!src) [src] = await run(sb.from('market_sources').insert({ kind: 'dealer', name: `Dealer: ${dealer}`, url: '', active: true }).select());
    await run(sb.from('market_prices').insert({ source_id: src.id, ext_id: `dealer-${crypto.randomUUID()}`, brand: make, model, year: year || new Date().getFullYear(), price, condition: 'dealer', seen_at: C.now() }));
    return { ok: true };
  }
  if ((p = is('DELETE', 'admin/market/dealer/:id'))) { await run(sb.from('market_prices').delete().eq('id', int(p.id)).eq('condition', 'dealer')); return { ok: true }; }
  if (is('GET', 'admin/finance-leads')) { need(C, s, 'finance_leads'); return run(sb.from('finance_requests').select('*').order('created_at', { ascending: false }).limit(1000)); }
  if (is('GET', 'admin/api-keys')) return run(sb.from('api_keys').select('id,name,active,calls,last_used,created_at').order('created_at', { ascending: false }));
  if (is('POST', 'admin/api-keys')) {
    const name = txt(B.name, 60);
    if (name.length < 2) fail(400, 'invalid_name');
    const key = `m360_${crypto.randomBytes(24).toString('base64url')}`;
    await run(sb.from('api_keys').insert({ name, key_hash: crypto.createHash('sha256').update(key).digest('hex'), active: true, calls: 0 }));
    await C.logAction(me, 'api_key_create', name);
    return { key };
  }
  if ((p = is('POST', 'admin/api-keys/:id'))) { await run(sb.from('api_keys').update({ active: !!B.active }).eq('id', int(p.id))); return { ok: true }; }
  return undefined;
}

async function brokerStats(C, id) {
  const { sb, cnt, run } = C;
  const [sold, live, offers] = await Promise.all([
    cnt(sb.from('listings').select('id', { count: 'exact', head: true }).eq('seller_id', id).eq('status', 'sold')),
    cnt(sb.from('listings').select('id', { count: 'exact', head: true }).eq('seller_id', id).eq('status', 'approved')),
    run(sb.from('offers').select('status,created_at,responded_at').eq('seller_id', id).gte('created_at', C.ago(180)).limit(500)),
  ]);
  const answered = offers.filter((o) => o.responded_at);
  const hours = answered.map((o) => (new Date(o.responded_at) - new Date(o.created_at)) / 36e5).sort((a, b) => a - b);
  return { sold, live, offers: offers.length, response_rate: offers.length ? Math.round((answered.length / offers.length) * 100) : null, reply_hours: hours.length ? Math.round(hours[Math.floor(hours.length / 2)] * 10) / 10 : null };
}

async function routeWant(C, r, me) {
  const { sb, run } = C;
  const d = r.details;
  const brokers = await run(sb.from('users').select('id').eq('delala_verified', true).limit(500));
  if (!brokers.length) return;
  let q = sb.from('listings').select('seller_id').in('seller_id', brokers.map((b) => b.id)).in('status', ['approved', 'sold']).ilike('brand', String(d.make));
  if (d.model) q = q.ilike('model', `%${C.clean(d.model)}%`);
  const hits = new Set((await run(q.limit(500))).map((x) => x.seller_id));
  const targets = (hits.size ? [...hits] : brokers.map((b) => b.id)).filter((id) => id !== me.id).slice(0, 40);
  const what = [d.make, d.model, d.year_min && `${d.year_min}${d.year_max ? `–${d.year_max}` : '+'}`, d.max_price && `up to ${Number(d.max_price).toLocaleString('en-US')} birr`].filter(Boolean).join(' ');
  for (const id of targets) await C.notify(id, `🔎 <b>Buyer request</b>: ${C.esc(what)}${d.note ? `\n“${C.esc(String(d.note).slice(0, 200))}”` : ''}\nHave a match? Propose one of your cars in the app.`, 'Q');
}

export async function proofCode(C, me) {
  const fresh = me.proof_code && me.proof_code_at && Date.now() - new Date(me.proof_code_at) < 30 * 60e3;
  if (fresh) return me.proof_code;
  const code = String(crypto.randomInt(1000, 10000));
  await C.run(C.sb.from('users').update({ proof_code: code, proof_code_at: C.now() }).eq('id', me.id));
  me.proof_code = code; me.proof_code_at = C.now();
  return code;
}

// ---------- bot: channels, convoy answers, chargers, proof codes ----------
// Car details from a channel caption (same reader as Forward to import, without the private _ fields).
export function parseCaption(text, s = {}) {
  return Object.fromEntries(Object.entries(parsePost(text, s)).filter(([k]) => !k.startsWith('_')));
}
async function savePhoto(C, ownerId, fileId) {
  const f = await C.tg('getFile', { file_id: fileId });
  const path = f?.result?.file_path;
  if (!path) return null;
  const r = await fetch(`https://api.telegram.org/file/bot${process.env.BOT_TOKEN}/${path}`);
  if (!r.ok) return null;
  const s = await C.settings();
  const buf = await C.watermark(Buffer.from(await r.arrayBuffer()), { enabled: s.watermark, position: s.watermark_position, size: s.watermark_size });
  const key = `${ownerId}/${crypto.randomUUID()}.jpg`;
  const { error } = await C.sb.storage.from('photos').upload(key, buf, { contentType: 'image/jpeg', cacheControl: '31536000' });
  return error ? null : C.photoBase() + key;
}

export async function featureBot(update, C) {
  const { sb, run } = C;
  // The bot was added to (or removed from) a channel.
  if (update.my_chat_member) {
    const u = update.my_chat_member;
    if (u.chat?.type !== 'channel') return true;
    const s = await C.settings();
    const admin = u.new_chat_member?.status === 'administrator';
    const owner = u.from && !u.from.is_bot ? await C.upsertUser(u.from) : null;
    if (admin && owner && featureOn(s, 'channel_bot')) {
      if (featureOn(s, 'delala_pro') && s.channel_bot_pro_only && !isPro(owner)) { await C.notify(owner.id, 'The Channel Bot is for Broker Pro members. Upgrade in the app, then add the bot again.', 'E'); return true; }
      await run(sb.from('partner_channels').upsert({ chat_id: u.chat.id, title: String(u.chat.title || '').slice(0, 80), username: u.chat.username || '', owner_id: owner.id, active: true }));
      await C.notify(owner.id, `📣 <b>${C.esc(u.chat.title || 'Your channel')}</b> is connected to Mekina360.\n• Cars you post there (photo + caption) become draft listings for you to finish in the app.\n• On any of your live listings, tap “Post to my channel”.`, 'E');
    } else await run(sb.from('partner_channels').update({ active: false }).eq('chat_id', u.chat.id));
    return true;
  }
  // A post in a connected channel: photos with a caption become a draft listing for the channel owner.
  if (update.channel_post) {
    const m = update.channel_post;
    const s = await C.settings();
    if (!featureOn(s, 'channel_bot') || !m.photo?.length) return true;
    const ch = await run(sb.from('partner_channels').select('*').eq('chat_id', m.chat.id).eq('active', true).maybeSingle());
    if (!ch?.owner_id) return true;
    const src = m.media_group_id ? `g:${m.chat.id}:${m.media_group_id}` : `m:${m.chat.id}:${m.message_id}`;
    const url = await savePhoto(C, ch.owner_id, m.photo[m.photo.length - 1].file_id);
    const existing = await run(sb.from('listings').select('id,photos,descr').eq('channel_src', src).maybeSingle());
    if (existing) {
      const patch = { photos: [...(existing.photos || []), url].filter(Boolean).slice(0, s.max_photos) };
      if (m.caption && !existing.descr) Object.assign(patch, { descr: m.caption.slice(0, 2000), ...parseCaption(m.caption, s) });
      await run(sb.from('listings').update(patch).eq('id', existing.id));
      return true;
    }
    const guess = parseCaption(m.caption, s);
    const title = [guess.year, guess.brand, guess.model].filter(Boolean).join(' ') || String(m.caption || 'Car from my channel').split('\n')[0].slice(0, 80);
    const [row] = await run(sb.from('listings').insert({
      kind: 'sale', status: 'draft', seller_id: ch.owner_id, broker: true, channel_src: src, title: title.length >= 3 ? title : 'Car from my channel',
      descr: String(m.caption || '').slice(0, 2000), category: s.categories[0], price: guess.price || 1, photos: url ? [url] : [], ...guess,
    }).select());
    await run(sb.from('partner_channels').update({ imported: (ch.imported || 0) + 1 }).eq('chat_id', ch.chat_id));
    await C.notify(ch.owner_id, `📝 New draft from <b>${C.esc(ch.title)}</b>: “${C.esc(row.title)}”. Check the details and send it for review.`, `L${row.id}`);
    return true;
  }
  const q = update.callback_query;
  if (q?.data?.startsWith('fi:')) return forwardCallback(C, q);
  if (q?.data?.startsWith('py:')) return payCallbackBot(C, q);
  if (update.message?.chat?.type === 'private' && isForward(update.message)) {
    const me = await C.upsertUser(update.message.from);
    if (!can(me, 'moderate')) return false;
    const s = await C.settings();
    if (!featureOn(s, 'forward_import')) { await C.tg('sendMessage', { chat_id: me.id, text: 'Forward to import is switched off in Admin → Features.' }); return true; }
    await forwardImport(C, update.message, me, s);
    return true;
  }
  if (q?.data?.startsWith('cv:')) {
    const [, rid, lid, ans] = q.data.split(':');
    const me = await C.upsertUser(q.from);
    const r = await run(sb.from('requests').select('*').eq('id', +rid).maybeSingle());
    const cars = r?.result?.cars || [];
    const c = cars.find((x) => x.listing_id === +lid && x.owner_id === me.id);
    if (!c) { await C.tg('answerCallbackQuery', { callback_query_id: q.id, text: 'This request is closed.' }); return true; }
    c.status = ans === 'y' ? 'accepted' : 'declined';
    await run(sb.from('requests').update({ result: { ...r.result, cars }, updated_at: C.now() }).eq('id', r.id));
    await C.tg('answerCallbackQuery', { callback_query_id: q.id, text: ans === 'y' ? 'Thanks! The team will confirm the details.' : 'OK, noted.' });
    await C.tg('editMessageReplyMarkup', { chat_id: q.message.chat.id, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
    await C.notifyAdmins(`💐 Convoy #${r.id}: ${C.esc(me.name)} ${c.status} (listing #${c.listing_id}).`, 'A', 'support');
    return true;
  }
  if (q?.data?.startsWith('cs:')) {
    const [, cid, st] = q.data.split(':');
    const me = await C.upsertUser(q.from);
    await run(sb.from('charger_reports').insert({ charger_id: +cid, user_id: me.id, status: st }));
    await C.tg('answerCallbackQuery', { callback_query_id: q.id, text: 'Thanks! Other drivers will see it.' });
    return true;
  }
  const m = update.message;
  if (m?.chat?.type === 'private' && /^\/(chargers|proof)\b/.test(m.text || '')) {
    const s = await C.settings();
    const me = await C.upsertUser(m.from);
    const say = (text, extra = {}) => C.tg('sendMessage', { chat_id: m.chat.id, text, parse_mode: 'HTML', ...extra });
    if (m.text.startsWith('/proof')) {
      if (!featureOn(s, 'live_proof')) return false;
      await say(`📸 Your photo code: <b>${await proofCode(C, me)}</b>\nWrite it on paper, put it on the dashboard and take the photo in the app with the plate in view. The code works for 30 minutes.`);
      return true;
    }
    if (!featureOn(s, 'charger_status')) return false;
    const ch = await run(sb.from('chargers').select('*').eq('active', true).order('city').limit(15));
    if (!ch.length) { await say('No chargers listed yet.'); return true; }
    for (const c of ch.slice(0, 8)) {
      await say(`⚡ <b>${C.esc(c.name)}</b>\n${C.esc([c.area, c.city].filter(Boolean).join(', '))}${c.power_kw ? ` · ${c.power_kw} kW` : ''}\nHow is it right now?`, {
        reply_markup: { inline_keyboard: [CHARGER_STATUS.map(([k, label]) => ({ text: label, callback_data: `cs:${c.id}:${k}` }))] },
      });
    }
    return true;
  }
  return false;
}

// ---------- Forward to import (admins) ----------
const NEED = [['brand', 'Make'], ['model', 'Model'], ['year', 'Year'], ['price', 'Price'], ['mileage', 'Mileage'], ['transmission', 'Gearbox'], ['fuel', 'Fuel']];
async function syncPhotos(C, l, s) {
  const ph = await C.run(C.sb.from('forward_photos').select('url,msg_id').eq('src', l.channel_src).order('msg_id', { ascending: true }));
  const photos = ph.map((p) => p.url).slice(0, s.max_photos || 10);
  await C.run(C.sb.from('listings').update({ photos }).eq('id', l.id));
  return photos;
}
function preview(C, l, src, who, ai, n) {
  const v = (k) => {
    const x = l[k];
    if (x == null || x === '') return null;
    if (k === 'price') return `${Number(x).toLocaleString('en-US')} birr${l.negotiable ? ' (negotiable)' : ''}`;
    if (k === 'mileage') return `${Number(x).toLocaleString('en-US')} km`;
    if (k === 'transmission') return transLabel(x);
    if (k === 'fuel') return fuelLabel(x);
    return String(x);
  };
  const lines = NEED.map(([k, label]) => `${v(k) ? '✅' : '❓'} ${label}: ${C.esc(v(k) || 'not found')}`);
  const more = [['Category', l.category], ['Engine', l.engine_size], ['Colour', l.color], ['Duty', l.duty && dutyLabel(l.duty)], ['Libre', l.libre], ['Owners', l.owners], ['Area', [l.area, l.city].filter(Boolean).join(', ')], ['Range', l.range_km && `${l.range_km} km`], ['Battery', l.battery_health && `${l.battery_health}%`]]
    .filter(([, x]) => x).map(([k, x]) => `• ${k}: ${C.esc(String(x))}`);
  return `📥 <b>Read from ${C.esc(who.name)}</b>${ai ? ' (with Claude)' : ''}\n\n${lines.join('\n')}${more.length ? `\n${more.join('\n')}` : ''}\n📷 Photos: ${n}${n ? '' : ' (forward the post with its photos)'}\n\n🔒 Original contact (only admins see it): ${C.esc(src.owner_note || '—')}\n\nPublish only after the owner has agreed. It goes live as your broker listing, without their phone number.`;
}
async function forwardImport(C, m, me, s) {
  const { sb, run } = C;
  const who = forwardSource(m);
  const src = `fw:${me.id}:${m.media_group_id || who.key}`;
  const text = m.caption || m.text || '';
  let url = null;
  if (m.photo?.length) {
    url = await savePhoto(C, me.id, m.photo[m.photo.length - 1].file_id);
    if (url) await run(sb.from('forward_photos').insert({ src, url, msg_id: m.message_id }));
  }
  let l = await run(sb.from('listings').select('*').eq('channel_src', src).maybeSingle());
  if (!l) {
    try {
      [l] = await run(sb.from('listings').insert({ kind: 'sale', status: 'draft', seller_id: me.id, broker: true, channel_src: src, title: 'Car from a forwarded post', descr: '', category: s.categories[0], price: 1, photos: url ? [url] : [] }).select());
    } catch { l = await run(sb.from('listings').select('*').eq('channel_src', src).maybeSingle()); }   // another photo of the same album got there first
  }
  if (!l) return;
  const photos = await syncPhotos(C, l, s);
  // Album photos without a caption: wait for the part with the text.
  if (!text && m.media_group_id) return;
  if (!text && l.descr) return;
  const { fields, ai } = await readPost(text, s);
  const clean = Object.fromEntries(Object.entries(fields).filter(([k]) => !k.startsWith('_')));
  const _summary = fields._summary;
  const descr = [cleanDescription(text), _summary && `—\n${_summary}`].filter(Boolean).join('\n\n').slice(0, 2000) || null;
  const patch = { ...clean, title: clean.title || 'Car from a forwarded post', descr, category: clean.category || l.category, price: clean.price || 1 };
  const [row] = await run(sb.from('listings').update(patch).eq('id', l.id).select());
  const c = contacts(text);
  const owner_note = [`From ${who.name}`, c.phones.length && `phone ${c.phones.join(', ')}`, c.users.length && c.users.join(' ')].filter(Boolean).join(' · ').slice(0, 500);
  const srcUrl = who.url || `telegram:${who.key}`;
  const old = await run(sb.from('listing_sources').select('listing_id').eq('listing_id', l.id).maybeSingle());
  if (old) await run(sb.from('listing_sources').update({ url: srcUrl, owner_note }).eq('listing_id', l.id));
  else await run(sb.from('listing_sources').insert({ listing_id: l.id, url: srcUrl, owner_note }));
  // Same car already imported or listed?
  const dup = who.url ? await run(sb.from('listing_sources').select('listing_id').eq('url', who.url).neq('listing_id', l.id).limit(1)) : [];
  await C.tg('sendMessage', {
    chat_id: me.id, parse_mode: 'HTML', reply_to_message_id: m.message_id, allow_sending_without_reply: true,
    text: preview(C, { ...row, price: clean.price }, { owner_note }, who, ai, photos.length) + (fields._bank ? `\n\n🏦 The post mentions a bank loan of ${Number(fields._bank).toLocaleString('en-US')} birr to take over (included in the price).` : '') + (dup.length ? `\n\n⚠️ This post was imported before (listing #${dup[0].listing_id}).` : ''),
    reply_markup: { inline_keyboard: [[{ text: '✅ Publish', callback_data: `fi:pub:${l.id}` }, { text: '✏️ Edit in app', url: C.deepLink(`L${l.id}`) }], [{ text: '🗑 Discard', callback_data: `fi:del:${l.id}` }]] },
  });
}
async function forwardCallback(C, q) {
  const { sb, run } = C;
  const me = await C.upsertUser(q.from);
  const answer = (text, alert = false) => C.tg('answerCallbackQuery', { callback_query_id: q.id, text, show_alert: alert });
  if (!can(me, 'moderate')) return answer('Admins only', true).then(() => true);
  const [, act, id] = q.data.split(':');
  const l = await run(sb.from('listings').select('*').eq('id', +id).maybeSingle());
  const done = (text) => C.tg('editMessageReplyMarkup', { chat_id: q.message.chat.id, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {}).then(() => C.tg('sendMessage', { chat_id: q.message.chat.id, text, parse_mode: 'HTML', reply_to_message_id: q.message.message_id, allow_sending_without_reply: true }));
  if (!l || !String(l.channel_src || '').startsWith('fw:')) { await answer('This import is gone.', true); return true; }
  if (act === 'del') {
    if (l.status !== 'draft') { await answer('Already published. Remove it in the app.', true); return true; }
    await run(sb.from('forward_photos').delete().eq('src', l.channel_src));
    await run(sb.from('listing_sources').delete().eq('listing_id', l.id));
    await run(sb.from('listings').delete().eq('id', l.id));
    await answer('Discarded');
    await done('🗑 Discarded.');
    return true;
  }
  if (act === 'pub') {
    if (l.status !== 'draft') { await answer('Already published.'); return true; }
    const s = await C.settings();
    const photos = await syncPhotos(C, l, s);
    if (!photos.length) { await answer('No photos yet. Forward the post with its photos.', true); return true; }
    let v;
    try { v = C.validate({ ...l, photos, kind: 'sale' }, { ...s, min_photos: 1 }, l.seller_id, false, {}, { lenient: true }); }
    catch (e) {
      const k = String(e.message || e.code || '').replace(/^missing_/, '').replace(/_/g, ' ');
      await answer(`Missing or unclear: ${k}. Tap “Edit in app” to fix it.`, true);
      return true;
    }
    const [row] = await run(sb.from('listings').update({ ...v, status: 'pending', updated_at: C.now() }).eq('id', l.id).select());
    await afterSave(C, row, s);
    await C.approve(row, me, s);
    await answer('Published');
    await done(`✅ Published: <a href="${C.deepLink(`L${l.id}`)}">${C.esc(row.title)}</a>`);
    return true;
  }
  return true;
}
