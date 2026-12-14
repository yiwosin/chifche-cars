import { t } from '../i18n.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api, tg, qs, birr, ago, errText, toast, confirmBox, haptic, openTg, openLink, km, place, isPartsCategory,
  transLabel, fuelLabel, driveLabel, dutyLabel, libreLabel, accidentLabel, serviceLabel, chargingLabel, rentModeLabel,
  mileageCheck, rentalDays, rentalQuote, listingPath, userCan } from '../lib.js';
import { useApp, Icon, Btn, Badge, PriceTerms, StatusChip, Sheet, Field, Loader, Empty, Avatar, Strip, listingName, TrendChart, Toggle, useDesktop } from '../ui.jsx';
import { ListingExtras } from './Features.jsx';
import { LoanCalc, RunningCost } from './Calc.jsx';
import { OfferRow } from './Offers.jsx';
import Comments from './Comments.jsx';

export function GuideHint({ guide, price }) {
  if (!guide) return null;
  const e = guide.entries?.[0];
  const src = guide.band || guide.sold;
  if (!e && !src) return null;
  const low = src ? src.low : e.low;
  const high = src ? src.high : e.high;
  let verdict = null;
  if (price) verdict = price < low ? ['ok', 'Below typical'] : price > high ? ['warn', 'Above typical'] : ['info', 'Within typical range'];
  const years = (x) => (x.year_from && x.year_to ? ` ${x.year_from}–${x.year_to}` : x.year_from ? ` ${x.year_from}+` : x.year_to ? ` up to ${x.year_to}` : '');
  return (
    <div className="guide-hint">
      <div className="guide-top">
        <Icon n="book" size={16} />
        <span>{t('Typical price')}</span>
        {verdict && <Badge tone={verdict[0]}>{verdict[1]}</Badge>}
      </div>
      <strong>{birr(low)} – {birr(high)}</strong>
      <span className="muted small">
        {guide.band ? `Based on ${guide.band.count} sales of this model${guide.sold?.years ? ` (${guide.sold.years})` : ''} with ${guide.band.label.toLowerCase()} (median ${birr(guide.band.median)})`
          : guide.sold ? `Based on ${guide.sold.count} sales on Mekina360${guide.sold.years ? ` of ${guide.sold.years} models` : ''} (median ${birr(guide.sold.median)})`
            : `Mekina360 price guide: ${e.brand}${e.model ? ` ${e.model}` : ''}${years(e)}`}
        {e?.note ? ` · ${e.note}` : ''}
      </span>
    </div>
  );
}

// The four things buyers check first, as tiles (Year, Mileage, Fuel, Gearbox).
function SpecTiles({ l }) {
  if (isPartsCategory(l.category)) return null;
  const tiles = [
    ['calendar', 'Year', l.year],
    ['gauge', 'Mileage', l.mileage || l.mileage === 0 ? km(l.mileage) : ''],
    ['fuel', 'Fuel', l.fuel && fuelLabel(l.fuel)],
    ['gear', 'Gearbox', l.transmission && transLabel(l.transmission)],
  ].filter(([, , v]) => v);
  if (!tiles.length) return null;
  return (
    <section className="spec-tiles" aria-label={t('Key details')}>
      {tiles.map(([ic, k, v]) => (
        <div key={k}><Icon n={ic} size={20} /><span>{k}</span><b>{v}</b></div>
      ))}
    </section>
  );
}

// The car's details as a two-column table; empty fields are left out.
function Specs({ l }) {
  const rows = [
    ['Make', l.brand], ['Model', l.model], ['Year', l.year], ['Mileage', km(l.mileage)],
    ['Gearbox', l.transmission && transLabel(l.transmission)], ['Fuel', l.fuel && fuelLabel(l.fuel)],
    ['Body type', l.body_type], ['Engine', l.engine_size], ['Colour', l.color], ['Drive', l.drive && driveLabel(l.drive)],
    ['Owners', l.owners || l.owners === 0 ? String(l.owners) : ''], ['Plate region', l.plate_region],
    ['Accidents', l.accident && accidentLabel(l.accident)], ['Service history', l.service_history && serviceLabel(l.service_history)],
    ['Battery health', l.battery_health ? `${l.battery_health}%` : ''], ['Range', l.range_km ? `${l.range_km} km` : ''],
    ['Fast charging', l.charging && chargingLabel(l.charging)], ['Battery warranty', l.battery_warranty],
  ].filter(([, v]) => v || v === 0);
  if (!rows.length) return null;
  return (
    <section className="block">
      <h2><Icon n="car" size={16} /> Details</h2>
      <dl className="specs">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>
  );
}

