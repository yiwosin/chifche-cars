// The growth and trust features from the Mekina360 strategy. Each one can be switched on or off
// in Admin → Features. Shared by the API (lib/features.js) and the app (src/).

export const FEATURE_GROUPS = [
  ['trust', 'Trust'],
  ['rent', 'Rentals'],
  ['growth', 'Growth'],
  ['money', 'Revenue'],
];

// [key, group, title, what it does]
export const FEATURES = [
  ['battery_passport', 'trust', 'EV Battery Passport', 'Sellers book a battery test at a partner EV garage. The garage records battery health, cell balance and fast-charge count; the listing shows a badge that expires after a set number of days.'],
  ['charging_fit', 'trust', 'Home charging check', 'Electric car pages show how long a full charge takes on a normal Addis socket and on a three-phase wall charger, with a checklist for the buyer’s meter and parking.'],
  ['parts_score', 'trust', 'Parts score', 'Partner garages rate how easy parts are to get for each make and model (1–5). Car pages show the average.'],
  ['mileage_memory', 'trust', 'Mileage Memory', 'Sellers add the chassis number. Every listing of that car is recorded, and a car that comes back with lower mileage is flagged to buyers.'],
  ['one_listing', 'trust', 'One car, one listing', 'Copies of the same car (same chassis number or same photos) are grouped. Buyers see one card with the lowest price and “N sellers are selling this car”; the owner’s own listing ranks first.'],
  ['live_proof', 'trust', 'Live-proof photo', 'To post, sellers take a photo in the app showing the plate and a 4-digit code from the bot. Admins check it when approving.'],
  ['safe_handover', 'trust', 'Safe handover', 'Buyers reserve a car with a small deposit paid straight to the seller (Mekina360 never holds money). The seller confirms, the car is reserved, and both get a handover checklist and a printable sale agreement.'],
  ['garage_check', 'trust', 'Pre-purchase garage check', 'A buyer books a partner garage to check a car. The report goes to the buyer, and to the seller only if the buyer shares it.'],

  ['ev_trip_check', 'rent', 'EV trip check', 'Electric rentals show which trips from Addis the car can do on one charge and where to charge. Bookings to places out of range are blocked.'],
  ['charger_status', 'rent', 'Charger status', 'A list of public chargers. Drivers report Working / Queue / No power in the app or the bot (/chargers).'],
  ['diaspora', 'rent', 'Diaspora packages', 'All-inclusive packages for people visiting home: airport pickup, car with driver, regional trips. Requests go to the admin team.'],
  ['wedding_convoy', 'rent', 'Wedding convoy', 'Couples ask for matched cars for a wedding. The team assigns cars from several owners; each owner accepts in the bot.'],
  ['ngo_leasing', 'rent', 'NGO & embassy leasing', 'Monthly leasing requests from organisations. Owners verified as businesses get a “Procurement-ready” badge; the team sends a printable proposal.'],
  ['driver_weekly', 'rent', 'Ride-hailing driver rentals', 'Owners can offer weekly rentals for Ride, Feres and Yango drivers, with an optional rent-to-own plan. Shows the weekly fuel-vs-electric saving.'],

  ['channel_bot', 'growth', 'Channel Bot for brokers', 'A broker adds the bot as an admin of their Telegram channel. Cars they post there become draft listings; they can post any of their listings back to their channel.'],
  ['delala_program', 'growth', 'Verified broker programme', 'Verified broker badge, broker profiles with deals and response rate, and co-broker deals with a commission split agreed up front.'],
  ['buyer_requests', 'growth', 'Private buyer requests', 'A buyer describes the car they want. It goes privately to verified brokers, who propose cars; the buyer picks one.'],
  ['price_cards', 'growth', 'Price index cards', 'Admins make shareable weekly price cards from the price index and post them to the channel.'],
  ['forward_import', 'growth', 'Forward to import (admins)', 'An admin forwards a car post from any Telegram channel or group to the bot. The bot reads the details (English and Amharic), saves the photos and shows a preview to publish as a broker listing. The original contact and link stay private to admins.'],
  ['market_prices', 'growth', 'Market prices from the web', 'Every week the server reads car prices from public Telegram car channels and the websites you list (checking each site’s robots.txt first), plus dealer prices you type in. The numbers feed the price guide, the valuation and the weekly price index. Only make, model, year, price and mileage are kept.'],
  ['share_boost', 'growth', 'Share to sell faster', 'Sellers get a personal share link. When enough people open it, the listing is featured free for 24 hours.'],

  ['delala_pro', 'money', 'Broker Pro subscription', 'Monthly plan: no daily listing limit and a Pro badge. Paid with Chapa (if set up) or confirmed by an admin.'],
  ['paid_boost', 'money', 'Paid boost', 'Sellers pay to feature a listing for a set number of days.'],
  ['paperwork_runner', 'money', 'Paperwork runner', 'A fixed-fee service that handles the ownership transfer with the buyer and seller. Requests go to the admin team.'],
  ['finance_leads', 'money', 'Finance leads', 'The loan calculator’s “ask a bank” request. Admins can export the leads for partner banks.'],
  ['insurance_referral', 'money', 'Insurance referral', 'Buyers can ask for an insurance quote at handover. Requests go to the admin team.'],
  ['charger_install', 'money', 'Home charger install', 'EV buyers can ask for a wall charger or a three-phase meter upgrade. Requests go to the admin team.'],
  ['valuation_api', 'money', 'Valuation API for banks', 'Partners call /api/v1/valuation with a key to value cars used as loan collateral. Admins create and revoke keys.'],
];
export const FEATURE_KEYS = FEATURES.map((f) => f[0]);
export const featureName = (k) => FEATURES.find((f) => f[0] === k)?.[2] || k;
export const featureOn = (settings, k) => settings?.features?.[k] !== false;

