// Search-engine pages for Mekina360.
//
// The app is a single-page React app, so on its own a search engine first sees an empty <div id="root">.
// Google recommends server-side or static rendering instead of relying on crawlers to run JavaScript, so these
// routes send real HTML for the pages people search for, built into the app's own index.html:
//   /cars                        cars for sale (newest first)
//   /cars/toyota, /cars/toyota/vitz   by make and model
//   /cars/123-2014-toyota-vitz-addis-ababa   one car (Car + Offer structured data from schema.org)
//   /rent, /rent/suvs-4x4        cars for rent, by type
//   /sitemap.xml, /robots.txt, /indexnow.txt
// Everyone (people and crawlers) gets the same HTML; the React app then takes over the page.
// New, changed, sold and removed cars are announced to Bing, Yandex and other engines with IndexNow.

import crypto from 'node:crypto';
import { carName, specLine, place, isRent, isPartsCategory, transLabel, fuelLabel, km, slugify, listingPath } from './cars.js';
export { slugify, listingPath };

const SITE = 'Mekina360';
const PAGE = 48;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const birr = (n) => `${Number(n).toLocaleString('en-US')} birr`;
const nameOf = (l) => (isPartsCategory(l.category) ? l.title : carName(l) || l.title);
const LIVE = ['approved', 'paused'];

// ---------- the app's index.html, used as the page shell ----------
let shell = { html: null, at: 0 };
async function template(origin) {
  if (shell.html && Date.now() - shell.at < 10 * 60e3) return shell.html;
  const r = await fetch(`${origin}/index.html`, { headers: { 'user-agent': 'Mekina360-SSR' } });
  if (!r.ok) throw new Error(`index.html ${r.status}`);
  shell = { html: await r.text(), at: Date.now() };
  return shell.html;
}

function page(tpl, { title, description, canonical, image, type = 'website', jsonld = [], body, noindex = false }) {
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<link rel="canonical" href="${esc(canonical)}" />`,
    noindex ? '<meta name="robots" content="noindex" />' : '<meta name="robots" content="index,follow,max-image-preview:large" />',
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:site_name" content="${SITE}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    image ? `<meta property="og:image" content="${esc(image)}" />` : '',
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
    ...jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`),
  ].filter(Boolean).join('\n  ');
  return tpl
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/<meta name="description"[^>]*>/, '')
    .replace(/<meta property="og:(title|description|image|type|site_name)"[^>]*>/g, '')
    .replace('</head>', `  ${head}\n</head>`)
    .replace('<div id="root"></div>', `<div id="root"><div class="ssr">${body}</div></div>`);
}

const nav = (o) => `<header class="ssr-head"><a href="${o}/" class="ssr-brand">Mekina<b>360</b></a>
<nav><a href="${o}/cars">Cars for sale</a> <a href="${o}/rent">Cars for rent</a></nav></header>`;
const crumbsHtml = (items) => `<nav class="ssr-crumbs" aria-label="Breadcrumb">${items.map(([n, u], i) => (i < items.length - 1 ? `<a href="${esc(u)}">${esc(n)}</a> › ` : `<span>${esc(n)}</span>`)).join('')}</nav>`;
const crumbsLd = (items) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
});
const card = (o, l) => `<li><a href="${o}${listingPath(l)}">${l.photos?.[0] ? `<img src="${esc(l.photos[0])}" alt="${esc(nameOf(l))}" loading="lazy" width="320" height="240" />` : ''}
<strong>${esc(nameOf(l))}</strong> <span>${birr(l.price)}${isRent(l) ? ' a day' : ''}</span> <small>${esc([specLine({ ...l, year: null }), place(l)].filter(Boolean).join(' · '))}</small></a></li>`;
const footer = (o, makes) => `<footer class="ssr-foot"><p>${SITE}: buy, sell and rent cars in Ethiopia. መኪና ሽያጭ እና ኪራይ.</p>
${makes?.length ? `<p>Popular makes: ${makes.map((m) => `<a href="${o}/cars/${slugify(m)}">${esc(m)} for sale</a>`).join(' · ')}</p>` : ''}</footer>`;

