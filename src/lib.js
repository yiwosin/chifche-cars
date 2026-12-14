// Inside Telegram the Mini App object carries signed initData. On the website and the installed app it
// doesn't, so tg is null there and every Telegram-only feature falls back to the browser.
const TWA = window.Telegram?.WebApp;
export const tg = TWA?.initData ? TWA : null;
export const isWeb = !tg;

// ---------- website / installed-app session ----------
const SESSION_KEY = 'mekina360_session';
export const getSession = () => { try { return localStorage.getItem(SESSION_KEY) || ''; } catch { return ''; } };
export const setSession = (v) => { try { if (v) localStorage.setItem(SESSION_KEY, v); else localStorage.removeItem(SESSION_KEY); } catch { /* private mode */ } };
export const askLogin = (why = '') => window.dispatchEvent(new CustomEvent('mekina360:login', { detail: { why } }));
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

export * from '../lib/cars.js';

const MESSAGES = {
  feature_off: 'This feature is switched off.',
  receipt_required: 'Add a screenshot of your payment first.',
  already_admin: 'This person is already a full admin.',
  no_permissions: 'Tick at least one permission.',
  banned: 'This account is blocked.',
  too_many_pending: 'You already have payments waiting for confirmation. We’ll check them soon.',
  already_paid: 'This is already paid.',
  pay_unavailable: 'Online payment isn’t available right now. Pay by transfer and upload the screenshot instead.',
  price_not_set: 'The price for this isn’t set yet. Contact support.',
  missing_chassis: 'Add the chassis number from the libre.',
  invalid_chassis: 'Check the chassis number.',
  missing_proof: 'Take the live photo with your code and the plate.',
  reserved: 'This car is already reserved.',
  trip_range: 'That trip is out of range on one charge. Choose a closer place.',
  invalid_trip: 'Choose where you’re going.',
  own_listing_only: 'Only the seller can book this.',
  invalid_garage: 'Choose a partner garage.',
  verified_broker_only: 'Only verified brokers can do that.',
  invalid_split: 'The split must be between 10% and 90%.',
  invalid_cars: 'Choose between 2 and 30 cars.',
  garage_only: 'Only partner garages can rate parts.',
  channel: 'Connect your channel first: add the bot as an admin.',
  channel_post_failed: 'Couldn’t post. Check the bot is still an admin of the channel.',
  price_not_set: 'The price isn’t set yet. Contact support.',
  not_live: 'This listing isn’t live.',
  state: 'This can’t be done right now. Refresh and try again.',
  auth: 'Please log in again.',
  auth_expired: 'Your session expired. Please log in again.',
  login_required: 'Log in with Telegram to do that.',
  login_expired: 'That login link expired. Try again.',
  banned: 'This account has been blocked.',
  phone: 'Share your phone number with the bot before posting.',
  contact: 'You have no Telegram username, so turn on “Show my phone number” so buyers can reach you.',
  photos: 'Add more photos.',
  daily_limit: 'You reached today’s listing limit. Try again tomorrow.',
  invalid_title: 'Add a title of at least 3 characters.',
  invalid_price: 'Enter a valid price.',
  invalid_amount: 'Enter a valid amount.',
  fixed_price: 'This seller set a fixed price, so you can only request it at the asking price.',
  invalid_video: 'The video link must start with https://',
  invalid_category: 'Choose a category.',
  invalid_range: 'Enter a make and a low and high price.',
  invalid_year: 'Check the year.',
  invalid_mileage: 'Check the mileage.',
  invalid_owners: 'Check the number of owners.',
  invalid_transmission: 'Choose the gearbox.',
  invalid_fuel: 'Choose the fuel.',
  invalid_drive: 'Choose 2WD or 4WD.',
  invalid_duty: 'Choose the duty status.',
  invalid_libre: 'Choose the libre status.',
  invalid_accident: 'Choose the accident history.',
  invalid_service_history: 'Choose the service history.',
  invalid_body_type: 'Choose a body type.',
  invalid_makes: 'Add at least one make.',
  invalid_plate_regions: 'Add at least one plate region.',
  missing_make: 'Add the make.',
  rent_listing: 'This car is for rent: book dates instead.',
  not_rent: 'This car isn’t for rent.',
  invalid_dates: 'Check the dates.',
  past_dates: 'Pick dates from today onwards.',
  min_days: 'This car has a minimum rental period. Pick more days.',
  dates_taken: 'Those dates are already booked. Try other dates.',
  invalid_min_days: 'Minimum days must be between 1 and 90.',
  invalid_battery_health: 'Battery health must be between 1 and 100%.',
  invalid_range_km: 'Check the range.',
  invalid_charging: 'Choose the charging type.',
  invalid_rent_mode: 'Choose self-drive, with driver or both.',
  invalid_down: 'The down payment is too low or higher than the price.',
  invalid_months: 'Choose a loan length.',
  invalid_loan: 'Loan settings: minimum down payment up to 90%, longest loan 6 to 120 months.',
  missing_car: 'Add the make, model and year.',
  invalid_name: 'Add a name.',
  invalid_link: 'Links must start with https://',
  index_too_small: 'Not enough listings yet: the index needs at least 3 models with 3 or more cars listed in the last 30 days.',
  channel: 'Couldn’t post to the channel. Check that the bot is an admin there.',
  invalid_rent_categories: 'Add at least one rental category.',
  missing_model: 'Add the model.',
  missing_year: 'Add the year.',
  missing_mileage: 'Add the mileage.',
  missing_fuel: 'Choose the fuel.',
  missing_transmission: 'Choose the gearbox.',
  invalid_date: 'Choose a date and time.',
  invalid_photo_limits: 'Photo limits must be between 1 and 20, with the maximum at least the minimum.',
  invalid_categories: 'Add at least one category.',
  invalid_watermark_position: 'Choose a watermark position.',
  invalid_watermark_size: 'Watermark size must be between 10% and 60%.',
  invalid_channel_link: 'Choose where channel buttons open.',
  invalid_join_url: 'The join link must start with https://t.me/',
  empty: 'Write a message or add an image.',
  caption_too_long: 'With an image, Telegram allows up to 1,024 characters of text.',
  text_too_long: 'Messages can be up to 3,500 characters.',
  button_label: 'Every button needs a label.',
  button_url: 'Button links must start with https://',
  button_listing: 'Enter the listing number for that button.',
  button_action: 'Choose what each button opens.',
  app_url_missing: 'Set APP_URL in Vercel to use app buttons.',
  bad_html: 'Telegram couldn’t read the formatting. Check that every <b> and <i> tag is closed.',
  test_failed: 'The test didn’t send. Make sure you have started the bot.',
  no_channel: 'Set CHANNEL_ID in Vercel to post to the channel.',
  send_failed: 'Telegram didn’t accept it. Make sure the bot is an admin of the channel, or that you have started the bot.',
  phone_required: 'Share your phone number to register.',
  not_own_number: 'Please share your own Telegram phone number.',
  export_failed: 'Telegram didn’t accept the file. Make sure you have started the bot, then try again.',
  invalid_bot_mode: 'Choose how the bot behaves.',
  invalid_post_style: 'Choose a post style.',
  join_channel: 'Join the channel to keep using the app.',
  not_live: 'This listing is not live.',
  comments_off: 'Comments are turned off right now.',
  invalid_body: 'Write a little more.',
  invalid_post_title: 'Give your post a title of at least 5 characters.',
  invalid_topic: 'Choose a topic.',
  locked: 'This post is locked, so no new replies.',
  slow_down: 'You’re posting a lot. Take a short break and try again.',
  own_content: 'You can’t report your own post.',
  forbidden: 'You can’t do that.',
  own_listing: 'You can’t make an offer on your own listing.',
  too_large: 'That photo is too large.',
  image: 'That file is not a supported image.',
  not_found: 'Not found. It may have been removed.',
  locked: 'Sold or removed listings can’t be edited.',
  self: 'You can’t do that to your own account.',
  forbidden: 'You can’t do that.',
  server_error: 'Something went wrong on the server. Try again.',
};
export const errText = (e) => MESSAGES[e?.code] || (e?.code?.startsWith('missing_') ? 'Fill in all required fields.' : e?.message || 'Something went wrong.');

