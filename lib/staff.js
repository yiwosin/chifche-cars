// Staff: people the admin lets into parts of the dashboard. Shared by the API, the bot and the app.
// A role is just a starting set of permissions; the admin can tick or untick any of them per person.
// Things that stay with full admins only: Settings, Features switches, staff, API keys, the activity log,
// exporting users, making admins, and re-linking the channel.

export const PERMS = [
  ['moderate', 'Review listings', 'Approve or reject new listings, handle reports and hide comments'],
  ['support', 'Help users', 'See users, verify or block them, handle requests and bookings, verify brokers'],
  ['payments', 'Check payments', 'Confirm or reject payment screenshots, edit your payment accounts'],
  ['marketing', 'Marketing', 'Broadcasts, the post maker, price cards and partner channels'],
  ['prices', 'Prices', 'Price guide, weekly price index and market prices from the web'],
  ['partners', 'Partners', 'Garages, EV chargers and car-loan leads'],
  ['stats', 'See numbers', 'The overview page: listings, users, views and sales'],
];
export const PERM_KEYS = PERMS.map((p) => p[0]);

export const ROLES = [
  ['support', 'Support', 'Answers people, sorts out requests and bookings, keeps listings clean', ['support', 'moderate']],
  ['moderator', 'Moderator', 'Reviews new listings, reports and comments', ['moderate']],
  ['marketing', 'Marketing', 'Posts to the channel, sends broadcasts, makes price cards', ['marketing', 'stats']],
  ['finance', 'Finance', 'Checks payment screenshots and confirms them', ['payments', 'stats']],
  ['pricing', 'Price analyst', 'Keeps the price guide and market prices right', ['prices']],
  ['partnerships', 'Partnerships', 'Looks after garages, chargers and loan leads', ['partners']],
  ['manager', 'Manager', 'Everything except settings, features and staff', PERM_KEYS],
];
export const roleLabel = (r) => (ROLES.find((x) => x[0] === r) || [r, r || 'Staff'])[1];
export const rolePerms = (r) => (ROLES.find((x) => x[0] === r) || [, , , []])[3];
export const cleanPerms = (list) => [...new Set((Array.isArray(list) ? list : []).filter((p) => PERM_KEYS.includes(p)))];

// Admins can do everything; staff only what they were given; everyone else nothing.
export function can(user, perm) {
  if (!user || user.banned) return false;
  if (user.is_admin) return true;
  if (!user.staff_role) return false;
  const perms = Array.isArray(user.staff_perms) ? user.staff_perms : [];
  return perm ? perms.includes(perm) : perms.length > 0;
}
export const isStaff = (user) => can(user, null);

// Which permission an admin API route needs. null = full admins only. 'any' = any staff member.
export function routePerm(seg, method) {
  const area = seg[1];
  if (area === 'stats') return 'any'; // the badge counts on the tabs
  if (area === 'settings') return method === 'GET' ? 'any' : 'settings'; // saving is checked key by key
  if (area === 'users') return seg[2] === 'export' ? null : 'support';
  const map = {
    listings: 'moderate', reports: 'moderate', flags: 'moderate', community: 'moderate',
    requests: 'support', bookings: 'support', people: 'support',
    payments: 'payments',
    broadcast: 'marketing', 'post-image': 'marketing', 'post-send': 'marketing', 'price-card': 'marketing', channels: 'marketing',
    market: 'prices', 'price-guide': 'prices', 'price-index': 'prices',
    garages: 'partners', 'partner-garages': 'partners', chargers: 'partners', finance: 'partners', 'finance-leads': 'partners',
  };
  return map[area] || null;
}
// Settings a staff member may change, by permission.
export const STAFF_SETTINGS = { pay_accounts: 'payments', post_templates: 'marketing' };

// Dashboard tabs each permission opens.
export const TAB_PERMS = {
  overview: 'stats', listings: 'moderate', reports: 'moderate', community: 'moderate', rentals: 'support', users: 'support',
  finance: 'partners', garages: 'partners', guide: 'prices', broadcast: 'marketing', posts: 'marketing',
  features: 'any', settings: null, log: null, staff: null,
};
export const FEATURE_TAB_PERMS = {
  switches: null, requests: 'support', chargers: 'partners', garages: 'partners', people: 'support', payments: 'payments',
  channels: 'marketing', market: 'prices', cards: 'marketing', api: null,
};
export function canTab(user, need) {
  if (user?.is_admin) return true;
  if (need === null || need === undefined) return false;
  return need === 'any' ? isStaff(user) : can(user, need);
}