// Papers: the things Ethiopian buyers check first.
const LIBRE_LINE = { yes: 'Libre available, in the seller’s name', not_in_name: 'Libre available, but not in the seller’s name', no: 'No libre' };
function Papers({ l }) {
  if (!l.duty && !l.libre) return null;
  return (
    <section className="block">
      <h2><Icon n="doc" size={16} /> Papers</h2>
      <div className="papers">
        {l.duty && <div className={`paper ${l.duty === 'free' ? 'warn' : ''}`}><Icon n={l.duty === 'paid' ? 'check' : 'flag'} size={16} />{dutyLabel(l.duty)}{l.duty === 'free' ? ': transfer follows customs rules, so check before you buy' : ''}</div>}
        {l.libre && <div className={`paper ${l.libre !== 'yes' ? 'warn' : ''}`}><Icon n={l.libre === 'yes' ? 'check' : 'flag'} size={16} />{LIBRE_LINE[l.libre] || libreLabel(l.libre)}</div>}
      </div>
    </section>
  );
}

// Monthly price trend for this make and model (sale listings).
function Trend({ l }) {
  const [t, setT] = useState(null);
  useEffect(() => { api(`trend?${qs({ brand: l.brand, model: l.model, year: l.year })}`).then(setT).catch(() => setT(null)); }, [l.brand, l.model, l.year]);
  if (!t?.months?.filter((m) => m.asking || m.sold).length || t.months.filter((m) => m.asking).length < 2) return null;
  return (
    <section className="block">
      <h2><Icon n="trend" size={16} /> {l.brand} {l.model} prices, last 12 months</h2>
      {t.change_3m !== null && <p className="small">{t.change_3m === 0 ? 'Asking prices are flat over the last 3 months.' : `Asking prices are ${t.change_3m > 0 ? 'up' : 'down'} ${Math.abs(t.change_3m)}% over the last 3 months.`}</p>}
      <TrendChart months={t.months} />
      <div className="legend"><span><i />{t('Asking prices')}</span><span><i className="sold" />{t('Sold prices')}</span></div>
    </section>
  );
}

const fmtDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dates = (a, b) => (a === b ? fmtDate(a) : `${fmtDate(a)} – ${fmtDate(b)}`);
const todayStr = () => new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);

// Rental prices and options.
function RentInfo({ l }) {
  return (
    <section className="block">
      <h2><Icon n="key" size={16} /> Rental</h2>
      <div className="rent-prices">
        <span><b>{birr(l.price)}</b>per day</span>
        {l.rent_weekly && <span><b>{birr(l.rent_weekly)}</b>per week</span>}
        {l.rent_monthly && <span><b>{birr(l.rent_monthly)}</b>per month</span>}
      </div>
      <div className="papers" style={{ marginTop: 10 }}>
        <div className="paper"><Icon n="user" size={16} />{rentModeLabel(l.rent_mode)}{l.rent_mode === 'both' && l.driver_fee ? ` (driver +${birr(l.driver_fee)}/day)` : l.rent_mode === 'driver' ? ' (price includes the driver)' : ''}</div>
        {l.delivery && <div className="paper"><Icon n="truck" size={16} />Delivery{l.delivery_fee ? ` for ${birr(l.delivery_fee)}` : ', free'}</div>}
        {l.airport && <div className="paper"><Icon n="plane" size={16} />{t('Bole airport pickup')}</div>}
        {l.min_days > 1 && <div className="paper"><Icon n="calendar" size={16} />Minimum {l.min_days} days</div>}
        {l.deposit && <div className="paper"><Icon n="lock" size={16} />Refundable deposit: {birr(l.deposit)}</div>}
      </div>
      {l.rent_terms && <p className="pre small" style={{ marginTop: 10 }}>{l.rent_terms}</p>}
      {l.booked?.length > 0 && (
        <>
          <h3 className="small" style={{ margin: '12px 0 6px' }}>{t('Already booked')}</h3>
          <div className="booked">{l.booked.map((b) => <span key={`${b.start_date}${b.end_date}`}>{dates(b.start_date, b.end_date)}</span>)}</div>
        </>
      )}
    </section>
  );
}

