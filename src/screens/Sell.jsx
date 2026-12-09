import { useEffect, useRef, useState } from 'react';
import {
  api, qs, errText, toast, haptic, shrink, openTg, carName,
  TRANSMISSIONS, FUELS, DRIVES, DUTY, LIBRE, ACCIDENTS, SERVICE, BODY_TYPES, PHOTO_SHOTS,
  isPartsCategory, isTwoOrThreeWheeler, bodyForCategory,
} from '../lib.js';
import { useApp, Icon, Btn, Field, Toggle, Seg } from '../ui.jsx';
import { GuideHint } from './Listing.jsx';

const digits = (v) => String(v ?? '').replace(/\D/g, '');
const money = (v) => (v ? Number(v).toLocaleString('en-US') : '');
const THIS_YEAR = new Date().getFullYear();

export default function Sell({ edit, prefill, onDone }) {
  const { me, nav, reloadMe } = useApp();
  const s = me.settings;
  const admin = me.user.is_admin && edit && edit.seller_id !== me.user.id;
  const pick = (k, d = '') => (edit?.[k] ?? prefill?.[k] ?? d);
  const [f, setF] = useState(() => {
    const category = pick('category', s.categories[0]);
    return {
      category,
      brand: pick('brand'), model: pick('model'),
      year: edit?.year ? String(edit.year) : '', mileage: edit?.mileage !== null && edit?.mileage !== undefined ? String(edit.mileage) : '',
      transmission: pick('transmission'), fuel: pick('fuel'),
      body_type: pick('body_type', bodyForCategory(category)), engine_size: pick('engine_size'), color: pick('color'),
      drive: pick('drive'), owners: edit?.owners !== null && edit?.owners !== undefined ? String(edit.owners) : '',
      plate_region: pick('plate_region'), duty: pick('duty'), libre: pick('libre'), accident: pick('accident'), service_history: pick('service_history'),
      city: pick('city', edit ? '' : 'Addis Ababa'), area: pick('area'),
      price: edit ? String(edit.price) : '', negotiable: edit ? edit.negotiable !== false : true,
      title: edit && edit.title !== carName(edit) ? edit.title : (prefill?.title || ''),
      descr: pick('descr'), video_url: pick('video_url'), show_phone: edit?.show_phone || false,
    };
  });
  const [photos, setPhotos] = useState(edit?.photos || []);
  const [busy, setBusy] = useState('');
  const [guide, setGuide] = useState(null);
  const fileRef = useRef();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const parts = isPartsCategory(f.category);
  const twoWheels = isTwoOrThreeWheeler(f.category);
  const minPhotos = parts ? 1 : s.min_photos;

  useEffect(() => {
    if (parts || !f.brand.trim()) { setGuide(null); return undefined; }
    const t = setTimeout(() => api(`guide?${qs({ brand: f.brand, model: f.model, year: f.year, mileage: f.mileage, category: f.category })}`).then(setGuide).catch(() => {}), 500);
    return () => clearTimeout(t);
  }, [f.brand, f.model, f.year, f.mileage, f.category, parts]);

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
      if (f.mileage === '') return toast('Add the mileage in km, from the dashboard.');
      if (!twoWheels && !f.transmission) return toast('Choose the gearbox.');
      if (!f.fuel) return toast('Choose the fuel.');
    }
    if (!f.price) return toast('Add a price.');
    if (!me.user.username && !f.show_phone && !admin) return toast('You have no Telegram username, so turn on “Show my phone number” so buyers can reach you.');
    try {
      const urls = [];
      for (let i = 0; i < photos.length; i++) {
        setBusy(`Uploading photo ${i + 1} of ${photos.length}…`);
        urls.push(photos[i].startsWith('data:') ? (await api('upload', { method: 'POST', body: { data: photos[i] } })).url : photos[i]);
      }
      setBusy('Saving…');
      const body = { ...f, photos: urls };
      if (edit) {
        await api(`listings/${edit.id}`, { method: 'PATCH', body });
        haptic();
        toast(edit.status === 'rejected' && !admin ? 'Resubmitted for review.' : 'Changes saved.');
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
          <h2>Verify your phone to sell</h2>
          <p className="muted">Share your number once with the Chifche Cars bot. It ties listings to real people. Buyers only see it if you choose to show it.</p>
          <Btn icon="phone" onClick={() => openTg(`https://t.me/${me.bot}?start=phone`)}>Share number in the bot</Btn>
          <Btn kind="ghost" onClick={reloadMe}>I’ve shared it</Btn>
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
      <h1 className="page-title">{edit ? 'Edit listing' : 'Sell your car'}</h1>
      {edit?.status === 'rejected' && <div className="notice bad">Not approved: {edit.reject_reason}. Fix it and save to resubmit.</div>}

      <Field label="What are you selling?">
        <select value={f.category} onChange={(e) => setCategory(e.target.value)}>{s.categories.map((c) => <option key={c}>{c}</option>)}</select>
      </Field>

      <Field label="Photos" hint={`${photos.length} of ${s.max_photos}. Minimum ${minPhotos}. The first photo is the cover. Photos get the Chifche Cars watermark when uploaded.`}>
        {!parts && (
          <div className="shot-list" aria-label="Suggested photos">
            {PHOTO_SHOTS.map((shot, i) => <span key={shot} className={`shot ${photos.length > i ? 'done' : ''}`}>{i + 1}. {shot}</span>)}
          </div>
        )}
        <div className="photo-grid">
          {photos.map((p, i) => (
            <div key={p.slice(-40) + i} className="photo">
              <img src={p} alt={parts ? '' : PHOTO_SHOTS[i] || ''} />
              {i === 0 && <span className="cover">Cover</span>}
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
          <h2 className="form-section">The car</h2>
          <div className="two">
            <Field label="Make">
              <input list="sell-makes" maxLength={40} value={f.brand} onChange={set('brand')} placeholder="Toyota" />
              <datalist id="sell-makes">{(s.makes || []).map((m) => <option key={m} value={m} />)}</datalist>
            </Field>
            <Field label="Model"><input maxLength={60} value={f.model} onChange={set('model')} placeholder="Vitz" /></Field>
          </div>
          <div className="two">
            <Field label="Year"><input inputMode="numeric" maxLength={4} value={f.year} onChange={(e) => setF({ ...f, year: digits(e.target.value).slice(0, 4) })} placeholder="2015" /></Field>
            <Field label="Mileage (km)"><input inputMode="numeric" value={money(f.mileage)} onChange={(e) => setF({ ...f, mileage: digits(e.target.value).slice(0, 7) })} placeholder="85,000" /></Field>
          </div>
          {!twoWheels && (
            <Field label="Gearbox"><Seg value={f.transmission} onChange={(transmission) => setF({ ...f, transmission })} options={TRANSMISSIONS} /></Field>
          )}
          <Field label="Fuel"><Seg value={f.fuel} onChange={(fuel) => setF({ ...f, fuel })} options={FUELS} /></Field>
          <div className="two">
            <Field label="Body type">
              <select value={f.body_type} onChange={set('body_type')}>
                <option value="">Choose</option>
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
                <option value="">Choose</option>
                {(s.plate_regions || []).map((r) => <option key={r}>{r}</option>)}
              </select>
            </Field>
          </div>

          <h2 className="form-section">Papers and history</h2>
          <Field label="Customs duty" hint={f.duty === 'free' ? 'Duty-free cars can only be transferred under customs rules. Say so clearly in the description.' : undefined}>
            <Seg value={f.duty} onChange={(duty) => setF({ ...f, duty })} options={DUTY} />
          </Field>
          <Field label="Libre (ownership booklet)" hint="Is it available and in your name?">{opt('libre', LIBRE, 'Choose')}</Field>
          <div className="two">
            <Field label="Accident history">{opt('accident', ACCIDENTS, 'Choose')}</Field>
            <Field label="Service history">{opt('service_history', SERVICE, 'Choose')}</Field>
          </div>
        </>
      )}

      <h2 className="form-section">Price and location</h2>
      <Field label="Price (birr)"><input inputMode="numeric" value={money(f.price)} onChange={(e) => setF({ ...f, price: digits(e.target.value).slice(0, 10) })} placeholder="1,850,000" /></Field>
      {!parts && <GuideHint guide={guide} price={Number(f.price) || 0} />}
      <Field label="Price type" hint={f.negotiable ? 'Buyers can send offers below your price. You accept, decline or counter.' : 'Buyers can only request it at your exact price. No haggling.'}>
        <Seg value={f.negotiable ? 'neg' : 'fixed'} onChange={(v) => setF({ ...f, negotiable: v === 'neg' })} options={[['neg', 'Negotiable'], ['fixed', 'Fixed price']]} />
      </Field>
      <div className="two">
        <Field label="City"><input maxLength={40} value={f.city} onChange={set('city')} placeholder="Addis Ababa" /></Field>
        <Field label="Area"><input maxLength={60} value={f.area} onChange={set('area')} placeholder="e.g. Bole, CMC" /></Field>
      </div>

      <h2 className="form-section">Description</h2>
      {!parts && (
        <Field label="Title (optional)" hint={`Leave empty to use “${name || '2015 Toyota Vitz'}”. Or add a detail, e.g. “${name || '2015 Toyota Vitz'}, one owner, new tyres”.`}>
          <input maxLength={80} value={f.title} onChange={set('title')} placeholder={name} />
        </Field>
      )}
      <Field label="Description" hint={parts ? 'Which cars it fits, condition, what’s included.' : 'Condition, recent service, tyres and battery, any faults or repairs, why you’re selling. Honest listings sell faster.'}>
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
