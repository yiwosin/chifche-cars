// Personalised ranking for the Market ("For you"), "Similar cars" and "Because you viewed".
//
// How it works, in the same family as feed rankers at TikTok, Facebook or Etsy, sized for a small marketplace:
// 1. Signals. Every view, long look (dwell), save, offer, comment, share, search and category tap is logged
//    with a weight (an offer says far more than a view).
// 2. Interest profile. Signals from the last 90 days are added up per category, make, model, search word,
//    body type, model year and price level, with time decay (half-life 14 days), so recent interests count
//    most and old ones fade.
// 3. Scoring. Each live listing gets: match to the profile + price fit + freshness + popularity + trust
//    (Tested, Verified, Featured) + a small daily "exploration" jitter so the feed changes every day.
//    New users with no history get a fresh-and-popular feed (cold start).
// 4. Re-ranking for variety. The top of the feed avoids long runs of one category or one seller.
// Everything is deterministic for a user on a given day, so paging is stable.

export const WEIGHTS = { view: 1, dwell: 2, long_dwell: 3, share: 3, comment: 4, fav: 5, offer: 8, search: 2, category: 1, unfav: -2 };
const HALF_LIFE_DAYS = 14;
const DAY = 864e5;

const tokenize = (s) => String(s || '').toLowerCase().split(/[^a-z0-9ሀ-፿]+/).filter((w) => w.length >= 2);
const STOP = new Set(['for', 'and', 'the', 'with', 'used', 'new', 'good', 'sale', 'birr', 'in', 'of', 'car', 'cars', 'km']);
const lc = (x) => String(x || '').toLowerCase().trim();

// events: [{ kind, weight, q, created_at, listing_id, listing: { category, brand, model, price, year, body_type } }]
export function buildProfile(events, nowMs = Date.now()) {
  const cat = {}, brand = {}, model = {}, body = {}, words = {};
  const seen = {};
  let priceSum = 0, priceW = 0, priceSq = 0, yearSum = 0, yearW = 0, yearSq = 0, total = 0;
  const add = (map, k, v) => { if (k) map[k] = (map[k] || 0) + v; };
  for (const e of events) {
    const age = Math.max(0, (nowMs - new Date(e.created_at).getTime()) / DAY);
    const w = (e.weight ?? WEIGHTS[e.kind] ?? 1) * 0.5 ** (age / HALF_LIFE_DAYS);
    total += Math.max(0, w);
    if (e.listing_id) {
      const s = (seen[e.listing_id] ||= { views: 0, strong: false, last: 0 });
      if (e.kind === 'view') s.views += 1;
      if (['fav', 'offer', 'comment'].includes(e.kind)) s.strong = true;
      s.last = Math.max(s.last, new Date(e.created_at).getTime());
    }
    const l = e.listing;
    if (l) {
      add(cat, l.category, w);
      add(brand, lc(l.brand), w);
      if (l.brand && l.model) add(model, `${lc(l.brand)}|${lc(l.model)}`, w);
      add(body, l.body_type, w * 0.6);
      for (const t of tokenize(`${l.brand || ''} ${l.model || ''}`)) add(words, t, w * 0.5);
      if (l.price > 0 && w > 0) { const x = Math.log(l.price); priceSum += w * x; priceSq += w * x * x; priceW += w; }
      if (l.year > 0 && w > 0) { yearSum += w * l.year; yearSq += w * l.year * l.year; yearW += w; }
    }
    if (e.kind === 'category') add(cat, e.q, w);
    if (e.kind === 'search') {
      for (const t of tokenize(e.q)) {
        if (/^(19|20)\d\d$/.test(t)) { yearSum += w * Number(t); yearSq += w * Number(t) ** 2; yearW += w; } else if (!STOP.has(t)) add(words, t, w);
      }
    }
  }
  // The spread of prices and years this person looks at: someone browsing 2008–2020 cars from 0.8 to 3 million
  // birr gets a wider "fit" than someone who only looks at 2018 Vitzes.
  const spread = (sum, sq, wt, min, max) => (wt ? Math.min(max, Math.max(min, Math.sqrt(Math.max(0, sq / wt - (sum / wt) ** 2)))) : null);
  const norm = (m) => { const max = Math.max(0, ...Object.values(m)); if (max > 0) for (const k of Object.keys(m)) m[k] = Math.max(0, m[k] / max); return m; };
  return {
    cat: norm(cat), brand: norm(brand), model: norm(model), body: norm(body), words: norm(words), seen,
    logPrice: priceW ? priceSum / priceW : null,
    priceSpread: spread(priceSum, priceSq, priceW, 0.35, 0.9),
    year: yearW ? yearSum / yearW : null,
    yearSpread: spread(yearSum, yearSq, yearW, 2, 6),
    strength: total, // how much we know about this person
  };
}