// One booking request, as the owner sees it.
function BookingRow({ b, onDone }) {
  const [busy, setBusy] = useState(false);
  const go = async (path, body, msg) => {
    setBusy(true);
    try { await api(path, { method: 'POST', body }); haptic(); toast(msg); onDone(); } catch (e) { haptic('error'); toast(errText(e)); }
    setBusy(false);
  };
  const days = rentalDays(b.start_date, b.end_date);
  return (
    <div className="offer">
      <div className="row">
        <div className="grow">
          <div className="row-title">{dates(b.start_date, b.end_date)} · {days} day{days === 1 ? '' : 's'}</div>
          <div className="muted small">{b.renter?.name}{b.renter?.username ? ` (@${b.renter.username})` : ''} · {[b.with_driver ? 'With driver' : 'Self-drive', b.delivery && 'Delivery', b.airport && 'Airport'].filter(Boolean).join(' · ')}{b.quote ? ` · about ${birr(b.quote)}` : ''}</div>
          {b.note && <div className="quote">“{b.note}”</div>}
        </div>
        <StatusChip s={b.status} />
      </div>
      {(b.status === 'requested' || b.status === 'accepted') && (
        <div className="offer-actions">
          {b.status === 'requested' && <Btn size="sm" icon="check" disabled={busy} onClick={() => go(`bookings/${b.id}/respond`, { action: 'accept' }, 'Accepted. The renter was told.')}>{t('Accept')}</Btn>}
          {b.status === 'requested' && <Btn size="sm" kind="ghost" disabled={busy} onClick={() => go(`bookings/${b.id}/respond`, { action: 'decline' }, 'Declined.')}>{t('Decline')}</Btn>}
          {b.status === 'accepted' && <Btn size="sm" kind="ghost" disabled={busy} onClick={async () => { if (await confirmBox('Cancel this booking? The renter will be told.')) go(`bookings/${b.id}/cancel`, {}, 'Booking cancelled.'); }}>{t('Cancel booking')}</Btn>}
          {b.renter?.username && <Btn size="sm" kind="ghost" icon="chat" onClick={() => openTg(`https://t.me/${b.renter.username}`)}>{t('Message')}</Btn>}
        </div>
      )}
    </div>
  );
}
export { BookingRow };

function Gallery({ photos }) {
  const [i, setI] = useState(0);
  const track = useRef(null);
  // Arrows and thumbnails are for computers (shown by CSS on wide screens with a mouse); phones swipe.
  const go = (n) => { const t = track.current; if (t) t.scrollTo({ left: Math.max(0, Math.min(photos.length - 1, n)) * t.clientWidth, behavior: 'smooth' }); };
  return (
    <div className="gallery">
      <div className="gallery-main">
        <div className="gallery-track" ref={track} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
          {photos.map((p) => <img key={p} src={p} alt="" />)}
        </div>
        {photos.length > 1 && <span className="gallery-count">{i + 1} / {photos.length}</span>}
        {photos.length > 1 && i > 0 && <button className="gallery-arrow prev" onClick={() => go(i - 1)} aria-label="Previous photo"><Icon n="back" size={20} /></button>}
        {photos.length > 1 && i < photos.length - 1 && <button className="gallery-arrow next" onClick={() => go(i + 1)} aria-label="Next photo"><Icon n="chevron" size={20} /></button>}
      </div>
      {photos.length > 1 && (
        <div className="gallery-thumbs">
          {photos.map((p, n) => <button key={p} className={n === i ? 'on' : ''} onClick={() => go(n)} aria-label={`Photo ${n + 1}`}><img src={p} alt="" loading="lazy" /></button>)}
        </div>
      )}
    </div>
  );
}

