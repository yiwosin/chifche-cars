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

export const DEFAULT_MAKES = ['Toyota', 'Suzuki', 'Hyundai', 'Nissan', 'Mitsubishi', 'Isuzu', 'Volkswagen', 'Kia', 'Honda', 'Mazda', 'Mercedes-Benz', 'BMW', 'Ford', 'Land Rover', 'Peugeot', 'Lifan', 'Geely', 'BYD', 'Chery', 'Dongfeng', 'Bajaj', 'TVS', 'Yamaha'];

// Ethiopian plate region codes. Admins can edit this list in Settings.
export const DEFAULT_PLATE_REGIONS = ['AA (Addis Ababa)', 'DR (Dire Dawa)', 'OR (Oromia)', 'AM (Amhara)', 'TG (Tigray)', 'SM (Somali)', 'AF (Afar)', 'SD (Sidama)', 'HR (Harari)', 'BG (Benishangul-Gumuz)', 'GM (Gambela)', 'SW (South West)', 'CE (Central Ethiopia)', 'SE (South Ethiopia)', 'ET (Federal)'];