// Small stable pseudo-random number per (user, day, listing): daily variety without randomness between pages.
export function jitter(userId, listingId, nowMs = Date.now()) {
  const day = Math.floor(nowMs / DAY);
  let h = 2166136261 ^ (userId * 31 + day * 7919 + listingId * 104729);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function textMatch(words, l) {
  const keys = Object.keys(words);
  if (!keys.length) return 0;
  const text = new Set(tokenize(`${l.title} ${l.brand} ${l.model}`));
  let s = 0;
  for (const k of keys) if (text.has(k)) s += words[k];
  return Math.min(1, s);
}

export function scoreListing(l, P, ctx) {
  const ageDays = Math.max(0, (ctx.now - new Date(l.approved_at || l.created_at).getTime()) / DAY);
  const fresh = Math.exp(-ageDays / 10);
  const pop = ctx.maxViews > 0 ? Math.log1p(l.views || 0) / Math.log1p(ctx.maxViews) : 0;
  const trust = (l.tested ? 0.4 : 0) + (l.seller?.verified ? 0.3 : 0) + (l.featured ? 1 : 0) + (l.duty === 'paid' && l.libre === 'yes' ? 0.15 : 0);
  const explore = 0.35 * jitter(ctx.userId, l.id, ctx.now);
  const warm = Math.min(1, P.strength / 6); // blends from cold start to fully personalised
  let personal = 0;
  if (warm > 0) {
    const brandAff = P.brand[lc(l.brand)] || 0;
    const modelAff = (P.model && P.model[`${lc(l.brand)}|${lc(l.model)}`]) || 0;
    const sd = P.priceSpread || 0.7;
    const priceFit = P.logPrice !== null && l.price > 0 ? Math.exp(-((Math.log(l.price) - P.logPrice) ** 2) / (2 * sd ** 2)) : 0;
    const yearFit = P.year && l.year ? Math.exp(-((l.year - P.year) ** 2) / (2 * (P.yearSpread || 3) ** 2)) : 0;
    personal = 2.5 * (P.cat[l.category] || 0) + 2 * brandAff + 2 * modelAff + 0.8 * ((P.body && P.body[l.body_type]) || 0)
      + 1.2 * textMatch(P.words, l) + 1.3 * priceFit + 1 * yearFit;
  }
  let s = warm * personal + (1.2 - 0.3 * warm) * fresh + (0.6 - 0.1 * warm) * pop + trust + explore;
  const seen = P.seen[l.id];
  if (seen) s *= seen.strong ? 0.55 : seen.views >= 3 ? 0.6 : 0.8; // show new things first; seen ones stay reachable
  if (l.seller_id === ctx.userId) s *= 0.2;
  return s;
}

// Greedy re-rank for variety: penalise a candidate that repeats the category or seller of the last few picks.
export function diversify(scored, window = 3) {
  const pool = [...scored].sort((a, b) => b.s - a.s);
  const out = [];
  while (pool.length) {
    let best = 0, bestV = -Infinity;
    const recent = out.slice(-window);
    for (let i = 0; i < Math.min(pool.length, 25); i++) {
      const c = pool[i];
      const sameCat = recent.filter((r) => r.l.category === c.l.category).length;
      const sameSeller = recent.filter((r) => r.l.seller_id === c.l.seller_id).length;
      const v = c.s * (1 - 0.18 * sameCat - 0.3 * sameSeller);
      if (v > bestV) { bestV = v; best = i; }
    }
    out.push(pool.splice(best, 1)[0]);
  }
  return out.map((x) => x.l);
}

export function rankForYou(listings, profile, userId, nowMs = Date.now()) {
  const ctx = { now: nowMs, userId, maxViews: Math.max(0, ...listings.map((l) => l.views || 0)) };
  return diversify(listings.map((l) => ({ l, s: scoreListing(l, profile, ctx) })));
}

// Item-to-item: cars like `anchor` (same make/model first, then category and body type, close in year and price).
export function rankSimilar(anchor, candidates, nowMs = Date.now()) {
  const brand = String(anchor.brand || '').toLowerCase().trim();
  const model = tokenize(anchor.model);
  const title = new Set(tokenize(anchor.title).filter((t) => !STOP.has(t)));
  return candidates
    .filter((c) => c.id !== anchor.id)
    .map((c) => {
      const ageDays = Math.max(0, (nowMs - new Date(c.approved_at || c.created_at).getTime()) / DAY);
      const cm = tokenize(c.model);
      const shared = tokenize(c.title).filter((t) => title.has(t)).length;
      const s = (brand && String(c.brand || '').toLowerCase().trim() === brand ? 2 : 0)
        + (model.length && cm.some((t) => model.includes(t)) ? 1.5 : 0)
        + (c.category === anchor.category ? 1.5 : 0)
        + (anchor.body_type && c.body_type === anchor.body_type ? 0.5 : 0)
        + (anchor.year && c.year ? 1 * Math.exp(-((c.year - anchor.year) ** 2) / (2 * 3 ** 2)) : 0)
        + Math.min(1, shared * 0.35)
        + (anchor.price > 0 && c.price > 0 ? 1.5 * Math.exp(-((Math.log(c.price) - Math.log(anchor.price)) ** 2) / (2 * 0.5 ** 2)) : 0)
        + 0.5 * Math.exp(-ageDays / 20) + (c.tested ? 0.3 : 0);
      return { c, s };
    })
    .filter((x) => x.s >= 2)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.c);
}