// ---------- one car ----------
function carJsonLd(o, l) {
  const rent = isRent(l);
  const url = `${o}${listingPath(l)}`;
  const offer = {
    '@type': 'Offer', url, priceCurrency: 'ETB', price: Number(l.price),
    availability: l.status === 'sold' ? 'https://schema.org/SoldOut' : l.status === 'paused' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
    itemCondition: 'https://schema.org/UsedCondition',
    ...(rent ? { businessFunction: 'http://purl.org/goodrelations/v1#LeaseOut', priceSpecification: { '@type': 'UnitPriceSpecification', price: Number(l.price), priceCurrency: 'ETB', unitCode: 'DAY' } } : {}),
    ...(l.city ? { availableAtOrFrom: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: l.city, ...(l.area ? { streetAddress: l.area } : {}), addressCountry: 'ET' } } } : {}),
  };
  if (isPartsCategory(l.category)) {
    return { '@context': 'https://schema.org', '@type': 'Product', name: l.title, image: l.photos, description: l.descr || undefined, category: l.category, offers: offer };
  }
  return {
    '@context': 'https://schema.org', '@type': 'Car', name: nameOf(l), url, image: l.photos,
    description: l.descr || undefined,
    brand: l.brand ? { '@type': 'Brand', name: l.brand } : undefined,
    model: l.model || undefined,
    vehicleModelDate: l.year ? String(l.year) : undefined,
    bodyType: l.category || undefined,
    itemCondition: 'https://schema.org/UsedCondition',
    mileageFromOdometer: l.mileage || l.mileage === 0 ? { '@type': 'QuantitativeValue', value: l.mileage, unitCode: 'KMT' } : undefined,
    vehicleTransmission: l.transmission ? transLabel(l.transmission) : undefined,
    fuelType: l.fuel ? fuelLabel(l.fuel) : undefined,
    driveWheelConfiguration: l.drive === '4wd' ? 'https://schema.org/FourWheelDriveConfiguration' : undefined,
    color: l.color || undefined,
    offers: offer,
  };
}

async function carPage(C, o, tpl, id) {
  const l = await C.run(C.sb.from('listings').select('*').eq('id', id).maybeSingle());
  if (!l || !(LIVE.includes(l.status) || l.status === 'sold')) return null;
  const path = listingPath(l);
  const rent = isRent(l);
  const name = nameOf(l);
  const where = place(l) || 'Ethiopia';
  const title = rent
    ? `${name} for rent in ${l.city || 'Ethiopia'}: ${birr(l.price)} a day | ${SITE}`
    : `${name} for sale in ${l.city || 'Ethiopia'}: ${birr(l.price)} | ${SITE}`;
  const facts = [l.mileage || l.mileage === 0 ? km(l.mileage) : null, l.transmission && transLabel(l.transmission), l.fuel && fuelLabel(l.fuel), l.category].filter(Boolean);
  const description = `${l.status === 'sold' ? 'Sold: ' : ''}${name}${facts.length ? ` (${facts.join(', ')})` : ''} ${rent ? 'for rent' : 'for sale'} in ${where} for ${birr(l.price)}${rent ? ' a day' : ''}. ${(l.descr || '').replace(/\s+/g, ' ').slice(0, 110)} መኪና ${rent ? 'ኪራይ' : 'ሽያጭ'}.`.replace(/\s+\./g, '.').trim();
  const make = l.brand && !isPartsCategory(l.category);
  const items = [
    [SITE, `${o}/`],
    rent ? ['Cars for rent', `${o}/rent`] : ['Cars for sale', `${o}/cars`],
    ...(make && !rent ? [[l.brand, `${o}/cars/${slugify(l.brand)}`]] : []),
    ...(make && !rent && l.model ? [[l.model, `${o}/cars/${slugify(l.brand)}/${slugify(l.model)}`]] : []),
    [name, `${o}${listingPath(l)}`],
  ];
  const related = make ? await C.run(C.sb.from('listings').select('id,title,brand,model,year,price,photos,kind,city,area,mileage,transmission,fuel,category')
    .in('status', LIVE).eq('kind', l.kind || 'sale').eq('brand', l.brand).neq('id', l.id).order('approved_at', { ascending: false }).limit(8)) : [];
  const specs = [
    ['Price', `${birr(l.price)}${rent ? ' a day' : ''}${!rent && l.negotiable ? ' (negotiable)' : ''}`],
    ['Year', l.year], ['Make', l.brand], ['Model', l.model], ['Mileage', l.mileage || l.mileage === 0 ? km(l.mileage) : null],
    ['Gearbox', l.transmission && transLabel(l.transmission)], ['Fuel', l.fuel && fuelLabel(l.fuel)], ['Type', l.category], ['Location', place(l)],
  ].filter(([, v]) => v);
  const body = `${nav(o)}<main class="ssr-main">${crumbsHtml(items)}
<article><h1>${esc(name)}${rent ? ' for rent' : ' for sale'}</h1>
${l.status === 'sold' ? '<p><strong>This car has been sold.</strong></p>' : ''}
<p class="ssr-price">${birr(l.price)}${rent ? ' a day' : ''}</p>
${(l.photos || []).slice(0, 8).map((p, i) => `<img src="${esc(p)}" alt="${esc(`${name}, photo ${i + 1}`)}" width="640" height="480" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} />`).join('\n')}
<dl>${specs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
${l.descr ? `<h2>About this car</h2><p>${esc(l.descr).replace(/\n/g, '<br />')}</p>` : ''}
<p><a href="${o}/?open=L${l.id}">Contact the ${rent ? 'owner' : 'seller'} on ${SITE}</a></p></article>
${related.length ? `<section><h2>More ${esc(l.brand)} ${rent ? 'for rent' : 'for sale'}</h2><ul class="ssr-list">${related.map((r) => card(o, r)).join('')}</ul></section>` : ''}
</main>${footer(o)}`;
  return { path, html: page(tpl, {
    title, description, canonical: `${o}${path}`, image: l.photos?.[0], type: 'product', body,
    jsonld: [carJsonLd(o, l), crumbsLd(items)],
  }) };
}