export async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(`/api/${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(tg ? { 'x-init-data': tg.initData } : getSession() ? { authorization: `Bearer ${getSession()}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let j = {};
  try { j = await r.json(); } catch { /* empty */ }
  if (!r.ok) {
    const err = Object.assign(new Error(j.error || 'error'), { code: j.error || 'error', status: r.status, data: j });
    if (err.code === 'join_channel') window.dispatchEvent(new CustomEvent('mekina360:join', { detail: j }));
    if (err.code === 'login_required') askLogin();
    if (!tg && (err.code === 'auth' || err.code === 'auth_expired') && getSession()) { setSession(''); window.dispatchEvent(new CustomEvent('mekina360:logout')); }
    if (err.code === 'phone_required') window.dispatchEvent(new CustomEvent('mekina360:phone', { detail: j }));
    throw err;
  }
  return j;
}

export const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined && v !== null && v !== false)).toString();
export const birr = (n) => (n || n === 0 ? `${Number(n).toLocaleString('en-US')} birr` : '');
// Compact birr for ranges: 1,850,000 → 1.85M, 950,000 → 950K.
export const shortBirr = (n) => {
  const v = Number(n || 0);
  if (v >= 1e6) return `${(v / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (v >= 1e4) return `${Math.round(v / 1e3)}K`;
  return v.toLocaleString('en-US');
};
export const birrRange = (lo, hi) => `${shortBirr(lo)} – ${shortBirr(hi)} birr`;
export const num = (n) => Number(n || 0).toLocaleString('en-US');

export function ago(d) {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
export const dateTime = (d) => new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export const toast = (msg) => { try { tg?.showAlert ? tg.showAlert(msg) : window.alert(msg); } catch { window.alert(msg); } };
export const confirmBox = (msg) => new Promise((res) => { try { tg?.showConfirm ? tg.showConfirm(msg, res) : res(window.confirm(msg)); } catch { res(window.confirm(msg)); } });
export const haptic = (type = 'success') => { try { tg?.HapticFeedback?.notificationOccurred(type); } catch { /* not supported */ } };
export const openTg = (url) => (tg?.openTelegramLink ? tg.openTelegramLink(url) : window.open(url, '_blank'));
export const openLink = (url) => (tg?.openLink ? tg.openLink(url) : window.open(url, '_blank'));

export function shrink(file, max = 1280) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      res(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = rej;
    img.src = URL.createObjectURL(file);
  });
}

// Staff permissions (lib/staff.js): admins can do everything, staff only what they were given.
export const userCan = (u, perm) => !!u && (u.is_admin || (perm === 'any' ? (u.perms || []).length > 0 : !!perm && (u.perms || []).includes(perm)));
