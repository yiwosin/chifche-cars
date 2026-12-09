import { useCallback, useEffect, useState } from 'react';
import {
  api, birr, ago, dateTime, errText, toast, confirmBox, haptic, openTg, openLink, km, place, isPartsCategory,
  transLabel, fuelLabel, driveLabel, dutyLabel, libreLabel, accidentLabel, serviceLabel,
} from '../lib.js';
import { useApp, Icon, Btn, Badge, TestedSeal, PriceTerms, StatusChip, Sheet, Field, Loader, Empty, Avatar, Strip, listingName } from '../ui.jsx';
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
        <span>Typical price</span>
        {verdict && <Badge tone={verdict[0]}>{verdict[1]}</Badge>}
      </div>
      <strong>{birr(low)} – {birr(high)}</strong>
      <span className="muted small">
        {guide.band ? `Based on ${guide.band.count} sales of this model${guide.sold?.years ? ` (${guide.sold.years})` : ''} with ${guide.band.label.toLowerCase()} (median ${birr(guide.band.median)})`
          : guide.sold ? `Based on ${guide.sold.count} sales on Chifche Cars${guide.sold.years ? ` of ${guide.sold.years} models` : ''} (median ${birr(guide.sold.median)})`
            : `Chifche price guide: ${e.brand}${e.model ? ` ${e.model}` : ''}${years(e)}`}
        {e?.note ? ` · ${e.note}` : ''}
      </span>
    </div>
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

function Gallery({ photos }) {
  const [i, setI] = useState(0);
  return (
    <div className="gallery">
      <div className="gallery-track" onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {photos.map((p) => <img key={p} src={p} alt="" />)}
      </div>
      {photos.length > 1 && <span className="gallery-count">{i + 1} / {photos.length}</span>}
    </div>
  );
}