// ---------- lists: all cars, a make, a make + model, rentals ----------
async function listPage(C, o, tpl, { kind, make, model, rentCat, pageNo }) {
  const s = await C.settings();
  let q = C.sb.from('listings').select('id,title,brand,model,year,price,photos,kind,city,area,mileage,transmission,fuel,category,approved_at', { count: 'exact' })
    .in('status', LIVE).eq('kind', kind);
  let makeName = null; let modelName = null; let catName = null;
  if (make) {
    makeName = [...(s.makes || []), ...(await distinct(C, 'brand'))].find((m) => slugify(m) === make);
    if (!makeName) return null;
    q = q.ilike('brand', makeName);
    if (model) {
      modelName = (await distinct(C, 'model', makeName)).find((m) => slugify(m) === model);
      if (!modelName) return null;
      q = q.ilike('model', modelName);
    }
  }
  if (rentCat) {
    catName = (s.rent_categories || []).find((c) => slugify(c) === rentCat);
    if (!catName) return null;
    q = q.eq('category', catName);
  }
  const { data: rows, count, error } = await q.order('approved_at', { ascending: false }).range(pageNo * PAGE, pageNo * PAGE + PAGE - 1);
  if (error) throw error;
  if (pageNo > 0 && !rows.length) return null;
  const rent = kind === 'rent';
  const what = rent ? `${catName || 'Cars'} for rent` : `${[makeName, modelName].filter(Boolean).join(' ') || 'Cars'} for sale`;
  const base = rent ? `${o}/rent${catName ? `/${slugify(catName)}` : ''}` : `${o}/cars${makeName ? `/${slugify(makeName)}` : ''}${modelName ? `/${slugify(modelName)}` : ''}`;
  const canonical = pageNo ? `${base}?page=${pageNo + 1}` : base;
  const prices = rows.map((r) => Number(r.price)).filter(Boolean);
  const range = prices.length ? ` from ${birr(Math.min(...prices))}${rent ? ' a day' : ''}` : '';
  const title = `${what} in Ethiopia${range ? `,${range}` : ''} | ${SITE}`;
  const description = `${count || 0} ${what.toLowerCase()} in Addis Ababa and across Ethiopia${range}. Reviewed listings, typical prices and verified sellers on ${SITE}. መኪና ${rent ? 'ኪራይ' : 'ሽያጭ'}.`;
  const items = [[SITE, `${o}/`], rent ? ['Cars for rent', `${o}/rent`] : ['Cars for sale', `${o}/cars`]];
  if (makeName) items.push([makeName, `${o}/cars/${slugify(makeName)}`]);
  if (modelName) items.push([modelName, `${o}/cars/${slugify(makeName)}/${slugify(modelName)}`]);
  if (catName) items.push([catName, `${o}/rent/${slugify(catName)}`]);
  const subLinks = rent
    ? (s.rent_categories || []).map((c) => [`${c} for rent`, `${o}/rent/${slugify(c)}`])
    : makeName
      ? (await distinct(C, 'model', makeName)).slice(0, 40).map((m) => [`${makeName} ${m}`, `${o}/cars/${slugify(makeName)}/${slugify(m)}`])
      : (s.makes || []).slice(0, 40).map((m) => [`${m} for sale`, `${o}/cars/${slugify(m)}`]);
  const pages = Math.ceil((count || 0) / PAGE);
  const body = `${nav(o)}<main class="ssr-main">${crumbsHtml(items.length > 2 ? items : items.slice(0, 2))}
<h1>${esc(what)} in Ethiopia</h1><p>${count || 0} ${count === 1 ? 'car' : 'cars'}${range}. Every listing is reviewed before it goes live.</p>
${rows.length ? `<ul class="ssr-list">${rows.map((r) => card(o, r)).join('')}</ul>` : '<p>No cars here right now. New cars are added every day.</p>'}
${pages > 1 ? `<nav class="ssr-pages">${pageNo > 0 ? `<a href="${base}${pageNo > 1 ? `?page=${pageNo}` : ''}" rel="prev">Newer</a>` : ''} ${pageNo + 1 < pages ? `<a href="${base}?page=${pageNo + 2}" rel="next">Older</a>` : ''}</nav>` : ''}
${subLinks.length ? `<section><h2>${rent ? 'Browse by type' : makeName ? `${esc(makeName)} models` : 'Browse by make'}</h2><p>${subLinks.map(([n, u]) => `<a href="${esc(u)}">${esc(n)}</a>`).join(' · ')}</p></section>` : ''}
</main>${footer(o)}`;
  const jsonld = [crumbsLd(items), {
    '@context': 'https://schema.org', '@type': 'ItemList', name: what, numberOfItems: rows.length,
    itemListElement: rows.map((r, i) => ({ '@type': 'ListItem', position: pageNo * PAGE + i + 1, url: `${o}${listingPath(r)}` })),
  }];
  if (!makeName && !catName && !rent && !pageNo) {
    jsonld.push({ '@context': 'https://schema.org', '@type': 'WebSite', name: SITE, url: `${o}/`, potentialAction: { '@type': 'SearchAction', target: `${o}/?q={search_term_string}`, 'query-input': 'required name=search_term_string' } });
    jsonld.push({ '@context': 'https://schema.org', '@type': 'Organization', name: SITE, url: `${o}/`, logo: `${o}/icons/icon-512.png`, ...(C.channel ? { sameAs: [`https://t.me/${C.channel}`] } : {}) });
  }
  return page(tpl, { title, description, canonical, image: rows[0]?.photos?.[0] || `${o}/icons/icon-512.png`, jsonld, body });
}

