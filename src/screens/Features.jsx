import { t, getLang } from '../i18n.js';
// App screens and listing blocks for the growth and trust features (Admin → Features switches them on and off).
import { useEffect, useRef, useState } from 'react';
import { api, qs, birr, num, dateTime, errText, toast, haptic, shrink, openTg, openLink, confirmBox, tg, km } from '../lib.js';
import { useApp, Icon, Btn, Badge, Field, Toggle, Seg, Sheet, Loader, Empty, StatusChip, ListingCard, listingName } from '../ui.jsx';
import { DESTINATIONS, CHARGER_STATUS, REQUEST_STATUS, tripCheck, usableRange, chargeHours, estimateKwh, weeklyEnergy, requestLabel } from '../../lib/featureList.js';

export const useFeature = () => { const { me } = useApp(); return (k) => me?.settings?.features?.[k] !== false && !!me?.settings?.features; };
const isEV = (l) => l?.fuel === 'electric';
const uploadOne = async (file) => (await api('upload', { method: 'POST', body: { data: await shrink(file) } })).url;
const statusLabel = (s) => REQUEST_STATUS.find((x) => x[0] === s)?.[1] || s;

// A small photo picker that uploads one picture. capture="environment" opens the camera on phones.
function PhotoField({ label, hint, value, onChange, camera }) {
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try { onChange(await uploadOne(file)); } catch (err) { toast(errText(err)); }
    setBusy(false);
  };
  return (
    <Field label={label} hint={hint}>
      <div className="photo-one">
        {value ? <img src={value} alt="" /> : <span className="ph"><Icon n="camera" size={22} /></span>}
        <label className="btn ghost sm">
          <Icon n="camera" size={16} />{busy ? 'Uploading…' : value ? 'Retake' : camera ? 'Take photo' : 'Add photo'}
          <input type="file" accept="image/*" {...(camera ? { capture: 'environment' } : {})} hidden onChange={pick} />
        </label>
      </div>
    </Field>
  );
}