export default function Listing({ id, share: shareRef }) {
  const { me, nav, reloadMe, guest, askLogin } = useApp();
  const [l, setL] = useState(null);
  // Guests can look; anything that talks to a seller or saves something asks them to log in first.
  const need = (why, fn) => (...a) => (guest ? askLogin(why) : fn(...a));
  const [err, setErr] = useState(null);
  const [sheet, setSheet] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({});

  const [similar, setSimilar] = useState(null);
  const desktop = useDesktop();
  // On the website, the address bar and tab title show this car (shareable, and what search engines index).
  useEffect(() => {
    if (tg || !l) return undefined;
    const before = { path: window.location.pathname + window.location.search, title: document.title };
    window.history.replaceState(window.history.state, '', listingPath(l));
    document.title = `${listingName(l)}${l.kind === 'rent' ? ' for rent' : ' for sale'} · ${birr(l.price)}${l.kind === 'rent' ? ' a day' : ''} | Mekina360`;
    return () => {
      // Closing the car: the address goes back to where the person was (the home page if they came straight to the car).
      const carUrl = /^\/cars\/\d/;
      if (carUrl.test(window.location.pathname)) window.history.replaceState(window.history.state, '', carUrl.test(before.path) ? '/' : before.path);
      document.title = carUrl.test(before.path) || before.title.includes(' | Mekina360') ? 'Mekina360 · Cars for sale and rent in Ethiopia · መኪና ሽያጭ' : before.title;
    };
  }, [l?.id]);
  const load = useCallback(() => api(`listings/${id}${shareRef ? `?ref=${shareRef}` : ''}`).then(setL).catch(setErr), [id, shareRef]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api(`listings/${id}/similar`).then(setSimilar).catch(() => setSimilar([])); }, [id]);
  // How long someone looks at an item is a strong interest signal (like watch time on a video).
  useEffect(() => {
    const t0 = Date.now();
    let hidden = 0, hidAt = 0;
    const vis = () => { if (document.visibilityState === 'hidden') hidAt = Date.now(); else if (hidAt) { hidden += Date.now() - hidAt; hidAt = 0; } };
    document.addEventListener('visibilitychange', vis);
    return () => {
      document.removeEventListener('visibilitychange', vis);
      const seconds = Math.round((Date.now() - t0 - hidden) / 1000);
      if (seconds >= 8) api('events', { method: 'POST', body: { listing_id: id, kind: 'dwell', seconds } }).catch(() => {});
    };
  }, [id]);

  if (err) return <Empty icon="x" title="Listing not available">{errText(err)}</Empty>;
  if (!l) return <Loader />;

  const act = async (fn, msg) => {
    setBusy(true);
    try { await fn(); haptic(); if (msg) toast(msg); setSheet(''); await load(); reloadMe(); }
    catch (e) { haptic('error'); toast(errText(e)); }
    setBusy(false);
  };
  const live = l.status === 'approved';
  const buyer = !l.own;
  const contact = () => {
    if (guest) { askLogin('Log in to contact the seller.'); return; }
    if (l.contact.username) openTg(`https://t.me/${l.contact.username}`);
    else if (l.contact.phone) setSheet('phone');
    else toast('This seller can be reached by making an offer.');
  };
  const share = () => {
    api('events', { method: 'POST', body: { listing_id: l.id, kind: 'share' } }).catch(() => {});
    if (!tg && navigator.share) { navigator.share({ title: listingName(l), text: `${listingName(l)} · ${birr(l.price)} on Mekina360`, url: l.web_url || l.share_url }).catch(() => {}); return; }
    openTg(`https://t.me/share/url?url=${encodeURIComponent(l.share_url)}&text=${encodeURIComponent(`${listingName(l)} · ${birr(l.price)} on Mekina360`)}`);
  };
  const fixed = l.negotiable === false;
  const mo = l.my_offer && ['pending', 'countered', 'accepted'].includes(l.my_offer.status) ? l.my_offer : null;
  const rent = l.kind === 'rent';
  const ev = l.fuel === 'electric';
  const car = !isPartsCategory(l.category);
  const lowKm = !rent && mileageCheck(l, me.settings.low_km_per_year);
  const mb = l.my_booking;
  const bDays = rentalDays(form.start, form.end);
  const quote = rent && bDays ? rentalQuote(l, { days: bDays, driver: l.rent_mode === 'driver' || (l.rent_mode === 'both' && form.with_driver), delivery: form.delivery }) : null;
  const openBooking = () => {
    if (guest) { askLogin('Log in to request these dates.'); return; }
    const t = todayStr();
    setForm({ start: t, end: new Date(Date.parse(`${t}T00:00:00Z`) + (Math.max(1, l.min_days || 1) - 1) * 864e5).toISOString().slice(0, 10), with_driver: l.rent_mode === 'driver', delivery: false, airport: false, note: '' });
    setSheet('book');
  };

  // Price, title, buttons and seller sit together in a box on the right on computers, and in the page flow on phones.
  const headBox = (
    <>
      <section className="detail-head">
        <div className="price-line">
          <span className="price xl">{birr(l.price)}{rent && <small className="per">/day</small>}</span>
          <PriceTerms l={l} />
        </div>
        <h1>{listingName(l)}</h1>
        {listingName(l) !== l.title && <div className="muted">{l.title}</div>}
        {!isPartsCategory(l.category) && (
          <div className="spec-strip">
            {l.mileage !== null && l.mileage !== undefined && <span><Icon n="road" size={15} />{km(l.mileage)}</span>}
            {l.transmission && <span><Icon n="gear" size={15} />{transLabel(l.transmission)}</span>}
            {l.fuel && <span><Icon n="fuel" size={15} />{fuelLabel(l.fuel)}</span>}
          </div>
        )}
        <div className="tags">
          <Badge>{l.category}</Badge>
          {place(l) && <Badge icon="store">{place(l)}</Badge>}
          {rent && <Badge tone="brass" icon="key">{t('For rent')}</Badge>}
          {!rent && l.duty === 'paid' && <Badge tone="ok" icon="doc">{t('Duty paid')}</Badge>}
          {ev && <Badge tone="info" icon="bolt">Electric{l.range_km ? ` · ${l.range_km} km` : ''}</Badge>}
          {l.featured && <Badge tone="brass" icon="star">{t('Featured')}</Badge>}
        </div>
        <div className="muted small">Listed {ago(l.approved_at || l.created_at)} · <Icon n="eye" size={13} /> {l.views} {l.views === 1 ? 'view' : 'views'}</div>
      </section>
    </>
  );
  const rentctaBox = (
    <>
      {buyer && live && rent && (
        <>
          {mb && (
            <div className={`notice ${mb.status === 'accepted' ? 'ok' : 'info'}`}>
              {mb.status === 'requested' && <>Your request for {dates(mb.start_date, mb.end_date)} is waiting for the owner.</>}
              {mb.status === 'accepted' && <>Booked for {dates(mb.start_date, mb.end_date)}. Contact the owner to arrange pick-up and payment.</>}
              {' '}<button className="link" onClick={async () => { if (await confirmBox('Cancel this booking request?')) act(() => api(`bookings/${mb.id}/cancel`, { method: 'POST' }), 'Cancelled.'); }}>{t('Cancel')}</button>
            </div>
          )}
          <div className="cta">
            <Btn kind="dark" icon="chat" onClick={contact}>{t('Message owner')}</Btn>
            <Btn icon="calendar" onClick={openBooking}>{mb ? 'Book other dates' : 'Book this car'}</Btn>
          </div>
        </>
      )}
    </>
  );
  const salectaBox = (
    <>
      {buyer && live && !rent && (
        <>
          {mo && (
            <div className={`notice ${mo.status === 'accepted' ? 'ok' : 'info'}`}>
              {mo.status === 'pending' && <>Your offer of {birr(mo.amount)} is waiting for the seller.</>}
              {mo.status === 'countered' && <>The seller countered at {birr(mo.counter_amount)}. Answer it in Offers.</>}
              {mo.status === 'accepted' && <>Your offer of {birr(mo.amount)} was accepted. Contact the seller to arrange a test drive, and have a mechanic look before you pay.</>}
            </div>
          )}
          <div className="cta">
            <Btn kind="dark" icon="tag" onClick={need('Log in to make an offer.', () => { setForm({ amount: fixed ? String(l.price) : '', message: '' }); setSheet('offer'); })}>{fixed ? (mo ? 'Update request' : 'Buy at this price') : (mo ? 'Update offer' : 'Make offer')}</Btn>
            <Btn icon="chat" onClick={contact}>{t('Message seller')}</Btn>
          </div>
        </>
      )}
    </>
  );
  const minorBox = (
    <>
      {buyer && (
        <div className="minor-actions">
          <button onClick={need('Log in to save cars.', () => act(async () => { const r = await api(`listings/${l.id}/fav`, { method: 'POST' }); setL({ ...l, fav: r.fav }); }))} className={l.fav ? 'on' : ''}>
            <Icon n="heart" size={18} />{l.fav ? 'Saved' : 'Save'}
          </button>
          <button onClick={share}><Icon n="share" size={18} />{t('Share')}</button>
          <button onClick={need('Log in to report a listing.', () => { setForm({ reason: '' }); setSheet('report'); })}><Icon n="flag" size={18} />{t('Report')}</button>
        </div>
      )}
    </>
  );
  const sellerBox = (
    <>
      <section className="block seller" role="button" onClick={() => nav.push({ s: 'profile', id: l.seller.id })}>
        <Avatar name={l.seller.name} size={44} />
        <div className="grow">
          <div className="row-title">{l.seller.name} {l.seller.verified && <Badge tone="ok" icon="shield">{t('Verified')}</Badge>}</div>
          <div className="muted small">
            {rent ? `${l.seller.active} live` : `${l.seller.sold} sold · ${l.seller.active} live`}
            {l.seller.response_hours !== null && ` · replies in ~${l.seller.response_hours < 1 ? '<1' : Math.round(l.seller.response_hours)} h`}
            {' · member since '}{new Date(l.seller.created_at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}
          </div>
        </div>
        <Icon n="chevron" />
      </section>
    </>
  );
  const buyBox = <>{headBox}{rentctaBox}{salectaBox}{minorBox}{sellerBox}</>;

  return (
    <div className="page detail">
      <Gallery photos={l.photos} />
      {desktop && <aside className="buy-box">{buyBox}</aside>}

      {l.status !== 'approved' && (
        <div className={`notice ${l.status === 'rejected' ? 'bad' : l.status === 'pending' ? 'warn' : ''}`}>
          {l.status === 'pending' && 'This listing is waiting for review. Only you can see it.'}
          {l.status === 'rejected' && <>Not approved: {l.reject_reason}. Edit it to resubmit.</>}
          {l.status === 'sold' && `Sold ${l.sold_at ? ago(l.sold_at) : ''}.`}
          {l.status === 'removed' && 'This listing was removed.'}
          {l.status === 'paused' && (l.own ? 'Paused: hidden from the Rent tab until you resume it.' : 'Not available for rent right now.')}
        </div>
      )}

      {!desktop && headBox}
      <SpecTiles l={l} />

      {l.broker && (
        <div className="notice info">
          <b>Broker listing.</b> {l.seller.name} is selling this car for its owner. Ask to see the car, the libre and the owner’s agreement before you pay.
        </div>
      )}
      {l.source && (
        <div className="notice small">
          Only you see this: imported {ago(l.source.imported_at)} from <button className="link" onClick={() => openLink(l.source.url)}>the original ad</button>.
          {l.status === 'pending' && ' Approve it only after the owner agrees you can sell it.'}
          {l.source.owner_note && <><br />Note: {l.source.owner_note}</>}
        </div>
      )}
      {lowKm && (
        <div className="warn-box"><Icon n="flag" size={16} /><span><b>Check the mileage.</b> {km(l.mileage)} is about {lowKm.avg.toLocaleString('en-US')} km a year for a {lowKm.age}-year-old car, which is unusually low. Ask for service records and have a mechanic check for signs of wear.</span></div>
      )}
      {rent ? <RentInfo l={l} /> : <GuideHint guide={l.guide} price={l.price} />}
      {!rent && car && <Trend l={l} />}

      <ListingExtras l={l} reload={load} />
      <Specs l={l} />
      {ev && (
        <button className="link-row" onClick={() => nav.push({ s: 'garages' })}><Icon n="wrench" size={16} />Garages that repair electric cars</button>
      )}
      {!rent && <Papers l={l} />}
      {l.descr && <section className="block"><h2>{t('Description')}</h2><p className="pre">{l.descr}</p></section>}
      {l.video_url && <Btn kind="ghost" icon="link" onClick={() => openLink(l.video_url)}>{t('Watch the video')}</Btn>}

      {!rent && car && buyer && live && (
        <section className="block">
          <h2><Icon n="calc" size={16} /> Car loan</h2>
          <LoanCalc price={l.price} listingId={l.id} />
        </section>
      )}
      {car && l.fuel && (
        <section className="block">
          <h2><Icon n="fuel" size={16} /> {ev ? 'Charging' : 'Fuel'} costs</h2>
          <RunningCost car={l} />
        </section>
      )}

      <Comments l={l} />

      {!desktop && <>{sellerBox}{rentctaBox}{salectaBox}{minorBox}</>}




      <Strip title="Similar cars" items={similar} onOpen={(sid) => nav.push({ s: 'listing', id: sid })} />

      <section className="block rules"><h2><Icon n="shield" size={16} /> {rent ? 'Rent safely' : 'Trade safely'}</h2><p className="pre">{rent ? me.settings.rent_rules : me.settings.rules}</p></section>

      {l.own && (
        <section className="block">
          <h2>{t('Manage your listing')}</h2>
          <div className="btn-grid">
            {['approved', 'pending', 'rejected', 'paused'].includes(l.status) && <Btn kind="ghost" icon="edit" onClick={() => nav.push({ s: 'sell', edit: l })}>{t('Edit')}</Btn>}
            {live && !rent && <Btn kind="ghost" icon="check" onClick={() => { setForm({ price: String(l.price) }); setSheet('sold'); }}>{t('Mark sold')}</Btn>}
            {rent && live && <Btn kind="ghost" icon="pause" disabled={busy} onClick={() => act(() => api(`listings/${l.id}/pause`, { method: 'POST', body: { paused: true } }), 'Paused. It’s hidden until you resume it.')}>{t('Pause')}</Btn>}
            {rent && l.status === 'paused' && <Btn kind="ghost" icon="play" disabled={busy} onClick={() => act(() => api(`listings/${l.id}/pause`, { method: 'POST', body: { paused: false } }), 'Live again.')}>{t('Resume')}</Btn>}
            {live && <Btn kind="ghost" icon="share" onClick={share}>{t('Share')}</Btn>}
            {['approved', 'pending', 'rejected'].includes(l.status) && (
              <Btn kind="danger" icon="trash" disabled={busy} onClick={async () => { if (await confirmBox('Delete this listing? It will be removed from the channel too.')) act(() => api(`listings/${l.id}`, { method: 'DELETE' }), 'Listing deleted.'); }}>{t('Delete')}</Btn>
            )}
          </div>
        </section>
      )}

      {l.bookings && l.bookings.length > 0 && (
        <section className="block">
          <h2><Icon n="calendar" size={16} /> Booking requests</h2>
          {l.bookings.map((b) => <BookingRow key={b.id} b={b} onDone={load} />)}
        </section>
      )}

      {l.offers && l.offers.length > 0 && (
        <section className="block">
          <h2>{t('Offers')}</h2>
          {l.offers.map((o) => <OfferRow key={o.id} o={o} side="received" onDone={load} hideListing />)}
        </section>
      )}

      {userCan(me.user, 'moderate') && (
        <section className="block admin-tools">
          <h2><Icon n="gear" size={16} /> Admin</h2>
          <div className="btn-grid">
            {['pending', 'rejected'].includes(l.status) && <Btn icon="check" disabled={busy} onClick={() => act(() => api(`admin/listings/${l.id}/approve`, { method: 'POST' }), 'Approved and posted.')}>Approve</Btn>}
            {['pending', 'approved'].includes(l.status) && <Btn kind="danger" icon="x" onClick={() => { setForm({ reason: '' }); setSheet('reject'); }}>Reject</Btn>}
            <Btn kind="ghost" icon="star" disabled={busy} onClick={() => act(() => api(`admin/listings/${l.id}/feature`, { method: 'POST' }))}>{l.featured ? 'Unfeature' : 'Feature'}</Btn>
            <Btn kind="ghost" icon="edit" onClick={() => nav.push({ s: 'sell', edit: l })}>{t('Edit')}</Btn>
            {live && <Btn kind="ghost" icon="megaphone" disabled={busy} onClick={() => act(() => api(`admin/listings/${l.id}/repost`, { method: 'POST' }), 'Reposted to the channel.')}>{t('Repost')}</Btn>}
            {['removed', 'sold'].includes(l.status) && <Btn kind="ghost" disabled={busy} onClick={() => act(() => api(`admin/listings/${l.id}/restore`, { method: 'POST' }), 'Moved back to review.')}>{t('Restore')}</Btn>}
          </div>
          {!l.own && l.contact.phone && <div className="muted small">Seller phone: {l.contact.phone}</div>}
        </section>
      )}

      <Sheet open={sheet === 'offer'} onClose={() => setSheet('')} title={fixed ? 'Buy at the fixed price' : 'Make an offer'}>
        {fixed ? (
          <p className="muted">The seller set a fixed price of <b>{birr(l.price)}</b>, so offers below it aren’t possible. Send a request and the seller will confirm.</p>
        ) : (<>
        <p className="muted">Asking price: {birr(l.price)}, negotiable. The seller can accept, decline or counter.</p>
        <Field label="Your offer (birr)"><input inputMode="numeric" autoFocus value={form.amount || ''} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/\D/g, '') })} /></Field>
        <div className="chips">
          {[0.95, 0.9, 0.85].map((r) => {
            const v = Math.round((l.price * r) / 100) * 100;
            return <button key={r} className="chip" onClick={() => setForm({ ...form, amount: String(v) })}>{birr(v)}</button>;
          })}
        </div>
        </>)}
        <Field label="Message (optional)"><textarea rows={3} maxLength={300} value={form.message || ''} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="e.g. Can I see it and test drive on Saturday?" /></Field>
        <Btn className="wide" disabled={busy || !form.amount} onClick={() => act(() => api(`listings/${l.id}/offers`, { method: 'POST', body: form }), fixed ? 'Request sent. We’ll message you when the seller confirms.' : 'Offer sent. We’ll message you when the seller answers.')}>{fixed ? `Request at ${birr(l.price)}` : 'Send offer'}</Btn>
      </Sheet>

      <Sheet open={sheet === 'book'} onClose={() => setSheet('')} title="Book this car">
        <div className="two">
          <Field label="From"><input type="date" min={todayStr()} value={form.start || ''} onChange={(e) => setForm({ ...form, start: e.target.value, end: form.end && form.end >= e.target.value ? form.end : e.target.value })} /></Field>
          <Field label="To"><input type="date" min={form.start || todayStr()} value={form.end || ''} onChange={(e) => setForm({ ...form, end: e.target.value })} /></Field>
        </div>
        {l.min_days > 1 && <p className="muted small">Minimum {l.min_days} days.</p>}
        {l.rent_mode === 'both' && <Toggle label={`With a driver${l.driver_fee ? ` (+${birr(l.driver_fee)}/day)` : ''}`} checked={!!form.with_driver} onChange={(with_driver) => setForm({ ...form, with_driver })} />}
        {l.delivery && <Toggle label={`Deliver the car to me${l.delivery_fee ? ` (+${birr(l.delivery_fee)})` : ''}`} checked={!!form.delivery} onChange={(delivery) => setForm({ ...form, delivery })} />}
        {l.airport && <Toggle label="Pick me up at Bole airport" checked={!!form.airport} onChange={(airport) => setForm({ ...form, airport })} />}
        <Field label="Message to the owner (optional)"><textarea rows={2} maxLength={300} value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. For a wedding in Bishoftu on Saturday" /></Field>
        {quote && (
          <dl className="kv">
            <dt>{quote.days} day{quote.days === 1 ? '' : 's'}</dt><dd>{birr(quote.base)}</dd>
            {quote.driver > 0 && <><dt>{t('Driver')}</dt><dd>{birr(quote.driver)}</dd></>}
            {quote.delivery > 0 && <><dt>{t('Delivery')}</dt><dd>{birr(quote.delivery)}</dd></>}
            <dt className="total">{t('Estimated total')}</dt><dd className="total">{birr(quote.total)}</dd>
          </dl>
        )}
        <p className="muted small">The owner confirms in Telegram. You arrange payment{l.deposit ? ` and the ${birr(l.deposit)} deposit` : ''} with them directly. Don’t pay before you see the car.</p>
        <Btn className="wide" disabled={busy || !bDays} onClick={() => act(() => api(`listings/${l.id}/bookings`, { method: 'POST', body: form }), 'Request sent. We’ll message you when the owner answers.')}>{t('Send booking request')}</Btn>
      </Sheet>

      <Sheet open={sheet === 'phone'} onClose={() => setSheet('')} title="Seller’s phone">
        <div className="phone-big">{l.contact.phone}</div>
        <Btn className="wide" icon="phone" onClick={() => { window.location.href = `tel:${l.contact.phone}`; }}>{t('Call')}</Btn>
      </Sheet>

      <Sheet open={sheet === 'report'} onClose={() => setSheet('')} title="Report this listing">
        <div className="chips wrap">
          {['Looks like a scam', 'Wrong price, year or mileage', 'Car already sold', 'Papers look wrong or stolen', 'Offensive content'].map((r) => (
            <button key={r} className={`chip ${form.reason === r ? 'on' : ''}`} onClick={() => setForm({ reason: r })}>{r}</button>
          ))}
        </div>
        <Field label="Details (optional)"><textarea rows={3} maxLength={300} value={form.reason || ''} onChange={(e) => setForm({ reason: e.target.value })} /></Field>
        <Btn className="wide" disabled={busy} onClick={() => act(() => api(`listings/${l.id}/report`, { method: 'POST', body: form }), 'Thanks. Our team will review it.')}>{t('Send report')}</Btn>
      </Sheet>

      <Sheet open={sheet === 'sold'} onClose={() => setSheet('')} title="Mark as sold">
        <p className="muted">The channel post will show SOLD and open offers will close. The final price helps the price guide and is never shown publicly with your name.</p>
        <Field label="Final price (birr)"><input inputMode="numeric" value={form.price || ''} onChange={(e) => setForm({ price: e.target.value.replace(/\D/g, '') })} /></Field>
        <Btn className="wide" disabled={busy} onClick={() => act(() => api(`listings/${l.id}/sold`, { method: 'POST', body: form }), 'Marked as sold. Congratulations!')}>{t('Mark sold')}</Btn>
      </Sheet>

      <Sheet open={sheet === 'reject'} onClose={() => setSheet('')} title="Reject listing">
        <div className="chips wrap">
          {['Photos are unclear or not real', 'Price looks wrong', 'Missing details or papers', 'Mileage or year looks wrong', 'Duplicate listing'].map((r) => (
            <button key={r} className={`chip ${form.reason === r ? 'on' : ''}`} onClick={() => setForm({ reason: r })}>{r}</button>
          ))}
        </div>
        <Field label="Reason the seller will see"><textarea rows={3} maxLength={300} value={form.reason || ''} onChange={(e) => setForm({ reason: e.target.value })} /></Field>
        <Btn kind="danger" className="wide" disabled={busy} onClick={() => act(() => api(`admin/listings/${l.id}/reject`, { method: 'POST', body: form }), 'Rejected. The seller was notified.')}>Reject</Btn>
      </Sheet>
    </div>
  );
}