const distinctCache = new Map();
async function distinct(C, col, brand) {
  const key = `${col}:${brand || ''}`;
  const hit = distinctCache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60e3) return hit.v;
  let q = C.sb.from('listings').select(col).in('status', LIVE).not(col, 'is', null).limit(5000);
  if (brand) q = q.ilike('brand', brand);
  const rows = await C.run(q);
  const v = [...new Set(rows.map((r) => String(r[col]).trim()).filter(Boolean))].sort();
  distinctCache.set(key, { v, at: Date.now() });
  return v;
}

// ---------- sitemap, robots, IndexNow ----------
async function sitemap(C, o) {
  const s = await C.settings();
  const rows = await C.run(C.sb.from('listings').select('id,title,brand,model,year,city,category,kind,updated_at,approved_at,photos').in('status', LIVE).order('approved_at', { ascending: false }).limit(45000));
  const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : undefined);
  const urls = [[`${o}/cars`, day(rows[0]?.approved_at), 'hourly'], [`${o}/rent`, undefined, 'daily']];
  const makes = new Set(); const models = new Set();
  for (const r of rows) {
    if (r.kind !== 'rent' && r.brand && !isPartsCategory(r.category)) {
      makes.add(slugify(r.brand));
      if (r.model) models.add(`${slugify(r.brand)}/${slugify(r.model)}`);
    }
  }
  for (const m of makes) urls.push([`${o}/cars/${m}`, undefined, 'daily']);
  for (const m of models) urls.push([`${o}/cars/${m}`, undefined, 'daily']);
  for (const c of s.rent_categories || []) urls.push([`${o}/rent/${slugify(c)}`, undefined, 'daily']);
  const listingUrls = rows.map((r) => [`${o}${listingPath(r)}`, day(r.updated_at || r.approved_at), 'weekly', r.photos?.[0]]);
  const xml = [...urls, ...listingUrls].map(([u, mod, freq, img]) => `<url><loc>${esc(u)}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ''}<changefreq>${freq}</changefreq>${img ? `<image:image><image:loc>${esc(img)}</image:loc></image:image>` : ''}</url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${xml}\n</urlset>\n`;
}