// ---------- Sell form extras ----------
export function SellExtras({ f, setF, rent, vehicle, edit }) {
  const { me } = useApp();
  const on = useFeature();
  const s = me.settings;
  const [code, setCode] = useState('');
  const proof = vehicle && on('live_proof');
  useEffect(() => { if (proof && !f.proof_photo) api('proof/code').then((r) => setCode(r.code)).catch(() => {}); }, [proof]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ev = f.fuel === 'electric';
  if (!vehicle) return null;
  return (
    <>
      {!rent && on('mileage_memory') && (
        <section className="block soft">
          <h3><Icon n="gauge" size={16} /> Mileage Memory</h3>
          <p className="muted small">The chassis number stays private. Mekina360 keeps a mileage history for it, so buyers can trust your odometer.</p>
          <div className="two">
            <Field label={`Chassis number${s.chassis_required ? '' : ' (optional)'}`} hint="From the libre"><input maxLength={24} value={f.chassis || ''} onChange={set('chassis')} placeholder="e.g. NSP130-2101234" autoCapitalize="characters" /></Field>
            <Field label="Plate number (optional)"><input maxLength={20} value={f.plate_no || ''} onChange={set('plate_no')} placeholder="e.g. 3-B12345" /></Field>
          </div>
          <PhotoField label="Libre photo (optional, private)" hint="Only the Mekina360 team sees it." value={f.libre_photo} onChange={(libre_photo) => setF({ ...f, libre_photo })} />
          <Field label="Km on the Japan export certificate (optional)"><input inputMode="numeric" value={f.export_km || ''} onChange={(e) => setF({ ...f, export_km: e.target.value.replace(/\D/g, '').slice(0, 7) })} placeholder="e.g. 61,000" /></Field>
          {f.export_km && <PhotoField label="Export certificate photo" value={f.export_doc} onChange={(export_doc) => setF({ ...f, export_doc })} />}
        </section>
      )}
      {ev && <Field label="Battery size (kWh, optional)" hint="Used for the home-charging time on your page"><input inputMode="decimal" maxLength={5} value={f.battery_kwh || ''} onChange={set('battery_kwh')} placeholder="e.g. 44.9" /></Field>}
      {rent && on('driver_weekly') && (
        <section className="block soft">
          <h3><Icon n="road" size={16} /> Ride-hailing drivers</h3>
          <Toggle label="Offer weekly rental to Ride, Feres and Yango drivers" checked={f.for_drivers} onChange={(for_drivers) => setF({ ...f, for_drivers })} />
          {f.for_drivers && <Toggle label="Rent to own" hint="Part of each weekly payment goes toward buying the car." checked={f.rent_to_own} onChange={(rent_to_own) => setF({ ...f, rent_to_own })} />}
          {f.for_drivers && f.rent_to_own && (
            <div className="two">
              <Field label="Months until the driver owns it"><input inputMode="numeric" maxLength={2} value={f.own_months || ''} onChange={(e) => setF({ ...f, own_months: e.target.value.replace(/\D/g, '') })} placeholder="24" /></Field>
              <Field label="Total price to own (birr)"><input inputMode="numeric" value={f.own_price || ''} onChange={(e) => setF({ ...f, own_price: e.target.value.replace(/\D/g, '') })} placeholder="2,400,000" /></Field>
            </div>
          )}
        </section>
      )}
      {proof && (
        <section className="block soft">
          <h3><Icon n="shield" size={16} /> Live photo</h3>
          <p className="small">{edit?.proof_photo && f.proof_photo === edit.proof_photo ? 'Your live photo is saved. Retake it only if you changed the car.' : <>Write <b className="code">{code || '····'}</b> on paper, put it on the dashboard, and take a photo with the plate in view. {s.proof_required ? 'Required.' : ''}</>}</p>
          <PhotoField label="Live photo" camera value={f.proof_photo} onChange={(proof_photo) => setF({ ...f, proof_photo })} />
        </section>
      )}
    </>
  );
}

// ---------- listing page extras ----------
export function ListingExtras({ l, reload }) {
  const { me, nav, guest, askLogin } = useApp();
  const on = useFeature();
  const s = me.settings;
  const [sheet, setSheet] = useState('');
  const own = l.own;
  const rent = l.kind === 'rent';
  const ev = isEV(l);
  const buyer = !own && !guest;
  const live = l.status === 'approved';
  const need = (fn) => (...a) => (guest ? askLogin('') : fn(...a));
  const act = async (fn, msg) => { try { await fn(); haptic(); if (msg) toast(msg); reload(); } catch (e) { haptic('error'); toast(errText(e)); } };
  const bc = l.battery_check;
  const garagesFor = (kind) => (l.partner_garages || []).filter((g) => (kind === 'battery' ? g.ev_partner : g.check_partner));
  return (
    <>
      {own && l.status === 'draft' && (
        <div className="notice warn"><Icon n="edit" size={16} /><span>This car came from your Telegram channel. Check the details, add what’s missing, then send it for review.</span>
          <Btn size="sm" onClick={() => nav.push({ s: 'sell', edit: l })}>Finish listing</Btn></div>
      )}
      {l.reserved && <div className="notice"><Icon n="lock" size={16} /> Reserved with a deposit until {dateTime(l.reserved)}.</div>}
      {on('mileage_memory') && l.mileage_flag && <div className="warn-box"><Icon n="flag" size={16} /><span><b>Mileage warning.</b> {l.mileage_flag}. Ask the seller to explain before you pay.</span></div>}
      {on('one_listing') && l.group?.length > 0 && (
        <section className="block">
          <h2><Icon n="list" size={16} /> {l.group.length + 1} sellers are selling this car</h2>
          <p className="muted small">Same chassis number or the same photos. Compare before you call.</p>
          <div className="list">
            {l.group.map((g) => (
              <button key={g.id} className="link-row" onClick={() => nav.push({ s: 'listing', id: g.id })}>
                <span className="grow">{birr(g.price)}</span>{g.broker ? <Badge>{t('Broker')}</Badge> : <Badge tone="ok">Owner</Badge>}<Icon n="chevron" size={16} />
              </button>
            ))}
          </div>
        </section>
      )}
      {on('mileage_memory') && l.mileage_history?.length > 0 && (
        <section className="block">
          <h2><Icon n="gauge" size={16} /> Mileage history</h2>
          <div className="mhist">
            {l.mileage_history.map((h, i) => <div key={i} className={h.here ? 'on' : ''}><span>{h.date}</span><b>{km(h.mileage)}</b>{h.here && <Badge tone="info">This listing</Badge>}</div>)}
          </div>
          {l.export_km ? <p className="small muted">Seller says the Japan export record shows {km(l.export_km)}{l.export_doc ? ' (photo provided)' : ''}.</p> : null}
        </section>
      )}
      {ev && on('battery_passport') && (bc ? (
        <section className={`block passport ${l.battery_valid ? '' : 'old'}`}>
          <h2><Icon n="battery" size={16} /> Battery Passport</h2>
          <div className="kpis">
            <div><b>{bc.soh}%</b><span>health</span></div>
            {bc.cells_mv != null && <div><b>{bc.cells_mv} mV</b><span>cell spread</span></div>}
            {bc.fast_charges != null && <div><b>{num(bc.fast_charges)}</b><span>fast charges</span></div>}
          </div>
          <p className="small muted">Checked by {bc.garage || 'a partner garage'} on {String(bc.checked_at).slice(0, 10)}. {l.battery_valid ? '' : `Older than ${s.battery_valid_days} days: ask for a new test.`}</p>
          {bc.notes && <p className="small">{bc.notes}</p>}
          {own && <Btn size="sm" kind="ghost" onClick={() => setSheet('battery')}>Book a new test</Btn>}
        </section>
      ) : own && live && garagesFor('battery').length > 0 && (
        <div className="notice"><Icon n="battery" size={16} /><span>Get the <b>Battery Passport</b> badge: a 20-minute test at a partner EV garage ({birr(s.price_battery_check)}).</span><Btn size="sm" onClick={() => setSheet('battery')}>Book</Btn></div>
      ))}
      {ev && on('charging_fit') && <ChargingFit l={l} />}
      {on('parts_score') && l.parts && (
        <div className="link-row static"><Icon n="wrench" size={16} /><span className="grow">Parts: <b>{l.parts.score >= 4 ? 'easy' : l.parts.score >= 3 ? 'OK' : 'hard'} to find ({l.parts.score}/5)</b> · rated by {l.parts.garages} garage{l.parts.garages > 1 ? 's' : ''}</span></div>
      )}
      {on('garage_check') && l.shared_checks?.map((c) => (
        <section key={c.id} className="block"><h2><Icon n="wrench" size={16} /> Garage check by {c.result.garage}</h2>
          {c.result.score && <Badge tone={c.result.score >= 4 ? 'ok' : 'warn'}>{c.result.score}/5</Badge>}<p className="small pre">{c.result.notes}</p>
          <p className="muted small">Booked by a buyer on {String(c.result.checked_at).slice(0, 10)} and shared by the seller.</p></section>
      ))}
      {rent && ev && on('ev_trip_check') && <TripCheck l={l} />}
      {rent && on('driver_weekly') && l.for_drivers && <DriverWeekly l={l} />}

      {!rent && buyer && live && (on('safe_handover') || on('garage_check')) && (
        <section className="block">
          <h2><Icon n="shield" size={16} /> Buy safely</h2>
          {l.my_reservation ? (
            <button className="link-row" onClick={() => nav.push({ s: 'request', id: l.my_reservation.id })}><Icon n="lock" size={16} /><span className="grow">Your reservation: <b>{statusLabel(l.my_reservation.status)}</b></span><Icon n="chevron" size={16} /></button>
          ) : on('safe_handover') && !l.reserved && <Btn kind="ghost" icon="lock" onClick={need(() => setSheet('reserve'))}>Reserve with a deposit</Btn>}
          {on('garage_check') && garagesFor('check').length > 0 && <Btn kind="ghost" icon="wrench" onClick={need(() => setSheet('check'))}>Book a garage check</Btn>}
          {on('delala_program') && me.user?.delala_verified && l.seller?.id !== me.user.id && <Btn kind="ghost" icon="user" onClick={() => setSheet('cobroker')}>I have a buyer: propose a split</Btn>}
        </section>
      )}
      {own && live && (
        <section className="block">
          <h2><Icon n="megaphone" size={16} /> Sell faster</h2>
          {l.reservations?.length > 0 && <button className="link-row" onClick={() => nav.push({ s: 'requests' })}><Icon n="lock" size={16} /><span className="grow">{l.reservations.length} reservation request{l.reservations.length > 1 ? 's' : ''}</span><Icon n="chevron" size={16} /></button>}
          {on('share_boost') && l.share_url && (
            <div className="share-boost">
              <p className="small">Share your personal link in family, church and friends’ Telegram groups. When {s.share_boost_views} people open it, your car is featured free for 24 hours. {l.share_boosted ? '✅ Done!' : `(${l.share_views || 0} so far)`}</p>
              <Btn size="sm" icon="share" onClick={() => (tg ? openTg(`https://t.me/share/url?url=${encodeURIComponent(l.share_url)}&text=${encodeURIComponent(listingName(l))}`) : navigator.share ? navigator.share({ url: l.share_url, title: listingName(l) }).catch(() => {}) : navigator.clipboard?.writeText(l.share_url).then(() => toast('Link copied.')))}>Share my link</Btn>
            </div>
          )}
          {on('paid_boost') && <Btn size="sm" kind="ghost" icon="star" onClick={() => setSheet('boost')}>Feature for {s.boost_days} days · {birr(s.price_boost_week)}</Btn>}
          {on('channel_bot') && l.my_channels?.map((c) => (
            <Btn key={c.chat_id} size="sm" kind="ghost" icon="send" onClick={() => act(() => api(`listings/${l.id}/to-channel`, { method: 'POST', body: { chat_id: c.chat_id } }), `Posted to ${c.title}.`)}>Post to {c.title}</Btn>
          ))}
        </section>
      )}

      <RequestSheet open={sheet === 'battery'} onClose={() => setSheet('')} title="Book a battery test" type="battery_check" l={l} garages={garagesFor('battery')} price={s.price_battery_check} onDone={reload}
        intro="A technician plugs in a reader for about 20 minutes and records the battery health. Pay the garage at the visit." />
      <RequestSheet open={sheet === 'check'} onClose={() => setSheet('')} title="Book a garage check" type="garage_check" l={l} garages={garagesFor('check')} price={s.price_garage_check} onDone={reload}
        intro="A partner garage checks the car for you. The report is yours; you choose whether to share it with the seller." />
      <ReserveSheet open={sheet === 'reserve'} onClose={() => setSheet('')} l={l} onDone={reload} />
      <CobrokerSheet open={sheet === 'cobroker'} onClose={() => setSheet('')} l={l} />
      <PaySheet open={sheet === 'boost'} onClose={() => setSheet('')} purpose="boost" listingId={l.id} amount={s.price_boost_week} title={`Feature for ${s.boost_days} days`} />
    </>
  );
}

function RequestSheet({ open, onClose, title, type, l, garages, price, intro, onDone }) {
  const [g, setG] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setG(garages[0] ? String(garages[0].id) : ''); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    setBusy(true);
    try { await api('requests', { method: 'POST', body: { type, listing_id: l.id, garage_id: g, details: { note } } }); haptic(); toast('Booked. The garage will contact you on Telegram.'); onClose(); onDone?.(); } catch (e) { toast(errText(e)); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="small">{intro}</p>
      <Field label="Garage">
        <select value={g} onChange={(e) => setG(e.target.value)}>{garages.map((x) => <option key={x.id} value={x.id}>{x.name}{x.area ? ` · ${x.area}` : ''}{type === 'garage_check' && x.check_price ? ` · ${birr(x.check_price)}` : ''}</option>)}</select>
      </Field>
      <Field label="When suits you? (optional)"><input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Saturday morning" /></Field>
      <p className="muted small">Price: about {birr(price)}, paid to the garage.</p>
      <Btn className="wide" disabled={busy || !g} onClick={send}>Book</Btn>
    </Sheet>
  );
}

function ReserveSheet({ open, onClose, l, onDone }) {
  const { me } = useApp();
  const [f, setF] = useState({ amount: '10000', method: 'Telebirr', reference: '' });
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { await api('requests', { method: 'POST', body: { type: 'reservation', listing_id: l.id, details: f } }); haptic(); toast('Sent. When the seller confirms the deposit, the car is reserved for you.'); onClose(); onDone(); } catch (e) { toast(errText(e)); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Reserve with a deposit">
      <p className="small">Pay a small deposit <b>straight to the seller</b> (Mekina360 never holds your money), then send the payment reference here. When the seller confirms, the car is reserved for you for {me.settings.reserve_hours} hours and you both get the handover checklist.</p>
      <div className="notice warn small">Agree with the seller that the deposit is refundable before you pay. Only pay someone you have spoken to.</div>
      <div className="two">
        <Field label="Deposit (birr)"><input inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="Paid with"><select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{['Telebirr', 'CBE Birr', 'Bank transfer', 'Chapa', 'Other'].map((m) => <option key={m}>{m}</option>)}</select></Field>
      </div>
      <Field label="Payment reference"><input maxLength={80} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder="Transaction number" /></Field>
      <Btn className="wide" disabled={busy || !f.reference} onClick={send}>Send to the seller</Btn>
    </Sheet>
  );
}

function CobrokerSheet({ open, onClose, l }) {
  const [split, setSplit] = useState('50');
  const [note, setNote] = useState('');
  const send = async () => {
    try { await api('requests', { method: 'POST', body: { type: 'cobroker', listing_id: l.id, details: { split_pct: split, note } } }); toast('Sent to the seller.'); onClose(); } catch (e) { toast(errText(e)); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Co-broker deal">
      <p className="small">You have a buyer for this car. Propose how you’ll split the commission. It’s recorded here so both sides can see what was agreed.</p>
      <Field label="Your share of the commission (%)"><input inputMode="numeric" maxLength={2} value={split} onChange={(e) => setSplit(e.target.value.replace(/\D/g, ''))} /></Field>
      <Field label="About the buyer (optional)"><input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <Btn className="wide" onClick={send}>Propose</Btn>
    </Sheet>
  );
}

// Paying: online with Chapa (if set up) or by transfer to one of the admin's accounts with a screenshot.
export function PaySheet({ open, onClose, purpose, listingId, requestId, amount, title }) {
  const { me } = useApp();
  const accounts = me.settings.pay_accounts || [];
  const [shot, setShot] = useState('');
  const [ref, setRef] = useState('');
  const [acct, setAcct] = useState(0);
  const [out, setOut] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(-1);
  const fileRef = useRef(null);
  const close = () => { setOut(null); setShot(''); setRef(''); onClose(); };
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try { setShot(await shrink(f, 1600)); } catch { toast('Could not read that image. Try another screenshot.'); }
  };
  const copy = async (i, text) => {
    try { await navigator.clipboard.writeText(text); } catch { /* old browsers */ }
    setCopied(i); haptic(); setTimeout(() => setCopied(-1), 1500);
  };
  const send = async (online) => {
    setBusy(true);
    try {
      const a = accounts[acct];
      const body = { purpose, listing_id: listingId, request_id: requestId, ...(online ? {} : { receipt: shot, reference: ref, account: a ? `${a.bank} · ${a.number}` : '' }) };
      const r = await api('pay/start', { method: 'POST', body });
      if (r.checkout_url) { openLink(r.checkout_url); close(); } else { haptic(); setOut(r); }
    } catch (e) { toast(errText(e)); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={close} title={title}>
      {out ? (
        <div className="pay-done">
          <span className="empty-ic"><Icon n="clock" size={26} /></span>
          <b>{t('Waiting for confirmation')}</b>
          <p className="small">{getLang() === 'am' ? `የ${birr(out.amount)} ክፍያዎ ደርሶናል። አረጋግጠን በTelegram መልዕክት እንልክልዎታለን።` : `We received your payment of ${birr(out.amount)}. We’ll check it and send you a message on Telegram.`}</p>
          <Btn kind="ghost" className="wide" onClick={close}>OK</Btn>
        </div>
      ) : (
        <>
          <p className="big">{birr(amount)}</p>
          {me.settings.chapa && (
            <>
              <Btn className="wide" icon="card" disabled={busy} onClick={() => send(true)}>{t('Pay online')}</Btn>
              <p className="muted small center">Telebirr, CBE Birr {getLang() === 'am' ? 'ወይም ካርድ' : 'or card'} · Chapa</p>
              <div className="or"><span>{getLang() === 'am' ? 'ወይም በባንክ ዝውውር' : 'or pay by transfer'}</span></div>
            </>
          )}
          <p className="small">{getLang() === 'am' ? 'ገንዘቡን ከታች ወዳለው አካውንት ይላኩ፣ ከዚያ የክፍያውን ስክሪንሾት ይጫኑ። አረጋግጠን እናሳውቅዎታለን።' : me.settings.pay_instructions}</p>
          {accounts.length > 0 ? (
            <div className="pay-accounts" role="radiogroup" aria-label={t('Our accounts')}>
              {accounts.map((a, i) => (
                <div key={i} className={`pay-account ${acct === i ? 'on' : ''}`} role="radio" aria-checked={acct === i} tabIndex={0} onClick={() => setAcct(i)} onKeyDown={(e) => e.key === 'Enter' && setAcct(i)}>
                  <div className="grow">
                    <b>{a.bank}</b>
                    <div className="pay-number">{a.number}</div>
                    <div className="muted small">{a.holder}{a.note ? ` · ${a.note}` : ''}</div>
                  </div>
                  <Btn size="sm" kind="ghost" icon={copied === i ? 'check' : 'copy'} onClick={(e) => { e.stopPropagation(); setAcct(i); copy(i, a.number); }}>{copied === i ? 'Copied' : 'Copy'}</Btn>
                </div>
              ))}
            </div>
          ) : <div className="notice warn small">{getLang() === 'am' ? 'የክፍያ አካውንት ገና አልተጨመረም። እባክዎ ድጋፍ ያግኙ።' : 'No payment account has been added yet. Please contact support.'}</div>}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
          {shot ? (
            <div className="receipt-preview">
              <img src={shot} alt="Payment screenshot" />
              <Btn size="sm" kind="ghost" icon="image" onClick={() => fileRef.current?.click()}>{t('Change screenshot')}</Btn>
            </div>
          ) : (
            <button className="receipt-drop" onClick={() => fileRef.current?.click()} disabled={!accounts.length}>
              <Icon n="image" size={26} />
              <b>{t('Upload payment screenshot')}</b>
              <span className="muted small">{getLang() === 'am' ? 'የTelebirr ወይም የባንክ መልዕክቱ ስክሪንሾት' : 'The Telebirr or bank confirmation screen'}</span>
            </button>
          )}
          <Field label="Reference number (optional)"><input maxLength={80} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. FT24…" /></Field>
          <Btn className="wide" icon="send" disabled={busy || !shot} onClick={() => send(false)}>{busy ? '…' : t('Send for confirmation')}</Btn>
        </>
      )}
    </Sheet>
  );
}

const PAY_LABEL = { pro: 'Broker Pro · 30 days', pro3: 'Broker Pro · 90 days', boost: 'Featured listing', service: 'Service' };
export function MyPayments() {
  const [rows, setRows] = useState(null);
  useEffect(() => { api('payments/mine').then(setRows).catch(() => setRows([])); }, []);
  const chip = { paid: ['approved', 'Payment confirmed'], pending: ['pending', 'Waiting for confirmation'], rejected: ['rejected', 'Payment not confirmed'], cancelled: ['removed', 'Cancelled'], failed: ['removed', 'Cancelled'] };
  return (
    <div className="page">
      <h1 className="page-title"><Icon n="receipt" size={22} /> {t('My payments')}</h1>
      {!rows ? <Loader /> : rows.length === 0 ? <Empty icon="receipt" title={getLang() === 'am' ? 'እስካሁን ክፍያ የለም' : 'No payments yet'} /> : (
        <div className="list">{rows.map((p) => (
          <div key={p.id} className="block req">
            <div className="grow"><b>{PAY_LABEL[p.purpose] || p.purpose}</b> · {birr(p.amount)}
              <div className="small muted">{dateTime(p.created_at)}{p.account ? ` · ${p.account}` : ''}</div>
              {p.status === 'rejected' && p.note && <div className="small notice warn">{p.note}</div>}
            </div>
            <StatusChip s={(chip[p.status] || ['', p.status])[0]} label={(chip[p.status] || ['', p.status])[1]} />
          </div>
        ))}</div>
      )}
    </div>
  );
}

function ChargingFit({ l }) {
  const { me, nav } = useApp();
  const on = useFeature();
  const kwh = estimateKwh(l);
  if (!kwh) return null;
  const home = chargeHours(kwh, 2.3), wall = chargeHours(kwh, 7);
  return (
    <section className="block">
      <h2><Icon n="bolt" size={16} /> Charging at home</h2>
      <div className="kpis">
        <div><b>{home} h</b><span>normal socket (2.3 kW)</span></div>
        <div><b>{wall} h</b><span>wall charger (7 kW, three-phase)</span></div>
      </div>
      <ul className="small checklist">
        <li>Is your meter single-phase or three-phase? Single-phase meters can trip when you charge overnight.</li>
        <li>Do you have parking with a socket you can use every night?</li>
        <li>Power cuts: know your nearest public charger.</li>
      </ul>
      <p className="muted small">{l.battery_kwh ? `${l.battery_kwh} kWh battery.` : `Estimated ${kwh} kWh from the range.`} Times are 10% → full, roughly.</p>
      <div className="btn-row">
        {(on('charger_status') || on('ev_trip_check')) && <Btn size="sm" kind="ghost" icon="map" onClick={() => nav.push({ s: 'chargers' })}>Public chargers</Btn>}
        {on('charger_install') && <Btn size="sm" kind="ghost" icon="wrench" onClick={() => nav.push({ s: 'reqform', type: 'charger_install', listingId: l.id })}>Get a home charger</Btn>}
      </div>
      {me.settings.installers && <p className="muted small">Partners: {me.settings.installers}</p>}
    </section>
  );
}

function TripCheck({ l }) {
  const [chargers, setChargers] = useState([]);
  const [place, setPlace] = useState('Adama');
  useEffect(() => { api('chargers').then(setChargers).catch(() => {}); }, []);
  if (!l.range_km) return null;
  const cities = [...new Set(chargers.filter((c) => c.status !== 'down').map((c) => String(c.city).toLowerCase()))];
  const d = DESTINATIONS.find((x) => x[0] === place);
  const t = tripCheck(l.range_km, d[1], d[0], cities);
  return (
    <section className="block">
      <h2><Icon n="road" size={16} /> Trip check</h2>
      <p className="muted small">Usable range about {usableRange(l.range_km)} km (80% of {l.range_km} km, for AC and hills).</p>
      <Field label="Going from Addis to">
        <select value={place} onChange={(e) => setPlace(e.target.value)}>{DESTINATIONS.map(([n, k]) => <option key={n} value={n}>{n} · {k} km</option>)}</select>
      </Field>
      {t.ok ? <div className="notice ok"><Icon n="check" size={16} /> {t.round ? `${place} and back on one charge.` : `Reachable. Charge in ${place} before you come back.`}</div>
        : <div className="warn-box"><Icon n="flag" size={16} /><span>{place} ({d[1]} km) is out of range on one charge{t.charge ? '' : ', and there’s no charger listed there'}. Bookings for this trip are blocked.</span></div>}
    </section>
  );
}

function DriverWeekly({ l }) {
  const { me } = useApp();
  const [kmDay, setKmDay] = useState('150');
  const w = weeklyEnergy(kmDay, me.settings);
  const week = l.rent_weekly || l.price * 7;
  return (
    <section className="block">
      <h2><Icon n="road" size={16} /> For ride-hailing drivers</h2>
      <p className="small">Weekly rent: <b>{birr(week)}</b>{l.rent_to_own && l.own_months ? ` · rent to own in ${l.own_months} months${l.own_price ? ` (total ${birr(l.own_price)})` : ''}` : ''}</p>
      {isEV(l) && (
        <>
          <Field label="Km you drive a day"><input inputMode="numeric" maxLength={3} value={kmDay} onChange={(e) => setKmDay(e.target.value.replace(/\D/g, ''))} /></Field>
          <div className="kpis">
            <div><b>{birr(w.petrol)}</b><span>petrol a week</span></div>
            <div><b>{birr(w.ev)}</b><span>home charging a week</span></div>
            <div><b className="ok">{birr(w.saving)}</b><span>you save</span></div>
          </div>
          <p className="muted small">6 days a week; petrol car 7 L/100 km, EV 15 kWh/100 km, at today’s prices in the calculator.</p>
        </>
      )}
    </section>
  );
}

// ---------- screens ----------
export function Chargers() {
  const { guest, askLogin } = useApp();
  const on = useFeature();
  const [items, setItems] = useState(null);
  const load = () => api('chargers').then(setItems).catch((e) => { toast(errText(e)); setItems([]); });
  useEffect(() => { load(); }, []);
  const report = async (c, status) => {
    if (guest) return askLogin('');
    try { await api(`chargers/${c.id}/report`, { method: 'POST', body: { status } }); haptic(); load(); } catch (e) { toast(errText(e)); }
  };
  return (
    <div className="page">
      <h1 className="page-title"><Icon n="bolt" size={22} /> Public chargers</h1>
      <p className="muted">Reports from drivers in the last 3 hours. Tap to tell others how it is right now. In the bot: /chargers.</p>
      {!items ? <Loader /> : items.length === 0 ? <Empty icon="bolt" title="No chargers listed yet" /> : (
        <div className="list">
          {items.map((c) => {
            const st = CHARGER_STATUS.find((x) => x[0] === c.status);
            return (
              <section key={c.id} className="block garage">
                <h3>{c.name}</h3>
                <span className="muted small">{[c.area, c.city].filter(Boolean).join(', ')}{c.power_kw ? ` · ${c.power_kw} kW` : ''}{c.plugs ? ` · ${c.plugs}` : ''}</span>
                <div className="tags">{st ? <Badge tone={st[2]}>{st[1]} · {new Date(c.reported_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</Badge> : <Badge>No recent reports</Badge>}{c.operator && <Badge>{c.operator}</Badge>}</div>
                {c.note && <span className="small">{c.note}</span>}
                <div className="btn-row">
                  {on('charger_status') && CHARGER_STATUS.map(([k, label]) => <Btn key={k} size="sm" kind="ghost" onClick={() => report(c, k)}>{label}</Btn>)}
                  {c.map_url && <Btn size="sm" kind="ghost" icon="map" onClick={() => openLink(c.map_url)}>Map</Btn>}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Forms for team-handled requests.
const FORMS = {
  want: { title: 'Tell brokers what you want', icon: 'search', intro: 'Your request goes privately to verified brokers. They propose cars; you pick one and get their contact. Your number is not shared until then.',
    fields: [['make', 'Make', 'Toyota'], ['model', 'Model', 'Vitz'], ['year_min', 'Year from', '2012', 'num'], ['year_max', 'Year to', '2016', 'num'], ['max_price', 'Max price (birr)', '1,500,000', 'num'], ['note', 'Anything else', 'e.g. automatic, duty paid, white', 'long']] },
  diaspora: { title: 'Diaspora package', icon: 'plane', intro: 'Coming home? One price for your car, driver and airport pickup. The team replies on Telegram with a quote.',
    fields: [['package', 'Package', '', 'package'], ['arrival', 'Arrival date', '', 'date'], ['flight', 'Flight number (optional)', 'ET 501'], ['days', 'Days', '14', 'num'], ['people', 'People', '4', 'num'], ['trips', 'Regional trips (optional)', 'e.g. Lalibela, Bahir Dar'], ['note', 'Notes', 'Who to contact in Addis, child seats…', 'long']] },
  convoy: { title: 'Wedding convoy', icon: 'star', intro: 'Matched cars from several owners in one booking. The team finds the cars, each owner confirms, and you get one price.',
    fields: [['date', 'Wedding date', '', 'date'], ['cars', 'Number of cars', '6', 'num'], ['color', 'Colour', 'White'], ['lead', 'Lead car', 'e.g. SUV, limousine'], ['decoration', 'Flower decoration', '', 'yesno'], ['route', 'Route and times', 'Church 9:00 → photos → hall 13:00', 'long'], ['budget', 'Budget (birr, optional)', '', 'num']] },
  lease: { title: 'Monthly leasing', icon: 'car', intro: 'For NGOs, embassies and companies. Procurement-ready owners, VAT receipts and monthly invoices. The team sends a proposal you can print.',
    fields: [['org', 'Organisation', 'Name of your organisation'], ['vehicles', 'Vehicles needed', 'e.g. 3 Land Cruisers with drivers'], ['months', 'Months', '6', 'num'], ['regions', 'Where they will travel', 'e.g. Addis and Amhara region'], ['start', 'Start date', '', 'date'], ['note', 'Requirements', 'Insurance, VAT receipt, driver hours…', 'long']] },
  paperwork: { title: 'Paperwork runner', icon: 'book', intro: 'A runner goes with the buyer and seller through the document authentication and transport office steps for the ownership transfer.',
    fields: [['when', 'When', 'e.g. next Tuesday'], ['note', 'Notes', '', 'long']] },
  insurance: { title: 'Insurance quote', icon: 'shield', intro: 'Get a comprehensive insurance quote for the car you are buying or renting out.',
    fields: [['cover', 'Cover', 'Comprehensive'], ['note', 'Notes', '', 'long']] },
  charger_install: { title: 'Home charger', icon: 'bolt', intro: 'A partner electrician checks your meter and installs a wall charger or arranges a three-phase upgrade.',
    fields: [['area', 'Area', 'e.g. Bole, CMC'], ['meter', 'Your meter', '', 'meter'], ['note', 'Notes', 'Parking, distance to the socket…', 'long']] },
};
export function RequestForm({ type, listingId }) {
  const { me, nav } = useApp();
  const F = FORMS[type];
  const [f, setF] = useState({});
  const [busy, setBusy] = useState(false);
  const pk = me.settings.diaspora_packages || [];
  if (!F) return null;
  const send = async () => {
    setBusy(true);
    try { await api('requests', { method: 'POST', body: { type, listing_id: listingId, details: f } }); haptic(); toast(type === 'want' ? 'Sent to verified brokers. Their proposals appear in My requests.' : 'Sent. The team will reply on Telegram.'); nav.replace({ s: 'requests' }); } catch (e) { toast(errText(e)); }
    setBusy(false);
  };
  return (
    <div className="page">
      <h1 className="page-title"><Icon n={F.icon} size={22} /> {F.title}</h1>
      <p className="muted">{F.intro}</p>
      {type === 'diaspora' && pk.map((p) => <section key={p.name} className={`block pick ${f.package === p.name ? 'on' : ''}`} role="button" onClick={() => setF({ ...f, package: p.name, days: f.days || String(p.days || '') })}><h3>{p.name}</h3><span className="small">{p.includes}</span><span className="muted small">{p.days ? `${p.days} days` : ''}{p.price ? ` · ${birr(p.price)}` : ' · price on request'}</span></section>)}
      {F.fields.map(([k, label, ph, kind]) => {
        if (kind === 'package') return null;
        const v = f[k] ?? '';
        const set = (val) => setF({ ...f, [k]: val });
        if (kind === 'long') return <Field key={k} label={label}><textarea rows={3} maxLength={500} value={v} placeholder={ph} onChange={(e) => set(e.target.value)} /></Field>;
        if (kind === 'yesno') return <Toggle key={k} label={label} checked={!!v} onChange={set} />;
        if (kind === 'meter') return <Field key={k} label={label}><Seg value={v} onChange={set} options={[['single', 'Single-phase'], ['three', 'Three-phase'], ['unknown', 'Not sure']]} /></Field>;
        return <Field key={k} label={label}><input type={kind === 'date' ? 'date' : 'text'} inputMode={kind === 'num' ? 'numeric' : undefined} maxLength={120} value={v} placeholder={ph} onChange={(e) => set(kind === 'num' ? e.target.value.replace(/\D/g, '') : e.target.value)} /></Field>;
      })}
      {type === 'insurance' && me.settings.insurers && <p className="muted small">Partners: {me.settings.insurers}</p>}
      <Btn className="wide" disabled={busy || (type === 'want' && !f.make)} onClick={send}>Send</Btn>
    </div>
  );
}

export function Requests() {
  const { me, nav } = useApp();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('mine');
  useEffect(() => { api('requests/mine').then(setData).catch((e) => { toast(errText(e)); setData({ mine: [], incoming: [], garage: [], wants: [] }); }); }, []);
  const tabs = [['mine', 'Mine'], ['incoming', 'For me'], ...(me.user.garage_id ? [['garage', 'Garage']] : []), ...(me.user.delala_verified ? [['wants', 'Buyer requests']] : [])];
  const rows = data?.[tab] || [];
  return (
    <div className="page">
      <h1 className="page-title"><Icon n="list" size={22} /> My requests</h1>
      {tabs.length > 1 && <Seg value={tab} onChange={setTab} options={tabs} />}
      {!data ? <Loader /> : rows.length === 0 ? <Empty icon="list" title="Nothing here yet" /> : (
        <div className="list">
          {rows.map((r) => (
            <button key={r.id} className="block req" onClick={() => nav.push({ s: 'request', id: r.id })}>
              <div className="grow"><b>{r.label}</b> <span className="muted small">#{r.id} · {dateTime(r.created_at)}</span>
                <div className="small">{r.listing ? listingName(r.listing) : summary(r)}</div></div>
              <StatusChip s={r.status} label={statusLabel(r.status)} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
const summary = (r) => {
  const d = r.details || {};
  return ({ want: [d.make, d.model, d.year_min, d.max_price && `≤ ${num(d.max_price)}`], convoy: [d.date, d.cars && `${d.cars} cars`, d.color], lease: [d.org, d.vehicles], diaspora: [d.package, d.arrival] }[r.type] || [d.note]).filter(Boolean).join(' · ');
};

export function RequestDetail({ id }) {
  const { me, nav } = useApp();
  const [r, setR] = useState(null);
  const [f, setF] = useState({});
  const [print, setPrint] = useState('');
  const [pay, setPay] = useState(false);
  const load = () => api(`requests/${id}`).then(setR).catch((e) => { toast(errText(e)); nav.pop(); });
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (body, msg) => { try { await api(`requests/${id}/action`, { method: 'POST', body }); haptic(); if (msg) toast(msg); load(); } catch (e) { toast(errText(e)); } };
  const [mine, setMine] = useState(null);
  useEffect(() => { if (r?.type === 'want' && r.user_id !== me.user.id) api('my/listings').then((x) => setMine(x.filter((l) => l.status === 'approved'))).catch(() => setMine([])); }, [r?.type]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return <div className="page"><Loader /></div>;
  if (print === 'agreement') return <Agreement r={r} onBack={() => setPrint('')} />;
  if (print === 'proposal') return <Proposal r={r} onBack={() => setPrint('')} />;
  const asker = r.user_id === me.user.id;
  const target = r.target_id === me.user.id;
  const staff = me.user.garage_id && r.garage_id === me.user.garage_id;
  const d = r.details || {};
  const res = r.result || {};
  const openListing = (lid) => nav.push({ s: 'listing', id: lid });
  return (
    <div className="page">
      <h1 className="page-title">{r.label} <StatusChip s={r.status} label={statusLabel(r.status)} /></h1>
      <p className="muted small">#{r.id} · {dateTime(r.created_at)}{r.user && !asker ? ` · from ${r.user.name}` : ''}</p>
      {asker && Number(d.price) > 0 && !['cancelled', 'closed'].includes(r.status) && (d.paid
        ? <div className="notice ok small"><Icon n="check" size={16} /> {t('Payment confirmed')} · {birr(d.price)}</div>
        : <div className="notice"><Icon n="card" size={16} /><span className="grow">{birr(d.price)}</span><Btn size="sm" icon="card" onClick={() => setPay(true)}>Pay now</Btn></div>)}
      <PaySheet open={pay} onClose={() => { setPay(false); load(); }} purpose="service" requestId={r.id} amount={d.price} title={r.label} />
      {r.listing && <button className="link-row" onClick={() => openListing(r.listing.id)}><Icon n="car" size={16} /><span className="grow">{listingName(r.listing)} · {birr(r.listing.price)}</span><Icon n="chevron" size={16} /></button>}
      {r.garage && <p className="small"><Icon n="wrench" size={14} /> {r.garage.name}{r.garage.phone ? ` · ${r.garage.phone}` : ''}</p>}
      <section className="block"><dl className="req-kv">{Object.entries(d).filter(([, v]) => v !== '' && v !== null).map(([k, v]) => <div key={k}><dt>{k.replace(/_/g, ' ')}</dt><dd>{typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)}</dd></div>)}</dl></section>
      {r.contact && (
        <section className="block"><h2>Contact</h2><p>{r.contact.name}{r.contact.phone ? ` · ${r.contact.phone}` : ''}</p>
          <div className="btn-row">{r.contact.username && <Btn size="sm" icon="chat" onClick={() => openTg(`https://t.me/${r.contact.username}`)}>{t('Message')}</Btn>}{r.contact.phone && <a className="btn ghost sm" href={`tel:${r.contact.phone}`}><Icon n="phone" size={16} />{t('Call')}</a>}</div></section>
      )}
      {res.admin_note && <div className="notice"><Icon n="chat" size={16} /> {res.admin_note}</div>}

      {r.type === 'reservation' && target && r.status === 'new' && (
        <div className="btn-row"><Btn icon="check" onClick={() => act({ action: 'accept' }, 'Confirmed. The car is reserved.')}>I received the deposit</Btn><Btn kind="ghost" onClick={() => act({ action: 'decline' })}>{t('Decline')}</Btn></div>
      )}
      {r.type === 'reservation' && r.status === 'accepted' && <Handover r={r} onPrint={() => setPrint('agreement')} />}
      {r.type === 'cobroker' && target && r.status === 'new' && (
        <div className="btn-row"><Btn icon="check" onClick={() => act({ action: 'accept' })}>Accept {100 - d.split_pct}% for me / {d.split_pct}% for them</Btn><Btn kind="ghost" onClick={() => act({ action: 'decline' })}>{t('Decline')}</Btn></div>
      )}
      {['battery_check', 'garage_check'].includes(r.type) && r.status === 'done' && res.checked_at && (
        <section className="block"><h2>Result</h2>
          {res.soh && <p><b>{res.soh}%</b> battery health{res.cells_mv ? ` · ${res.cells_mv} mV cell spread` : ''}{res.fast_charges != null ? ` · ${res.fast_charges} fast charges` : ''}</p>}
          {res.score && <Badge tone={res.score >= 4 ? 'ok' : 'warn'}>{res.score}/5</Badge>}
          {res.notes && <p className="small pre">{res.notes}</p>}
          {res.photo && <img className="res-photo" src={res.photo} alt="" />}
          {r.type === 'garage_check' && asker && !r.shared && <Btn size="sm" kind="ghost" icon="share" onClick={() => act({ action: 'share' }, 'Shared with the seller.')}>Share with the seller</Btn>}
          {r.type === 'garage_check' && target && r.shared && <Toggle label="Show this report on my listing" checked={!!res.published} onChange={(on) => act({ action: 'publish', on })} />}
        </section>
      )}
      {['battery_check', 'garage_check'].includes(r.type) && (staff || me.user.is_admin) && r.status !== 'done' && (
        <section className="block"><h2>Enter the result</h2>
          {r.type === 'battery_check' ? (
            <div className="two">
              <Field label="Battery health (%)"><input inputMode="numeric" maxLength={3} value={f.soh || ''} onChange={(e) => setF({ ...f, soh: e.target.value })} /></Field>
              <Field label="Cell spread (mV)"><input inputMode="numeric" maxLength={4} value={f.cells_mv || ''} onChange={(e) => setF({ ...f, cells_mv: e.target.value })} /></Field>
              <Field label="Fast charges"><input inputMode="numeric" maxLength={6} value={f.fast_charges || ''} onChange={(e) => setF({ ...f, fast_charges: e.target.value })} /></Field>
            </div>
          ) : <Field label="Overall (1–5)"><Seg value={String(f.score || '')} onChange={(score) => setF({ ...f, score })} options={['1', '2', '3', '4', '5'].map((x) => [x, x])} /></Field>}
          <Field label="Notes"><textarea rows={4} maxLength={1500} value={f.notes || ''} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          <PhotoField label={r.type === 'battery_check' ? 'Photo of the reader with the code' : 'Photo (optional)'} value={f.photo} onChange={(photo) => setF({ ...f, photo })} camera />
          <Btn className="wide" onClick={() => act({ action: 'result', ...f }, 'Saved.')}>Save result</Btn>
          {r.listing && <PartsRate l={r.listing} />}
        </section>
      )}
      {r.type === 'want' && asker && (
        <section className="block"><h2>Proposals</h2>
          {(res.proposals || []).length === 0 ? <p className="muted small">No proposals yet. Brokers were told; you’ll get a message.</p> : res.proposals.map((p, i) => (
            <div key={i} className={`prop ${res.picked === i ? 'on' : ''}`}>
              <button className="link-row" onClick={() => openListing(p.listing_id)}><Icon n="car" size={16} /><span className="grow">{p.broker}: listing #{p.listing_id}{p.note ? ` · ${p.note}` : ''}</span><Icon n="chevron" size={16} /></button>
              {r.status === 'new' && <Btn size="sm" onClick={() => act({ action: 'pick', index: i }, 'Done. You can now contact the broker.')}>Pick this one</Btn>}
            </div>
          ))}
        </section>
      )}
      {r.type === 'want' && !asker && r.status === 'new' && (
        <section className="block"><h2>Propose one of your cars</h2>
          {!mine ? <Loader /> : mine.length === 0 ? <p className="muted small">You have no live listings.</p> : (
            <>
              <Field label="Car"><select value={f.listing_id || ''} onChange={(e) => setF({ ...f, listing_id: e.target.value })}><option value="">{t('Choose')}</option>{mine.map((l) => <option key={l.id} value={l.id}>{l.title} · {birr(l.price)}</option>)}</select></Field>
              <Field label="Note"><input maxLength={300} value={f.note || ''} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
              <Btn disabled={!f.listing_id} onClick={() => act({ action: 'propose', listing_id: f.listing_id, note: f.note }, 'Sent to the buyer.')}>Propose</Btn>
            </>
          )}
        </section>
      )}
      {r.type === 'convoy' && (res.cars || []).length > 0 && (
        <section className="block"><h2>Cars {res.total ? `· ${birr(res.total)}` : ''}</h2>
          {res.cars.map((c) => (
            <div key={c.listing_id} className="link-row static"><span className="grow">{c.title} · {birr(c.price)}</span><StatusChip s={c.status === 'asked' ? 'new' : c.status} label={c.status === 'asked' ? 'Asked' : undefined} />
              {c.owner_id === me.user.id && c.status === 'asked' && <><Btn size="sm" onClick={() => act({ action: 'car', listing_id: c.listing_id, answer: 'yes' })}>Yes</Btn><Btn size="sm" kind="ghost" onClick={() => act({ action: 'car', listing_id: c.listing_id, answer: 'no' })}>No</Btn></>}
            </div>
          ))}
        </section>
      )}
      {r.type === 'lease' && (res.items || []).length > 0 && <Btn icon="download" onClick={() => setPrint('proposal')}>View and print the proposal</Btn>}
      {asker && ['new', 'accepted', 'in_progress'].includes(r.status) && <Btn kind="ghost" onClick={async () => { if (await confirmBox('Cancel this request?')) act({ action: 'cancel' }, 'Cancelled.'); }}>Cancel request</Btn>}
    </div>
  );
}

function PartsRate({ l }) {
  const [score, setScore] = useState('');
  return (
    <div className="parts-rate"><span className="small">Parts for {l.brand} {l.model}: how easy to get?</span>
      <Seg value={score} onChange={async (v) => { setScore(v); try { await api('parts-score', { method: 'POST', body: { make: l.brand, model: l.model, score: v } }); toast('Thanks, saved.'); } catch (e) { toast(errText(e)); } }} options={['1', '2', '3', '4', '5'].map((x) => [x, x])} /></div>
  );
}

function Handover({ r, onPrint }) {
  const { me, nav } = useApp();
  const on = useFeature();
  const steps = ['Meet at the buyer’s bank branch in the morning.', 'Check the car again: chassis number on the car matches the libre.', 'The buyer pays the balance by CPO or bank transfer (the deposit counts toward the price).', 'Both sign the sale agreement (print it below, two copies).', 'Go together to the document authentication office to authenticate the agreement.', 'Go to the transport office to transfer the libre to the buyer.', 'Seller marks the car as sold in Mekina360.'];
  return (
    <section className="block"><h2><Icon n="check" size={16} /> Handover checklist</h2>
      <ol className="small checklist">{steps.map((x) => <li key={x}>{x}</li>)}</ol>
      <div className="btn-row">
        <Btn size="sm" icon="download" onClick={onPrint}>Sale agreement</Btn>
        {on('paperwork_runner') && <Btn size="sm" kind="ghost" icon="book" onClick={() => nav.push({ s: 'reqform', type: 'paperwork', listingId: r.listing_id })}>Paperwork runner · {birr(me.settings.price_paperwork)}</Btn>}
        {on('insurance_referral') && <Btn size="sm" kind="ghost" icon="shield" onClick={() => nav.push({ s: 'reqform', type: 'insurance', listingId: r.listing_id })}>Insurance quote</Btn>}
      </div>
    </section>
  );
}

// Printable sale agreement in Amharic and English, filled from the reservation.
function Agreement({ r, onBack }) {
  const l = r.listing || {};
  const blank = '____________________';
  const name = listingName(l);
  return (
    <div className="page printable">
      <div className="no-print btn-row"><Btn kind="ghost" icon="back" onClick={onBack}>{t('Back')}</Btn><Btn icon="download" onClick={() => window.print()}>Print</Btn></div>
      <h1>የተሽከርካሪ ሽያጭ ውል · Vehicle Sale Agreement</h1>
      <p>ቀን / Date: {new Date().toLocaleDateString('en-GB')}</p>
      <h3>ሻጭ / Seller</h3><p>ሙሉ ስም / Full name: {r.seller_name || blank} · መታወቂያ ቁ. / ID no.: {blank} · አድራሻ / Address: {blank}</p>
      <h3>ገዢ / Buyer</h3><p>ሙሉ ስም / Full name: {r.buyer_name || blank} · መታወቂያ ቁ. / ID no.: {blank} · አድራሻ / Address: {blank}</p>
      <h3>ተሽከርካሪ / Vehicle</h3>
      <p>{name} · የሻንሲ ቁ. / Chassis no.: {blank} · የሰሌዳ ቁ. / Plate no.: {blank} · የሞተር ቁ. / Engine no.: {blank} · ሊብሬ ቁ. / Libre no.: {blank}</p>
      <h3>ዋጋ / Price</h3>
      <p>ጠቅላላ ዋጋ / Total price: {blank} ብር / birr. ቀብድ / Deposit already paid: {num(r.details?.amount)} ብር / birr ({r.details?.method} {r.details?.reference}). ቀሪ / Balance: {blank} ብር / birr, paid by CPO / bank transfer on signing.</p>
      <h3>ሁኔታዎች / Terms</h3>
      <ol>
        <li>ሻጩ ተሽከርካሪው የራሱ መሆኑን፣ ዕዳ ወይም እገዳ እንደሌለበት ያረጋግጣል። / The seller confirms the vehicle is theirs and free of debts, liens and restrictions.</li>
        <li>ገዢው ተሽከርካሪውን አይቶ ባለበት ሁኔታ ተቀብሏል። / The buyer has inspected the vehicle and accepts it as it is.</li>
        <li>ሁለቱም ወገኖች ውሉን በሰነዶች ማረጋገጫ ለማስመዝገብ እና ስም ለማዛወር ይተባበራሉ። / Both parties will authenticate this agreement and complete the ownership transfer together.</li>
        <li>Mekina360 የዚህ ውል ተዋዋይ አይደለም። / Mekina360 is not a party to this agreement.</li>
      </ol>
      <div className="sign"><div>ሻጭ ፊርማ / Seller signature<br />{blank}</div><div>ገዢ ፊርማ / Buyer signature<br />{blank}</div></div>
      <div className="sign"><div>ምስክር 1 / Witness 1<br />{blank}</div><div>ምስክር 2 / Witness 2<br />{blank}</div></div>
      <p className="muted small no-print">A template to help you; check it with a lawyer or the authentication office if you’re unsure.</p>
    </div>
  );
}

function Proposal({ r, onBack }) {
  const res = r.result || {};
  const total = (res.items || []).reduce((t, x) => t + x.monthly, 0);
  return (
    <div className="page printable">
      <div className="no-print btn-row"><Btn kind="ghost" icon="back" onClick={onBack}>{t('Back')}</Btn><Btn icon="download" onClick={() => window.print()}>Print</Btn></div>
      <h1>Mekina360 · Leasing proposal #{r.id}</h1>
      <p>For: <b>{r.details?.org || r.user?.name}</b> · Date: {new Date().toLocaleDateString('en-GB')}{res.valid_until ? ` · Valid until ${res.valid_until}` : ''}</p>
      <p>Request: {r.details?.vehicles} · {r.details?.months} months · {r.details?.regions}</p>
      <table className="ptable"><thead><tr><th>Vehicle</th><th>{t('Driver')}</th><th>Monthly (birr)</th></tr></thead>
        <tbody>{(res.items || []).map((x) => <tr key={x.listing_id}><td>{x.title}</td><td>{x.driver ? 'Included' : '—'}</td><td>{num(x.monthly)}</td></tr>)}
          <tr><td colSpan={2}><b>Total a month</b></td><td><b>{num(total)}</b></td></tr></tbody></table>
      {res.terms && <p className="pre">{res.terms}</p>}
      <p className="small">Owners are verified businesses that issue VAT receipts. Prices exclude VAT unless stated.</p>
    </div>
  );
}

export function Delalas() {
  const { nav } = useApp();
  const [items, setItems] = useState(null);
  useEffect(() => { api('delalas').then(setItems).catch(() => setItems([])); }, []);
  return (
    <div className="page">
      <h1 className="page-title"><Icon n="shield" size={22} /> Verified brokers</h1>
      <p className="muted">Brokers checked by the Mekina360 team. Deals and response times come from activity on Mekina360.</p>
      {!items ? <Loader /> : items.length === 0 ? <Empty icon="user" title="No verified brokers yet" /> : (
        <div className="list">{items.map((u) => (
          <button key={u.id} className="block req" onClick={() => nav.push({ s: 'profile', id: u.id })}>
            <div className="grow"><b>{u.name}</b> {u.pro && <Badge tone="brass" icon="star">Pro</Badge>}
              <div className="small muted">{u.sold} sold · {u.live} live{u.response_rate != null ? ` · replies to ${u.response_rate}% of offers` : ''}{u.reply_hours != null ? ` in about ${u.reply_hours} h` : ''}</div></div>
            <Icon n="chevron" size={16} />
          </button>
        ))}</div>
      )}
    </div>
  );
}

export function Pro() {
  const { me } = useApp();
  const [open, setOpen] = useState('');
  const u = me.user;
  const s = me.settings;
  return (
    <div className="page">
      <h1 className="page-title"><Icon n="star" size={22} /> Broker Pro</h1>
      {u.pro ? <div className="notice ok"><Icon n="check" size={16} /> Pro until {String(u.pro_until).slice(0, 10)}.</div> : null}
      <section className="block">
        <ul className="checklist">
          <li>No daily listing limit</li>
          <li>Pro badge on your profile and in the broker directory</li>
          {s.features?.channel_bot !== false && <li>Channel Bot: your channel’s posts become listings, and you can post listings back to your channel{s.channel_bot_pro_only ? ' (Pro only)' : ''}</li>}
          {s.features?.buyer_requests !== false && <li>Buyer requests (once you are a Verified broker)</li>}
        </ul>
        <div className="plan-row">
          <button className="plan" onClick={() => setOpen('pro')}><span>30 {getLang() === 'am' ? 'ቀናት' : 'days'}</span><b>{birr(s.price_pro_month)}</b></button>
          {s.price_pro_3months > 0 && (
            <button className="plan best" onClick={() => setOpen('pro3')}><span>90 {getLang() === 'am' ? 'ቀናት' : 'days'}</span><b>{birr(s.price_pro_3months)}</b>
              {s.price_pro_month * 3 > s.price_pro_3months && <em>{getLang() === 'am' ? `${birr(s.price_pro_month * 3 - s.price_pro_3months)} ይቆጥቡ` : `Save ${birr(s.price_pro_month * 3 - s.price_pro_3months)}`}</em>}
            </button>
          )}
        </div>
      </section>
      <PaySheet open={!!open} onClose={() => setOpen('')} purpose={open} amount={open === 'pro3' ? s.price_pro_3months : s.price_pro_month} title={open === 'pro3' ? 'Broker Pro · 90 days' : 'Broker Pro · 30 days'} />
    </div>
  );
}

// A simple list of listings for a filter (drivers, procurement-ready, verified brokers).
export function ListScreen({ title, query, icon = 'car' }) {
  const { nav } = useApp();
  const [items, setItems] = useState(null);
  useEffect(() => { api(`listings?${qs({ ...query, sort: 'newest' })}`).then((r) => setItems(r.items)).catch(() => setItems([])); }, [JSON.stringify(query)]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="page">
      <h1 className="page-title"><Icon n={icon} size={22} /> {title}</h1>
      {!items ? <Loader /> : items.length === 0 ? <Empty icon={icon} title="Nothing listed yet" /> : (
        <div className="grid">{items.map((l) => <ListingCard key={l.id} l={l} onOpen={() => nav.push({ s: 'listing', id: l.id })} />)}</div>
      )}
    </div>
  );
}

// Shortcuts on the Buy and Rent tabs.
export function ServiceShortcuts({ rent }) {
  const { nav, guest, askLogin } = useApp();
  const on = useFeature();
  const go = (screen, login) => () => (login && guest ? askLogin('') : nav.push(screen));
  const items = rent ? [
    on('driver_weekly') && ['road', 'For ride-hailing drivers', go({ s: 'list', title: 'For ride-hailing drivers', query: { kind: 'rent', drivers: 1 }, icon: 'road' })],
    on('diaspora') && ['plane', 'Diaspora packages', go({ s: 'reqform', type: 'diaspora' }, true)],
    on('wedding_convoy') && ['star', 'Wedding convoy', go({ s: 'reqform', type: 'convoy' }, true)],
    on('ngo_leasing') && ['car', 'Monthly leasing for organisations', go({ s: 'reqform', type: 'lease' }, true)],
    on('ngo_leasing') && ['shield', 'Procurement-ready owners', go({ s: 'list', title: 'Procurement-ready owners', query: { kind: 'rent', business: 1 }, icon: 'shield' })],
    (on('charger_status') || on('ev_trip_check')) && ['bolt', 'Public chargers', go({ s: 'chargers' })],
  ] : [
    on('buyer_requests') && ['search', 'Tell brokers what you want', go({ s: 'reqform', type: 'want' }, true)],
    on('delala_program') && ['shield', 'Verified brokers', go({ s: 'delalas' })],
    (on('charger_status') || on('ev_trip_check')) && ['bolt', 'Public chargers', go({ s: 'chargers' })],
  ];
  const list = items.filter(Boolean);
  if (!list.length) return null;
  return (
    <div className="shortcuts" role="list">
      {list.map(([ic, label, fn]) => <button key={label} role="listitem" onClick={fn}><Icon n={ic} size={18} /><span>{t(label)}</span></button>)}
    </div>
  );
}

// Entries for the Me tab menu.
export function meLinks(me, nav, on) {
  const u = me.user;
  return [
    (on('safe_handover') || on('battery_passport') || on('garage_check') || on('buyer_requests') || on('wedding_convoy') || on('ngo_leasing') || on('diaspora') || u.garage_id) && ['list', u.garage_id ? 'My requests and garage checks' : 'My requests', () => nav.push({ s: 'requests' })],
    on('delala_pro') && ['star', u.pro ? 'Broker Pro (active)' : 'Broker Pro', () => nav.push({ s: 'pro' })],
    on('delala_program') && ['shield', 'Verified brokers', () => nav.push({ s: 'delalas' })],
    (on('charger_status') || on('ev_trip_check')) && ['bolt', 'Public chargers', () => nav.push({ s: 'chargers' })],
  ].filter(Boolean);
}
