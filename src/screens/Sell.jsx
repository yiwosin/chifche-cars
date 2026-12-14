import { t } from '../i18n.js';
import { useEffect, useRef, useState } from 'react';
import {
  api, qs, errText, toast, haptic, shrink, openTg, carName,
  TRANSMISSIONS, FUELS, DRIVES, DUTY, LIBRE, ACCIDENTS, SERVICE, BODY_TYPES, PHOTO_SHOTS, RENT_MODES, CHARGING,
  isPartsCategory, isTwoOrThreeWheeler, bodyForCategory, mileageCheck,
} from '../lib.js';
import { useApp, Icon, Btn, Field, Toggle, Seg } from '../ui.jsx';
import { SellExtras } from './Features.jsx';
import { GuideHint } from './Listing.jsx';

const digits = (v) => String(v ?? '').replace(/\D/g, '');
const money = (v) => (v ? Number(v).toLocaleString('en-US') : '');
const THIS_YEAR = new Date().getFullYear();

export default function Sell({ edit, prefill, onDone, kind: kindIn }) {
  const { me, nav, reloadMe } = useApp();
  const s = me.settings;
  const [kind, setKind] = useState(edit?.kind || kindIn || prefill?.kind || 'sale');
  const rent = kind === 'rent';
  const admin = me.user.is_admin && edit && edit.seller_id !== me.user.id;
  const pick = (k, d = '') => (edit?.[k] ?? prefill?.[k] ?? d);
  const num = (k) => (edit?.[k] !== null && edit?.[k] !== undefined ? String(edit[k]) : prefill?.[k] ? String(prefill[k]) : '');
  const [f, setF] = useState(() => {
    const category = pick('category', (edit?.kind || kindIn) === 'rent' ? s.rent_categories[0] : s.categories[0]);
    return {
      category,
      brand: pick('brand'), model: pick('model'),
      year: num('year'), mileage: num('mileage'),
      transmission: pick('transmission'), fuel: pick('fuel'),
      body_type: pick('body_type', bodyForCategory(category)), engine_size: pick('engine_size'), color: pick('color'),
      drive: pick('drive'), owners: edit?.owners !== null && edit?.owners !== undefined ? String(edit.owners) : '',
      plate_region: pick('plate_region'), duty: pick('duty'), libre: pick('libre'), accident: pick('accident'), service_history: pick('service_history'),
      city: pick('city', edit ? '' : 'Addis Ababa'), area: pick('area'),
      price: num('price'), negotiable: edit ? edit.negotiable !== false : true,
      rent_weekly: num('rent_weekly'), rent_monthly: num('rent_monthly'), rent_mode: pick('rent_mode', 'self'), driver_fee: num('driver_fee'),
      delivery: !!edit?.delivery, delivery_fee: num('delivery_fee'), airport: !!edit?.airport, min_days: num('min_days') || '1', deposit: num('deposit'), rent_terms: pick('rent_terms'),
      battery_health: num('battery_health'), range_km: num('range_km'), charging: pick('charging'), battery_warranty: pick('battery_warranty'),
      chassis: pick('chassis'), plate_no: pick('plate_no'), export_km: num('export_km'), export_doc: edit?.export_doc || '', libre_photo: edit?.libre_photo || '', proof_photo: edit?.proof_photo || '',
      battery_kwh: num('battery_kwh'), for_drivers: !!edit?.for_drivers, rent_to_own: !!edit?.rent_to_own, own_months: num('own_months'), own_price: num('own_price'),
      title: edit && edit.title !== carName(edit) ? edit.title : (prefill?.title || ''),
      descr: pick('descr'), video_url: pick('video_url'), show_phone: edit?.show_phone || false,
    };
  });
  const [photos, setPhotos] = useState(edit?.photos || []);
  const [busy, setBusy] = useState('');
  const [guide, setGuide] = useState(null);
  const fileRef = useRef();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const parts = !rent && isPartsCategory(f.category);
  const ev = f.fuel === 'electric';
  const lowKm = !rent && mileageCheck(f, s.low_km_per_year);
  const switchKind = (k) => {
    setKind(k);
    const cats = k === 'rent' ? s.rent_categories : s.categories;
    if (!cats.includes(f.category)) setF((x) => ({ ...x, category: cats[0], body_type: bodyForCategory(cats[0]) || x.body_type }));
  };
  const twoWheels = isTwoOrThreeWheeler(f.category);
  const minPhotos = parts ? 1 : s.min_photos;

  useEffect(() => {
    if (parts || rent || !f.brand.trim()) { setGuide(null); return undefined; }
    const t = setTimeout(() => api(`guide?${qs({ brand: f.brand, model: f.model, year: f.year, mileage: f.mileage, category: f.category })}`).then(setGuide).catch(() => {}), 500);
    return () => clearTimeout(t);
  }, [f.brand, f.model, f.year, f.mileage, f.category, parts, rent]);

  const setCategory = (category) => setF({ ...f, category, body_type: bodyForCategory(category) || f.body_type });

  const addPhotos = async (files) => {
    const room = s.max_photos - photos.length;
    const list = [...files].slice(0, room);
    if (!list.length) return toast(`You can add up to ${s.max_photos} photos.`);
    try { const out = await Promise.all(list.map((file) => shrink(file))); setPhotos((p) => [...p, ...out]); }
    catch { toast('Could not read one of those photos.'); }
  };
  const move = (i, d) => setPhotos((p) => { const a = [...p]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; });

  const submit = async () => {
    if (photos.length < minPhotos) return toast(parts ? 'Add at least one photo.' : `Add at least ${minPhotos} photos: front, back, sides, interior, the dashboard showing the mileage, and the engine.`);
    if (parts && f.title.trim().length < 3) return toast('Add a title, e.g. “Toyota Vitz alloy wheels, set of 4”.');
    if (!parts) {
      if (!f.brand.trim() || !f.model.trim()) return toast('Add the make and model.');
      if (!(Number(f.year) >= 1950 && Number(f.year) <= THIS_YEAR + 1)) return toast('Add the year, e.g. 2015.');
      if (!rent && f.mileage === '') return toast('Add the mileage in km, from the dashboard.');
      if (!twoWheels && !f.transmission) return toast('Choose the gearbox.');
      if (!f.fuel) return toast('Choose the fuel.');
    }
    if (!f.price) return toast(rent ? 'Add the daily price.' : 'Add a price.');
    if (rent && f.rent_mode === 'both' && !f.driver_fee) return toast('Add the extra daily price for a driver, or 0 if it’s included.');
    if (!me.user.username && !f.show_phone && !admin) return toast('You have no Telegram username, so turn on “Show my phone number” so buyers can reach you.');
    try {
      const urls = [];
      for (let i = 0; i < photos.length; i++) {
        setBusy(`Uploading photo ${i + 1} of ${photos.length}…`);
        urls.push(photos[i].startsWith('data:') ? (await api('upload', { method: 'POST', body: { data: photos[i] } })).url : photos[i]);
      }
      setBusy('Saving…');
      const body = { ...f, kind, photos: urls };
      if (edit) {
        await api(`listings/${edit.id}`, { method: 'PATCH', body });
        if (edit.status === 'draft') await api(`listings/${edit.id}/submit`, { method: 'POST' });
        haptic();
        toast(edit.status === 'draft' ? 'Sent for review. We’ll message you when it’s live.' : edit.status === 'rejected' && !admin ? 'Resubmitted for review.' : 'Changes saved.');
        nav.pop();
      } else {
        const r = await api('listings', { method: 'POST', body });
        haptic();
        toast(r.status === 'approved' ? 'Your listing is live.' : 'Sent for review. We’ll message you when it’s live.');
        reloadMe();
        if (onDone) onDone(r.id); else nav.pop();
      }
    } catch (e) { haptic('error'); toast(errText(e)); }
    setBusy('');
  };

  if (!me.user.has_phone && !edit) {
    return (
      <div className="page">
        <div className="gate-card">
          <span className="empty-ic"><Icon n="phone" size={26} /></span>
          <h2>{t('Verify your phone to sell')}</h2>
          <p className="muted">Share your number once with the Mekina360 bot. It ties listings to real people. Buyers only see it if you choose to show it.</p>
          <Btn icon="phone" onClick={() => openTg(`https://t.me/${me.bot}?start=phone`)}>Share number in the bot</Btn>
          <Btn kind="ghost" onClick={reloadMe}>{t('I’ve shared it')}</Btn>
        </div>
      </div>
    );
  }

  const opt = (k, list, anyLabel = 'Not sure') => (
    <select value={f[k]} onChange={set(k)}>
      <option value="">{anyLabel}</option>
      {list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
  const name = carName(f);

  return (
    <div className="page form">
      <h1 className="page-title">{t(edit ? 'Edit listing' : rent ? 'Rent out your car' : 'Sell your car')}</h1>
      {!edit && <Seg value={kind} onChange={switchKind} options={[['sale', 'Sell'], ['rent', 'Rent out']]} />}
      {!edit && !rent && (
        <button className="link-row" onClick={() => nav.push({ s: 'value' })}><Icon n="tag" size={16} />{t('Not sure what to ask? Get a free valuation')}</button>
      )}
      {edit?.status === 'rejected' && <div className="notice bad">Not approved: {edit.reject_reason}. Fix it and save to resubmit.</div>}

      <Field label={rent ? 'What kind of car?' : 'What are you selling?'}>
        <select value={f.category} onChange={(e) => setCategory(e.target.value)}>{(rent ? s.rent_categories : s.categories).map((c) => <option key={c}>{c}</option>)}</select>
      </Field>

      <Field label="Photos" hint={`${photos.length} of ${s.max_photos}. Minimum ${minPhotos}. The first photo is the cover. Photos get the Mekina360 watermark when uploaded.`}>
        {!parts && (
          <div className="shot-list" aria-label={t('Suggested photos')}>
            {PHOTO_SHOTS.map((shot, i) => <span key={shot} className={`shot ${photos.length > i ? 'done' : ''}`}>{i + 1}. {shot}</span>)}
          </div>
        )}
        <div className="photo-grid">
          {photos.map((p, i) => (
            <div key={p.slice(-40) + i} className="photo">
              <img src={p} alt={parts ? '' : PHOTO_SHOTS[i] || ''} />
              {i === 0 && <span className="cover">{t('Cover')}</span>}
              <div className="photo-tools">
                {i > 0 && <button onClick={() => move(i, -1)} aria-label="Move left"><Icon n="back" size={14} /></button>}
                <button onClick={() => setPhotos(photos.filter((_, j) => j !== i))} aria-label="Remove photo"><Icon n="x" size={14} /></button>
              </div>
            </div>
          ))}
          {photos.length < s.max_photos && (
            <button className="photo add" onClick={() => fileRef.current.click()}>
              <Icon n="camera" size={24} /><span>{!parts && photos.length < PHOTO_SHOTS.length ? PHOTO_SHOTS[photos.length] : 'Add'}</span>
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
      </Field>

      {parts ? (
        <Field label="Title"><input maxLength={80} value={f.title} onChange={set('title')} placeholder="e.g. Toyota Vitz alloy wheels, set of 4" /></Field>
      ) : (
        <>
          <h2 className="form-section">{t('The car')}</h2>
          <div className="two">
            <Field label="Make">
              <input list="sell-makes" maxLength={40} value={f.brand} onChange={set('brand')} placeholder="Toyota" />
              <datalist id="sell-makes">{(s.makes || []).map((m) => <option key={m} value={m} />)}</datalist>
            </Field>
            <Field label="Model"><input maxLength={60} value={f.model} onChange={set('model')} placeholder="Vitz" /></Field>
          </div>
          <div className="two">
            <Field label="Year"><input inputMode="numeric" maxLength={4} value={f.year} onChange={(e) => setF({ ...f, year: digits(e.target.value).slice(0, 4) })} placeholder="2015" /></Field>
            <Field label={rent ? 'Mileage (km, optional)' : 'Mileage (km)'}><input inputMode="numeric" value={money(f.mileage)} onChange={(e) => setF({ ...f, mileage: digits(e.target.value).slice(0, 7) })} placeholder="85,000" /></Field>
          </div>
          {lowKm && (
            <div className="warn-box"><Icon n="flag" size={16} />That’s about {lowKm.avg.toLocaleString('en-US')} km a year, which is low for a {lowKm.age}-year-old car. Buyers will ask for proof, so add service records or receipts to the description.</div>
          )}
          {!twoWheels && (
            <Field label="Gearbox"><Seg value={f.transmission} onChange={(transmission) => setF({ ...f, transmission })} options={TRANSMISSIONS} /></Field>
          )}
          <Field label="Fuel"><Seg value={f.fuel} onChange={(fuel) => setF({ ...f, fuel })} options={FUELS} /></Field>
          {ev && (
            <>
              <h2 className="form-section">{t('Battery')}</h2>
              <div className="two">
                <Field label="Battery health (%)" hint="From the car’s menu or a battery test"><input inputMode="numeric" maxLength={3} value={f.battery_health} onChange={(e) => setF({ ...f, battery_health: digits(e.target.value).slice(0, 3) })} placeholder="92" /></Field>
                <Field label="Real range (km)" hint="On a full charge, today"><input inputMode="numeric" maxLength={4} value={f.range_km} onChange={(e) => setF({ ...f, range_km: digits(e.target.value).slice(0, 4) })} placeholder="350" /></Field>
              </div>
              <div className="two">
                <Field label="Fast charging">{opt('charging', CHARGING, 'Choose')}</Field>
                <Field label="Battery warranty left"><input maxLength={60} value={f.battery_warranty} onChange={set('battery_warranty')} placeholder="e.g. 5 years or 100,000 km" /></Field>
              </div>
            </>
          )}
          <div className="two">
            <Field label="Body type">
              <select value={f.body_type} onChange={set('body_type')}>
                <option value="">{t('Choose')}</option>
                {BODY_TYPES.map((b) => <option key={b}>{b}</option>)}
              </select>
            </Field>
            <Field label="Engine size"><input maxLength={20} value={f.engine_size} onChange={set('engine_size')} placeholder={twoWheels ? '150cc' : '1.3L'} /></Field>
          </div>
          <div className="two">
            <Field label="Colour"><input maxLength={30} value={f.color} onChange={set('color')} placeholder="White" /></Field>
            {!twoWheels && <Field label="Drive">{opt('drive', DRIVES, 'Choose')}</Field>}
          </div>
          <div className="two">
            <Field label="Number of owners"><input inputMode="numeric" maxLength={2} value={f.owners} onChange={(e) => setF({ ...f, owners: digits(e.target.value).slice(0, 2) })} placeholder="1" /></Field>
            <Field label="Plate region">
              <select value={f.plate_region} onChange={set('plate_region')}>
                <option value="">{t('Choose')}</option>
                {(s.plate_regions || []).map((r) => <option key={r}>{r}</option>)}
              </select>
            </Field>
          </div>

          {!rent && <>
          <h2 className="form-section">{t('Papers and history')}</h2>
          <Field label="Customs duty" hint={f.duty === 'free' ? 'Duty-free cars can only be transferred under customs rules. Say so clearly in the description.' : undefined}>
            <Seg value={f.duty} onChange={(duty) => setF({ ...f, duty })} options={DUTY} />
          </Field>
          <Field label="Libre (ownership booklet)" hint="Is it available and in your name?">{opt('libre', LIBRE, 'Choose')}</Field>
          <div className="two">
            <Field label="Accident history">{opt('accident', ACCIDENTS, 'Choose')}</Field>
            <Field label="Service history">{opt('service_history', SERVICE, 'Choose')}</Field>
          </div>
          </>}
        </>
      )}

      {rent ? (
        <>
          <h2 className="form-section">{t('Rental prices')}</h2>
          <div className="three">
            <Field label="Per day"><input inputMode="numeric" value={money(f.price)} onChange={(e) => setF({ ...f, price: digits(e.target.value).slice(0, 9) })} placeholder="3,000" /></Field>
            <Field label="Per week"><input inputMode="numeric" value={money(f.rent_weekly)} onChange={(e) => setF({ ...f, rent_weekly: digits(e.target.value).slice(0, 9) })} placeholder={t('Optional')} /></Field>
            <Field label="Per month"><input inputMode="numeric" value={money(f.rent_monthly)} onChange={(e) => setF({ ...f, rent_monthly: digits(e.target.value).slice(0, 10) })} placeholder={t('Optional')} /></Field>
          </div>
          <Field label="Driver">{opt('rent_mode', RENT_MODES, 'Choose')}</Field>
          {f.rent_mode === 'both' && <Field label="Extra per day with a driver (birr)"><input inputMode="numeric" value={money(f.driver_fee)} onChange={(e) => setF({ ...f, driver_fee: digits(e.target.value).slice(0, 7) })} placeholder="1,000" /></Field>}
          {f.rent_mode === 'driver' && <p className="muted small">Your prices include the driver.</p>}
          <Toggle label="I can deliver the car" checked={f.delivery} onChange={(delivery) => setF({ ...f, delivery })} />
          {f.delivery && <Field label="Delivery fee (birr)" hint="0 if free"><input inputMode="numeric" value={money(f.delivery_fee)} onChange={(e) => setF({ ...f, delivery_fee: digits(e.target.value).slice(0, 7) })} placeholder="500" /></Field>}
          <Toggle label="Bole airport pickup" hint="Meet renters at the airport" checked={f.airport} onChange={(airport) => setF({ ...f, airport })} />
          <div className="two">
            <Field label="Minimum days"><input inputMode="numeric" maxLength={2} value={f.min_days} onChange={(e) => setF({ ...f, min_days: digits(e.target.value).slice(0, 2) })} /></Field>
            <Field label="Deposit (birr, optional)"><input inputMode="numeric" value={money(f.deposit)} onChange={(e) => setF({ ...f, deposit: digits(e.target.value).slice(0, 9) })} placeholder="10,000" /></Field>
          </div>
          <Field label="Rules for renters (optional)"><textarea rows={3} maxLength={500} value={f.rent_terms} onChange={set('rent_terms')} placeholder="e.g. Driving licence and ID needed. No trips outside Addis without asking. Return with a full tank." /></Field>
          <h2 className="form-section">{t('Location')}</h2>
        </>
      ) : (
        <>
          <h2 className="form-section">{t('Price and location')}</h2>
          <Field label="Price (birr)"><input inputMode="numeric" value={money(f.price)} onChange={(e) => setF({ ...f, price: digits(e.target.value).slice(0, 10) })} placeholder="1,850,000" /></Field>
          {!parts && <GuideHint guide={guide} price={Number(f.price) || 0} />}
          <Field label="Price type" hint={f.negotiable ? 'Buyers can send offers below your price. You accept, decline or counter.' : 'Buyers can only request it at your exact price. No haggling.'}>
            <Seg value={f.negotiable ? 'neg' : 'fixed'} onChange={(v) => setF({ ...f, negotiable: v === 'neg' })} options={[['neg', 'Negotiable'], ['fixed', 'Fixed price']]} />
          </Field>
        </>
      )}
      <div className="two">
        <Field label="City"><input maxLength={40} value={f.city} onChange={set('city')} placeholder="Addis Ababa" /></Field>
        <Field label="Area"><input maxLength={60} value={f.area} onChange={set('area')} placeholder="e.g. Bole, CMC" /></Field>
      </div>

      <h2 className="form-section">{t('Description')}</h2>
      {!parts && (
        <Field label="Title (optional)" hint={`Leave empty to use “${name || '2015 Toyota Vitz'}”. Or add a detail, e.g. “${name || '2015 Toyota Vitz'}, one owner, new tyres”.`}>
          <input maxLength={80} value={f.title} onChange={set('title')} placeholder={name} />
        </Field>
      )}
      <SellExtras f={f} setF={setF} rent={rent} vehicle={!parts} edit={edit} />
      <Field label="Description" hint={parts ? 'Which cars it fits, condition, what’s included.' : rent ? 'What the car is good for (city, field trips, weddings), its condition and anything included (fuel, insurance, decoration).' : 'Condition, recent service, tyres and battery, any faults or repairs, why you’re selling. Honest listings sell faster.'}>
        <textarea rows={5} maxLength={2000} value={f.descr} onChange={set('descr')} />
      </Field>
      <Field label="Video link (optional)" hint="A short walk-around or the engine running, on YouTube, TikTok or Telegram.">
        <input type="url" inputMode="url" value={f.video_url} onChange={set('video_url')} placeholder="https://" />
      </Field>
      <Toggle label="Show my phone number to buyers" hint={me.user.username ? 'Buyers can already message you on Telegram.' : 'Required, because you have no Telegram username.'} checked={f.show_phone} onChange={(show_phone) => setF({ ...f, show_phone })} />

      <div className="notice"><Icon n="shield" size={16} /> Every listing is reviewed before it appears in the app and the channel.</div>
      <Btn className="wide" disabled={!!busy} onClick={submit}>{busy || (edit ? 'Save changes' : 'Send for review')}</Btn>
    </div>
  );
}