export const indexNowKey = (botToken) => crypto.createHash('sha256').update(`indexnow:${botToken || 'mekina360'}`).digest('hex').slice(0, 32);

// Tells Bing, Yandex, Naver, Seznam and Yep (and Bing-powered search such as ChatGPT search) that pages changed.
// Google doesn't take part in IndexNow; it uses the sitemap.
export async function pingIndexNow(appUrl, botToken, paths) {
  if (!appUrl || !/^https:\/\//.test(appUrl) || !paths?.length) return false;
  const host = new URL(appUrl).host;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 3000);
    const r = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host, key: indexNowKey(botToken), keyLocation: `${appUrl}/indexnow.txt`, urlList: [...new Set(paths.map((p) => `${appUrl}${p}`))].slice(0, 10000) }),
    });
    clearTimeout(t);
    return r.ok;
  } catch { return false; }
}

// ---------- router ----------
// seg: the path after "page/", e.g. ['cars', 'toyota'].
export async function seoRoute(C, req, res, seg) {
  const o = (C.appUrl || `https://${req.headers['x-forwarded-host'] || req.headers.host}`).replace(/\/+$/, '');
  const [kind, a, b] = seg;
  if (kind === 'robots') {
    res.setHeader('content-type', 'text/plain; charset=utf-8');
    res.setHeader('cache-control', 'public, max-age=3600');
    return res.status(200).send(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${o}/sitemap.xml\n`);
  }
  if (kind === 'indexnow') {
    res.setHeader('content-type', 'text/plain; charset=utf-8');
    return res.status(200).send(indexNowKey(C.botToken));
  }
  if (kind === 'sitemap') {
    res.setHeader('content-type', 'application/xml; charset=utf-8');
    res.setHeader('cache-control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(await sitemap(C, o));
  }
  const tpl = await template(o);
  const pageNo = Math.max(0, Math.min(200, (parseInt(req.query.page, 10) || 1) - 1));
  let html = null;
  if (kind === 'cars' && a && /^\d+(-|$)/.test(a)) {
    const r = await carPage(C, o, tpl, parseInt(a, 10));
    // Old or changed addresses (the title or city was edited) move to the current one.
    if (r && `/cars/${a}` !== r.path) { res.setHeader('location', `${o}${r.path}`); return res.status(301).end(); }
    html = r?.html;
  } else if (kind === 'cars') {
    html = await listPage(C, o, tpl, { kind: 'sale', make: a, model: b, pageNo });
  } else if (kind === 'rent') {
    html = await listPage(C, o, tpl, { kind: 'rent', rentCat: a, pageNo });
  }
  res.setHeader('content-type', 'text/html; charset=utf-8');
  if (!html) {
    res.setHeader('cache-control', 'public, s-maxage=300');
    const body = `${nav(o)}<main class="ssr-main"><h1>Not found</h1><p>This car is no longer listed. <a href="${o}/cars">See all cars for sale</a>.</p></main>`;
    return res.status(404).send(page(tpl, { title: `Not found | ${SITE}`, description: 'This page is no longer available.', canonical: `${o}/cars`, body, noindex: true }));
  }
  // Short CDN cache so prices and "sold" show up quickly, while repeat crawls stay fast.
  res.setHeader('cache-control', 'public, s-maxage=300, stale-while-revalidate=3600');
  return res.status(200).send(html);
}
