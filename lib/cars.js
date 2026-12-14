// Car vocabulary shared by the server (api/index.js), the bot (lib/bot.js) and the Mini App (src/).
// Keep this file free of Node-only imports: Vite bundles it into the app too.

export const TRANSMISSIONS = [['automatic', 'Automatic'], ['manual', 'Manual']];
export const FUELS = [['petrol', 'Petrol'], ['diesel', 'Diesel'], ['hybrid', 'Hybrid'], ['electric', 'Electric']];
export const DRIVES = [['2wd', '2WD'], ['4wd', '4WD']];
export const DUTY = [['paid', 'Duty paid'], ['free', 'Duty free']];
export const LIBRE = [['yes', 'Yes, in the seller’s name'], ['not_in_name', 'Available, not in the seller’s name'], ['no', 'Not available']];
export const ACCIDENTS = [['none', 'No accidents'], ['minor', 'Minor, repaired'], ['major', 'Major accident']];
export const SERVICE = [['full', 'Full service history'], ['partial', 'Partial'], ['none', 'No records']];
export const BODY_TYPES = ['Sedan', 'SUV', 'Pickup', 'Hatchback', 'Minibus', 'Van', 'Truck', 'Coupe', 'Wagon', 'Motorcycle', 'Three-wheeler', 'Other'];

// Shots we ask sellers for, in this order (the first is the cover).
export const PHOTO_SHOTS = ['Front', 'Back', 'Left side', 'Right side', 'Interior', 'Dashboard with mileage', 'Engine'];

// Categories that are not a vehicle: car fields are optional there.
export const isPartsCategory = (c) => /part|accessor/i.test(c || '');
// Categories where gearbox and 4WD don't really apply.
export const isTwoOrThreeWheeler = (c) => /motorcycle|bajaj|three.?wheel|tuk/i.test(c || '');

// Default body type for each category, so sellers rarely need to change it.
export function bodyForCategory(c) {
  const t = String(c || '').toLowerCase();
  if (/sedan/.test(t)) return 'Sedan';
  if (/suv/.test(t)) return 'SUV';
  if (/pickup/.test(t)) return 'Pickup';
  if (/hatch/.test(t)) return 'Hatchback';
  if (/minibus|van/.test(t)) return 'Minibus';
  if (/truck/.test(t)) return 'Truck';
  if (/motorcycle/.test(t)) return 'Motorcycle';
  if (/bajaj|three/.test(t)) return 'Three-wheeler';
  return '';
}

const label = (list) => (v) => (list.find((x) => x[0] === v) || [v, v || ''])[1];
export const transLabel = label(TRANSMISSIONS);
export const fuelLabel = label(FUELS);
export const driveLabel = label(DRIVES);
export const dutyLabel = label(DUTY);
export const libreLabel = label(LIBRE);
export const accidentLabel = label(ACCIDENTS);
export const serviceLabel = label(SERVICE);

export const km = (n) => (n || n === 0 ? `${Number(n).toLocaleString('en-US')} km` : '');

// "2015 Toyota Vitz"
export const carName = (l) => [l.year, l.brand, l.model].filter(Boolean).join(' ');

// Key specs line: "2015 · 85,000 km · Automatic · Petrol"
export const specLine = (l) => [l.year, km(l.mileage), l.transmission && transLabel(l.transmission), l.fuel && fuelLabel(l.fuel)].filter(Boolean).join(' · ');

export const place = (l) => [l.area, l.city].filter(Boolean).join(', ');

// Mileage bands used by the price guide.
export const MILEAGE_BANDS = [
  [0, 50000, 'Under 50,000 km'],
  [50000, 100000, '50,000–100,000 km'],
  [100000, 150000, '100,000–150,000 km'],
  [150000, 200000, '150,000–200,000 km'],
  [200000, Infinity, 'Over 200,000 km'],
];
export const mileageBand = (m) => (m || m === 0 ? MILEAGE_BANDS.findIndex(([a, b]) => m >= a && m < b) : -1);

// Year bands used to group real sales in the price guide (e.g. 2010–2014).
export const yearBand = (y) => (y ? Math.floor(y / 5) * 5 : null);
export const yearBandLabel = (b) => (b ? `${b}–${b + 4}` : 'Any year');

export const DEFAULT_MAKES = ['Toyota', 'Suzuki', 'Hyundai', 'Nissan', 'Mitsubishi', 'Isuzu', 'Volkswagen', 'Kia', 'Honda', 'Mazda', 'Mercedes-Benz', 'BMW', 'Ford', 'Land Rover', 'Peugeot', 'Lifan', 'Geely', 'BYD', 'Chery', 'Dongfeng', 'Bajaj', 'TVS', 'Yamaha', 'Changan', 'GAC', 'Wuling', 'Jetour', 'Leapmotor', 'Xpeng', 'NIO', 'Zeekr', 'Xiaomi', 'Tesla', 'GWM', 'MG', 'JAC', 'Hongqi', 'Neta', 'Seres', 'Exeed', 'Baojun', 'Li Auto', 'Lynk & Co', 'Skyworth', 'Kaiyi', 'Smart'];

// Ethiopian plate region codes. Admins can edit this list in Settings.
export const DEFAULT_PLATE_REGIONS = ['AA (Addis Ababa)', 'DR (Dire Dawa)', 'OR (Oromia)', 'AM (Amhara)', 'TG (Tigray)', 'SM (Somali)', 'AF (Afar)', 'SD (Sidama)', 'HR (Harari)', 'BG (Benishangul-Gumuz)', 'GM (Gambela)', 'SW (South West)', 'CE (Central Ethiopia)', 'SE (South Ethiopia)', 'ET (Federal)'];