// Request types handled by the team or partners: [type, label, feature that enables it]
export const REQUEST_TYPES = [
  ['battery_check', 'Battery check', 'battery_passport'],
  ['garage_check', 'Garage check', 'garage_check'],
  ['reservation', 'Reservation', 'safe_handover'],
  ['paperwork', 'Paperwork runner', 'paperwork_runner'],
  ['insurance', 'Insurance quote', 'insurance_referral'],
  ['charger_install', 'Home charger install', 'charger_install'],
  ['diaspora', 'Diaspora package', 'diaspora'],
  ['convoy', 'Wedding convoy', 'wedding_convoy'],
  ['lease', 'Monthly leasing', 'ngo_leasing'],
  ['want', 'Buyer request', 'buyer_requests'],
  ['cobroker', 'Co-broker deal', 'delala_program'],
];
export const requestLabel = (t) => REQUEST_TYPES.find((x) => x[0] === t)?.[1] || t;
export const REQUEST_STATUS = [['new', 'New'], ['accepted', 'Accepted'], ['in_progress', 'In progress'], ['done', 'Done'], ['declined', 'Declined'], ['cancelled', 'Cancelled']];

// Approximate road distances from Addis Ababa (km). Used for the EV trip check.
export const DESTINATIONS = [
  ['Burayu', 15], ['Sululta', 25], ['Sebeta', 25], ['Bishoftu', 47], ['Mojo', 75], ['Adama', 99], ['Ambo', 115], ['Debre Birhan', 130],
  ['Butajira', 130], ['Wolkite', 155], ['Batu (Ziway)', 160], ['Hawassa', 275], ['Jimma', 350], ['Dessie', 400], ['Arba Minch', 505],
  ['Dire Dawa', 515], ['Harar', 525], ['Bahir Dar', 565], ['Gondar', 727], ['Mekelle', 780],
];
export const CHARGER_STATUS = [['working', 'Working', 'ok'], ['queue', 'Queue 30 min+', 'warn'], ['down', 'No power', 'bad']];

// Usable range: a safety margin for AC, hills and an older battery.
export const usableRange = (rangeKm) => Math.round((Number(rangeKm) || 0) * 0.8);
// One-charge trip check from Addis. chargerCities: lower-case city names with a working public charger.
export function tripCheck(rangeKm, km, place, chargerCities = []) {
  const usable = usableRange(rangeKm);
  if (!usable) return { ok: null, usable };
  const charge = chargerCities.includes(String(place || '').toLowerCase());
  if (km * 2 <= usable) return { ok: true, usable, round: true };
  if (km <= usable && charge) return { ok: true, usable, round: false, charge: true };
  return { ok: false, usable, charge };
}
// Charging time in hours from about 10% to 100%.
export function chargeHours(kwh, kw) { return kwh && kw ? Math.round(((kwh * 0.9) / (kw * 0.9)) * 10) / 10 : null; }
// When the battery size is unknown, estimate it from the range (about 6.5 km per kWh).
export const estimateKwh = (l) => Number(l.battery_kwh) || (l.range_km ? Math.round(l.range_km / 6.5) : null);

// Weekly energy cost for a driver: km a day x 6 days. Petrol car ~7 L/100 km, EV ~15 kWh/100 km.
export function weeklyEnergy(kmPerDay, s) {
  const km = (Number(kmPerDay) || 0) * 6;
  const petrol = Math.round((km / 100) * 7 * (s.fuel_petrol || 0));
  const ev = Math.round((km / 100) * 15 * (s.power_home || 0));
  return { km, petrol, ev, saving: petrol - ev };
}

// Chassis / VIN numbers: letters and digits only, upper case.
export const normChassis = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