export default function Listing({ id }) {
  const { me, nav, reloadMe } = useApp();
  const [l, setL] = useState(null);
  const [err, setErr] = useState(null);
  const [sheet, setSheet] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({});

  const [similar, setSimilar] = useState(null);
  const load = useCallback(() => api(`listings/${id}`).then(setL).catch(setErr), [id]);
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
    if (l.contact.username) openTg(`https://t.me/${l.contact.username}`);
    else if (l.contact.phone) setSheet('phone');
    else toast('This seller can be reached by making an offer.');
  };
  const share = () => {
    api('events', { method: 'POST', body: { listing_id: l.id, kind: 'share' } }).catch(() => {});
    openTg(`https://t.me/share/url?url=${encodeURIComponent(l.share_url)}&text=${encodeURIComponent(`${listingName(l)} · ${birr(l.price)} on Chifche Cars`)}`);
  };
  const fixed = l.negotiable === false;
  const mo = l.my_offer && ['pending', 'countered', 'accepted'].includes(l.my_offer.status) ? l.my_offer : null;
  const activeInspection = l.inspection && ['requested', 'scheduled'].includes(l.inspection.status) ? l.inspection : null;

  return (
    <div className="page detail">
      <Gallery photos={l.photos} />

      {l.status !== 'approved' && (
        <div className={`notice ${l.status === 'rejected' ? 'bad' : l.status === 'pending' ? 'warn' : ''}`}>
          {l.status === 'pending' && 'This listing is waiting for review. Only you can see it.'}
          {l.status === 'rejected' && <>Not approved: {l.reject_reason}. Edit it to resubmit.</>}
          {l.status === 'sold' && `Sold ${l.sold_at ? ago(l.sold_at) : ''}.`}
          {l.status === 'removed' && 'This listing was removed.'}
        </div>
      )}

      <section className="detail-head">
        <div className="price-line">
          <span className="price xl">{birr(l.price)}</span>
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
          {l.duty === 'paid' && <Badge tone="ok" icon="doc">Duty paid</Badge>}
          {l.featured && <Badge tone="brass" icon="star">Featured</Badge>}
        </div>
        {l.tested && (
          <div className="tested-box">
            <TestedSeal />
            <span>{l.tested_note || 'Checked by the Chifche mechanic: engine, gearbox, brakes, suspension, body and papers.'}</span>
          </div>
        )}
        <div className="muted small">Listed {ago(l.approved_at || l.created_at)} · <Icon n="eye" size={13} /> {l.views} {l.views === 1 ? 'view' : 'views'}</div>
      </section>

      <GuideHint guide={l.guide} price={l.price} />

      <Specs l={l} />
      <Papers l={l} />
      {l.descr && <section className="block"><h2>Description</h2><p className="pre">{l.descr}</p></section>}
      {l.video_url && <Btn kind="ghost" icon="link" onClick={() => openLink(l.video_url)}>Watch the video</Btn>}

      <Comments l={l} />
      {me.settings.forum_enabled !== false && ['approved', 'sold'].includes(l.status) && (
        <Btn kind="ghost" icon="forum" onClick={() => nav.push({ s: 'newpost', listing: { id: l.id, title: l.title, price: l.price, photos: l.photos } })}>Ask the community about this car</Btn>
      )}

      <section className="block seller" role="button" onClick={() => nav.push({ s: 'profile', id: l.seller.id })}>
        <Avatar name={l.seller.name} size={44} />
        <div className="grow">
          <div className="row-title">{l.seller.name} {l.seller.verified && <Badge tone="ok" icon="shield">Verified</Badge>}</div>
          <div className="muted small">
            {l.seller.sold} sold · {l.seller.active} live
            {l.seller.response_hours !== null && ` · replies in ~${l.seller.response_hours < 1 ? '<1' : Math.round(l.seller.response_hours)} h`}
            {' · member since '}{new Date(l.seller.created_at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}
          </div>
        </div>
        <Icon n="chevron" />
      </section>

      {buyer && live && (
        <>
          {mo && (
            <div className={`notice ${mo.status === 'accepted' ? 'ok' : 'info'}`}>
              {mo.status === 'pending' && <>Your offer of {birr(mo.amount)} is waiting for the seller.</>}
              {mo.status === 'countered' && <>The seller countered at {birr(mo.counter_amount)}. Answer it in Offers.</>}
              {mo.status === 'accepted' && <>Your offer of {birr(mo.amount)} was accepted. Contact the seller to arrange a test drive and an inspection before you pay.</>}
            </div>
          )}
          <div className="cta">
            <Btn icon="chat" onClick={contact}>Message seller</Btn>
            <Btn kind="ghost" icon="tag" onClick={() => { setForm({ amount: fixed ? String(l.price) : '', message: '' }); setSheet('offer'); }}>{fixed ? (mo ? 'Update request' : 'Buy at this price') : (mo ? 'Update offer' : 'Make offer')}</Btn>
          </div>
        </>
      )}

      {buyer && (
        <div className="minor-actions">
          <button onClick={() => act(async () => { const r = await api(`listings/${l.id}/fav`, { method: 'POST' }); setL({ ...l, fav: r.fav }); })} className={l.fav ? 'on' : ''}>
            <Icon n="heart" size={18} />{l.fav ? 'Saved' : 'Save'}
          </button>
          <button onClick={share}><Icon n="share" size={18} />Share</button>
          <button onClick={() => { setForm({ reason: '' }); setSheet('report'); }}><Icon n="flag" size={18} />Report</button>
        </div>
      )}

      <Strip title="Similar cars" items={similar} onOpen={(sid) => nav.push({ s: 'listing', id: sid })} />

      <section className="block rules"><h2><Icon n="shield" size={16} /> Trade safely</h2><p className="pre">{me.settings.rules}</p></section>

      {l.own && (
        <section className="block">
          <h2>Manage your listing</h2>
          <div className="btn-grid">
            {['approved', 'pending', 'rejected'].includes(l.status) && <Btn kind="ghost" icon="edit" onClick={() => nav.push({ s: 'sell', edit: l })}>Edit</Btn>}
            {live && <Btn kind="ghost" icon="check" onClick={() => { setForm({ price: String(l.price) }); setSheet('sold'); }}>Mark sold</Btn>}
            {live && <Btn kind="ghost" icon="share" onClick={share}>Share</Btn>}
            {['approved', 'pending'].includes(l.status) && !l.tested && !activeInspection && (
              <Btn kind="ghost" icon="wrench" onClick={() => { setForm({ preferred: '', note: '' }); setSheet('inspect'); }}>Get it inspected</Btn>
            )}
            {['approved', 'pending', 'rejected'].includes(l.status) && (
              <Btn kind="danger" icon="trash" disabled={busy} onClick={async () => { if (await confirmBox('Delete this listing? It will be removed from the channel too.')) act(() => api(`listings/${l.id}`, { method: 'DELETE' }), 'Listing deleted.'); }}>Delete</Btn>
            )}
          </div>
          {activeInspection && (
            <div className="notice info">
              Inspection {activeInspection.status === 'scheduled' ? `scheduled for ${dateTime(activeInspection.scheduled_at)}` : 'requested. We’ll message you with a time.'}
              {activeInspection.admin_note && <div className="small">{activeInspection.admin_note}</div>}
              <button className="link" onClick={() => act(() => api(`inspections/${activeInspection.id}/cancel`, { method: 'POST' }), 'Inspection cancelled.')}>Cancel request</button>
            </div>
          )}
        </section>
      )}

      {l.offers && l.offers.length > 0 && (
        <section className="block">
          <h2>Offers</h2>
          {l.offers.map((o) => <OfferRow key={o.id} o={o} side="received" onDone={load} hideListing />)}
        </section>
      )}

      {me.user.is_admin && (
        <section className="block admin-tools">
          <h2><Icon n="gear" size={16} /> Admin</h2>
          <div className="btn-grid">
            {['pending', 'rejected'].includes(l.status) && <Btn icon="check" disabled={busy} onClick={() => act(() => api(`admin/listings/${l.id}/approve`, { method: 'POST' }), 'Approved and posted.')}>Approve</Btn>}
            {['pending', 'approved'].includes(l.status) && <Btn kind="danger" icon="x" onClick={() => { setForm({ reason: '' }); setSheet('reject'); }}>Reject</Btn>}
            <Btn kind="ghost" icon="star" disabled={busy} onClick={() => act(() => api(`admin/listings/${l.id}/feature`, { method: 'POST' }))}>{l.featured ? 'Unfeature' : 'Feature'}</Btn>
            <Btn kind="ghost" icon="check" disabled={busy} onClick={() => act(() => api(`admin/listings/${l.id}/tested`, { method: 'POST', body: { tested: !l.tested } }))}>{l.tested ? 'Remove Inspected' : 'Mark Inspected'}</Btn>
            <Btn kind="ghost" icon="edit" onClick={() => nav.push({ s: 'sell', edit: l })}>Edit</Btn>
            {live && <Btn kind="ghost" icon="megaphone" disabled={busy} onClick={() => act(() => api(`admin/listings/${l.id}/repost`, { method: 'POST' }), 'Reposted to the channel.')}>Repost</Btn>}
            {['removed', 'sold'].includes(l.status) && <Btn kind="ghost" disabled={busy} onClick={() => act(() => api(`admin/listings/${l.id}/restore`, { method: 'POST' }), 'Moved back to review.')}>Restore</Btn>}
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

      <Sheet open={sheet === 'phone'} onClose={() => setSheet('')} title="Seller’s phone">
        <div className="phone-big">{l.contact.phone}</div>
        <Btn className="wide" icon="phone" onClick={() => { window.location.href = `tel:${l.contact.phone}`; }}>Call</Btn>
      </Sheet>

      <Sheet open={sheet === 'report'} onClose={() => setSheet('')} title="Report this listing">
        <div className="chips wrap">
          {['Looks like a scam', 'Wrong price, year or mileage', 'Car already sold', 'Papers look wrong or stolen', 'Offensive content'].map((r) => (
            <button key={r} className={`chip ${form.reason === r ? 'on' : ''}`} onClick={() => setForm({ reason: r })}>{r}</button>
          ))}
        </div>
        <Field label="Details (optional)"><textarea rows={3} maxLength={300} value={form.reason || ''} onChange={(e) => setForm({ reason: e.target.value })} /></Field>
        <Btn className="wide" disabled={busy} onClick={() => act(() => api(`listings/${l.id}/report`, { method: 'POST', body: form }), 'Thanks. Our team will review it.')}>Send report</Btn>
      </Sheet>

      <Sheet open={sheet === 'sold'} onClose={() => setSheet('')} title="Mark as sold">
        <p className="muted">The channel post will show SOLD and open offers will close. The final price helps the price guide and is never shown publicly with your name.</p>
        <Field label="Final price (birr)"><input inputMode="numeric" value={form.price || ''} onChange={(e) => setForm({ price: e.target.value.replace(/\D/g, '') })} /></Field>
        <Btn className="wide" disabled={busy} onClick={() => act(() => api(`listings/${l.id}/sold`, { method: 'POST', body: form }), 'Marked as sold. Congratulations!')}>Mark sold</Btn>
      </Sheet>

      <Sheet open={sheet === 'inspect'} onClose={() => setSheet('')} title="Get it inspected by Chifche">
        <p className="muted pre">{me.settings.inspection_info}</p>
        <Field label="When suits you?"><input placeholder="e.g. Weekday afternoons" maxLength={120} value={form.preferred || ''} onChange={(e) => setForm({ ...form, preferred: e.target.value })} /></Field>
        <Field label="Anything we should know? (optional)"><textarea rows={3} maxLength={300} value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        <Btn className="wide" disabled={busy} onClick={() => act(() => api(`listings/${l.id}/inspection`, { method: 'POST', body: form }), 'Request sent. We’ll message you with a time.')}>Request inspection</Btn>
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