// ---------- rentals ----------
export const KINDS = [['sale', 'For sale'], ['rent', 'For rent']];
export const RENT_MODES = [['self', 'Self-drive'], ['driver', 'With driver'], ['both', 'Self-drive or with driver']];
export const rentModeLabel = label(RENT_MODES);
export const DEFAULT_RENT_CATEGORIES = ['Economy cars', 'Sedans', 'SUVs & 4x4', 'Minibuses & vans', 'Pickups & trucks', 'Luxury cars', 'Wedding & event cars', 'Electric'];
export const isRent = (l) => l?.kind === 'rent';
export const isEventCategory = (c) => /wedding|event/i.test(c || '');

// Days between two YYYY-MM-DD dates, counting both ends (a one-day rental starts and ends the same day).
export function rentalDays(start, end) {
  const a = Date.parse(`${start}T00:00:00Z`), b = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0;
  return Math.round((b - a) / 864e5) + 1;
}

// Rental total: the cheapest mix of months, weeks and days, plus the driver and delivery when chosen.
export function rentalQuote(l, { days, driver = false, delivery = false }) {
  if (!days || !l?.price) return null;
  const daily = Number(l.price), weekly = Number(l.rent_weekly) || daily * 7, monthly = Number(l.rent_monthly) || weekly * 30 / 7;
  const m = Math.floor(days / 30), rest = days - m * 30, w = Math.floor(rest / 7), d = rest - w * 7;
  const base = Math.round(Math.min(
    m * monthly + w * weekly + d * daily,
    m * monthly + (w + (d ? 1 : 0)) * weekly,
    (m + (rest ? 1 : 0)) * monthly,
    days * daily,
  ));
  const driverCost = driver && l.rent_mode === 'both' ? (Number(l.driver_fee) || 0) * days : 0;
  const deliveryCost = delivery && l.delivery ? Number(l.delivery_fee) || 0 : 0;
  return { days, base, driver: driverCost, delivery: deliveryCost, total: base + driverCost + deliveryCost };
}

// ---------- electric cars ----------
export const CHARGING = [['gbt', 'GB/T (Chinese standard)'], ['ccs2', 'CCS2'], ['chademo', 'CHAdeMO'], ['ac', 'AC only (Type 2)']];
export const chargingLabel = label(CHARGING);
export const isEV = (l) => l?.fuel === 'electric';

// ---------- mileage check ----------
// Flags a car whose mileage is very low for its age, which can mean the odometer was turned back.
// Only cars 3 or more years old, and only when it averages under `perYear` km a year (admins can change it).
export function mileageCheck(l, perYear = 8000, nowYear = new Date().getFullYear()) {
  if (!l?.year || l.mileage === null || l.mileage === undefined || l.mileage === '') return null;
  const age = nowYear - Number(l.year);
  if (age < 3) return null;
  const avg = Math.round(Number(l.mileage) / age);
  return avg < perYear ? { age, avg, expected: age * perYear } : null;
}

// ---------- running costs ----------
// Typical use: litres (or kWh) per 100 km, worked out from the fuel, engine size and body type when the
// seller doesn't say. Buyers can change every number in the calculator.
export function typicalConsumption(l) {
  const body = `${l?.body_type || ''} ${l?.category || ''}`.toLowerCase();
  const heavy = /pickup|truck|minibus|van|suv|4x4/.test(body);
  if (/motorcycle/.test(body)) return { unit: 'L', per100: 3 };
  if (/three|bajaj/.test(body)) return { unit: 'L', per100: 3.5 };
  if (isEV(l)) return { unit: 'kWh', per100: /minibus|van|truck/.test(body) ? 26 : heavy ? 20 : 15 };
  const m = /(\d+(?:\.\d+)?)\s*l/i.exec(l?.engine_size || '') || /(\d{3,4})\s*cc/i.exec(l?.engine_size || '');
  let litres = m ? (m[0].toLowerCase().includes('cc') ? Number(m[1]) / 1000 : Number(m[1])) : heavy ? 2.5 : 1.5;
  litres = Math.min(Math.max(litres, 0.6), 6);
  let per100 = 4 + 2.6 * litres;
  if (l?.fuel === 'diesel') per100 *= 0.85;
  if (l?.fuel === 'hybrid') per100 *= 0.6;
  if (heavy) per100 *= 1.1;
  return { unit: 'L', per100: Math.round(per100 * 10) / 10 };
}
// Monthly energy cost in birr.
export function monthlyRunningCost({ kmPerMonth, per100, pricePerUnit }) {
  return Math.round((Number(kmPerMonth) || 0) / 100 * (Number(per100) || 0) * (Number(pricePerUnit) || 0));
}

// ---------- car loans ----------
// Monthly payment for a loan of `principal` birr at `ratePct` a year over `months` months (fixed rate, monthly payments).
export function loanPayment(principal, ratePct, months) {
  const P = Number(principal) || 0, n = Number(months) || 0, r = (Number(ratePct) || 0) / 1200;
  if (P <= 0 || n <= 0) return 0;
  if (!r) return Math.round(P / n);
  return Math.round((P * r) / (1 - (1 + r) ** -n));
}

// Web addresses for listings, shared by the server pages (lib/seo.js) and the app: /cars/123-2014-toyota-vitz-addis-ababa
export const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
export const listingPath = (l) => `/cars/${l.id}-${slugify([isPartsCategory(l.category) ? l.title : carName(l) || l.title, l.city].filter(Boolean).join(' ')) || 'car'}`;
