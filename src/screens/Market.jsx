import { useEffect, useState } from 'react';
import { api, qs, errText, TRANSMISSIONS, FUELS, BODY_TYPES } from '../lib.js';
import { useApp, Icon, Chips, ListingCard, Loader, Empty, Sheet, Field, Btn, Toggle, Seg, Strip, BrandMark } from '../ui.jsx';

const BLANK = {
  make: '', model: '', year_min: '', year_max: '', min: '', max: '', km_max: '', transmission: '', fuel: '', body: '', city: '', area: '',
  soh_min: '', range_min: '', mode: '', delivery: false, airport: false,
  duty: false, verified: false, negotiable: false, sort: 'foryou',
};
const digits = (v) => v.replace(/\D/g, '');
const money = (v) => (v ? Number(v).toLocaleString('en-US') : '');
// Links from the bot can open the market already searched or filtered (?open=M&q=…&cat=…). Used once.
let INITIAL = (() => { const p = new URLSearchParams(window.location.search); return { q: p.get('q') || '', cat: p.get('cat') || '' }; })();

// The Buy tab (kind "sale") and the Rent tab (kind "rent") share this screen.
export default function Market({ kind = 'sale' }) {
  const { me, nav } = useApp();
  const rent = kind === 'rent';
  const [init] = useState(() => { const i = rent ? { q: '', cat: '' } : INITIAL; if (!rent) INITIAL = { q: '', cat: '' }; return i; });
  const [q, setQ] = useState(init.q);
  const [cat, setCat] = useState(init.cat);
  const [f, setF] = useState({ ...BLANK });
  const [draft, setDraft] = useState(BLANK);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [error, setError] = useState(null);

  const [home, setHome] = useState(null);
  const [personal, setPersonal] = useState(false);
  const active = Object.entries(f).filter(([k, v]) => k !== 'sort' && v).length + (f.sort !== 'foryou' ? 1 : 0);
  const plain = !q && !cat && active === 0;
  const ev = f.fuel === 'electric' || /electric/i.test(cat);

  useEffect(() => { if (!rent) api('feed/home').then(setHome).catch(() => setHome(null)); }, [rent]);

  useEffect(() => {
    const t = setTimeout(() => {
      setError(null);
      const flags = ['duty', 'verified', 'negotiable', 'delivery', 'airport'];
      api(`listings?${qs({ kind, q, cat, ...f, ...Object.fromEntries(flags.map((k) => [k, f[k] ? 1 : ''])), sort: f.sort === 'foryou' ? '' : f.sort, page })}`)
        .then((r) => { setItems((prev) => (page ? [...(prev || []), ...r.items] : r.items)); setMore(r.more); setPersonal(!!r.personalised); })
        .catch((e) => { setError(errText(e)); setItems((p) => p || []); });
    }, page ? 0 : 300);
    return () => clearTimeout(t);
  }, [kind, q, cat, f, page]);

  const reset = (fn) => (v) => { setPage(0); fn(v); };
  const openListing = (id) => nav.push({ s: 'listing', id });
  const toggle = (k) => reset(setF)({ ...f, [k]: !f[k] });

  return (
    <div className="page">
      {me.settings.announcement && <div className="announce"><Icon n="megaphone" size={18} /><span>{me.settings.announcement}</span></div>}
      <div className="searchbar">
        <label className="search">
          <Icon n="search" size={18} />
          <input type="search" placeholder={rent ? 'Search cars for rent, e.g. prado, minibus' : 'Search make, model or year, e.g. vitz 2014'} value={q} onChange={(e) => reset(setQ)(e.target.value)} enterKeyHint="search" />
        </label>
        <button className={`icon-btn boxed ${active ? 'on' : ''}`} onClick={() => { setDraft(f); setOpen(true); }} aria-label="Filters">
          <Icon n="sliders" />
          {active > 0 && <span className="dot">{active}</span>}
        </button>
      </div>
      <Chips value={cat} onChange={reset(setCat)} options={rent ? me.settings.rent_categories : me.settings.categories} />
      <div className="quick-links">
        {rent ? (
          <>
            <button onClick={() => reset(setF)({ ...f, mode: f.mode === 'driver' ? '' : 'driver' })} className={f.mode === 'driver' ? 'on' : ''}><Icon n="user" size={16} />With driver</button>
            <button onClick={() => reset(setF)({ ...f, mode: f.mode === 'self' ? '' : 'self' })} className={f.mode === 'self' ? 'on' : ''}><Icon n="key" size={16} />Self-drive</button>
            <button onClick={() => toggle('delivery')} className={f.delivery ? 'on' : ''}><Icon n="truck" size={16} />Delivery</button>
            <button onClick={() => toggle('airport')} className={f.airport ? 'on' : ''}><Icon n="plane" size={16} />Airport</button>
          </>
        ) : (
          <>
            <button onClick={() => nav.push({ s: 'value' })}><Icon n="tag" size={16} />What’s my car worth?</button>
            <button onClick={() => nav.push({ s: 'guide' })}><Icon n="book" size={16} />Price guide</button>
            <button onClick={() => toggle('duty')} className={f.duty ? 'on' : ''}><Icon n="doc" size={16} />Duty paid</button>
            <button onClick={() => reset(setF)({ ...f, fuel: f.fuel === 'electric' ? '' : 'electric' })} className={f.fuel === 'electric' ? 'on' : ''}><Icon n="bolt" size={16} />Electric</button>
          </>
        )}
      </div>

      {error && <div className="notice bad">{error}</div>}
      {items === null ? <Loader /> : items.length === 0 ? (
        <Empty icon={rent ? 'key' : 'search'} title={rent ? 'No cars for rent here yet' : 'Nothing matches yet'}>
          {rent ? 'Try fewer filters, or check again soon. Have a car to rent out? List it free.' : 'Try fewer filters, or check again soon: new cars are added every day.'}
          {rent && <Btn kind="ghost" onClick={() => nav.push({ s: 'sell', kind: 'rent' })}>Rent out my car</Btn>}
        </Empty>
      ) : (
        <>
          {plain && home && !rent && (
            <>
              <Strip title="Recently viewed" items={home.recent} onOpen={openListing} />
              {home.because && <Strip title="Because you viewed" sub={home.because.anchor.title} items={home.because.items} onOpen={openListing} />}
            </>
          )}
          {plain && !page && (
            <button className="promo" onClick={() => nav.push(rent ? { s: 'sell', kind: 'rent' } : { s: 'value' })}>
              <small>{rent ? 'Earn from your car' : 'Selling?'}</small>
              <strong>{rent ? 'Rent out your car on Chifche, free' : 'Find out what your car is worth in seconds'}</strong>
              <span className="go">{rent ? 'Rent out my car' : 'Value my car'}</span>
              <BrandMark className="car" width={150} inverse />
            </button>
          )}
          {f.sort === 'foryou' && personal && <h2 className="feed-h"><Icon n="star" size={16} />{plain ? (rent ? 'Cars for rent' : 'For you') : 'Best matches for you'}</h2>}
          <div className="grid">{items.map((l) => <ListingCard key={l.id} l={l} onOpen={openListing} />)}</div>
          {more && <Btn kind="ghost" className="wide" onClick={() => setPage((p) => p + 1)}>Load more</Btn>}
        </>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="Filters">
        <Field label="Sort by">
          <select value={draft.sort} onChange={(e) => setDraft({ ...draft, sort: e.target.value })}>
            <option value="foryou">For you</option>
            <option value="new">Newest listings</option>
            <option value="price_asc">{rent ? 'Lowest daily price' : 'Lowest price'}</option>
            <option value="price_desc">{rent ? 'Highest daily price' : 'Highest price'}</option>
            <option value="year_desc">Newest cars (year)</option>
            {!rent && <option value="km_asc">Lowest mileage</option>}
          </select>
        </Field>
        {rent && (
          <Field label="Driver">
            <Seg value={draft.mode} onChange={(mode) => setDraft({ ...draft, mode })} options={[['', 'Any'], ['self', 'Self-drive'], ['driver', 'With driver']]} />
          </Field>
        )}
        <div className="two">
          <Field label="Make">
            <input list="filter-makes" value={draft.make} onChange={(e) => setDraft({ ...draft, make: e.target.value })} placeholder="Any make" />
            <datalist id="filter-makes">{(me.settings.makes || []).map((m) => <option key={m} value={m} />)}</datalist>
          </Field>
          <Field label="Model"><input value={draft.model} onChange={(e) => setDraft({ ...draft, model: e.target.value })} placeholder="Any model" /></Field>
        </div>
        <div className="two">
          <Field label="Year from"><input inputMode="numeric" maxLength={4} value={draft.year_min} onChange={(e) => setDraft({ ...draft, year_min: digits(e.target.value) })} placeholder="e.g. 2012" /></Field>
          <Field label="Year to"><input inputMode="numeric" maxLength={4} value={draft.year_max} onChange={(e) => setDraft({ ...draft, year_max: digits(e.target.value) })} placeholder="e.g. 2020" /></Field>
        </div>
        <div className="two">
          <Field label={rent ? 'Min per day (birr)' : 'Min price (birr)'}><input inputMode="numeric" value={money(draft.min)} onChange={(e) => setDraft({ ...draft, min: digits(e.target.value) })} /></Field>
          <Field label={rent ? 'Max per day (birr)' : 'Max price (birr)'}><input inputMode="numeric" value={money(draft.max)} onChange={(e) => setDraft({ ...draft, max: digits(e.target.value) })} /></Field>
        </div>
        {!rent && <Field label="Mileage up to (km)"><input inputMode="numeric" value={money(draft.km_max)} onChange={(e) => setDraft({ ...draft, km_max: digits(e.target.value) })} placeholder="e.g. 150,000" /></Field>}
        <Field label="Gearbox">
          <Seg value={draft.transmission} onChange={(transmission) => setDraft({ ...draft, transmission })} options={[['', 'Any'], ...TRANSMISSIONS]} />
        </Field>
        <Field label="Fuel">
          <Seg value={draft.fuel} onChange={(fuel) => setDraft({ ...draft, fuel })} options={[['', 'Any'], ...FUELS]} />
        </Field>
        {(draft.fuel === 'electric' || ev) && (
          <div className="two">
            <Field label="Battery health at least (%)"><input inputMode="numeric" maxLength={3} value={draft.soh_min} onChange={(e) => setDraft({ ...draft, soh_min: digits(e.target.value) })} placeholder="e.g. 85" /></Field>
            <Field label="Range at least (km)"><input inputMode="numeric" maxLength={4} value={draft.range_min} onChange={(e) => setDraft({ ...draft, range_min: digits(e.target.value) })} placeholder="e.g. 300" /></Field>
          </div>
        )}
        <Field label="Body type">
          <select value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })}>
            <option value="">Any body type</option>
            {BODY_TYPES.map((b) => <option key={b}>{b}</option>)}
          </select>
        </Field>
        <div className="two">
          <Field label="City"><input value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} placeholder="e.g. Addis Ababa" /></Field>
          <Field label="Area"><input value={draft.area} onChange={(e) => setDraft({ ...draft, area: e.target.value })} placeholder="e.g. Bole" /></Field>
        </div>
        {rent ? (
          <>
            <Toggle label="Delivers the car" checked={draft.delivery} onChange={(delivery) => setDraft({ ...draft, delivery })} />
            <Toggle label="Bole airport pickup" checked={draft.airport} onChange={(airport) => setDraft({ ...draft, airport })} />
            <Toggle label="Verified owners only" checked={draft.verified} onChange={(verified) => setDraft({ ...draft, verified })} />
          </>
        ) : (
          <>
            <Toggle label="Duty paid only" hint="Hide duty-free cars, which have transfer restrictions" checked={draft.duty} onChange={(duty) => setDraft({ ...draft, duty })} />
            <Toggle label="Verified sellers only" checked={draft.verified} onChange={(verified) => setDraft({ ...draft, verified })} />
            <Toggle label="Negotiable price only" hint="Hide fixed-price listings" checked={draft.negotiable} onChange={(negotiable) => setDraft({ ...draft, negotiable })} />
          </>
        )}
        <div className="actions">
          <Btn kind="ghost" onClick={() => setDraft(BLANK)}>Clear</Btn>
          <Btn onClick={() => { setPage(0); setF(draft); setOpen(false); }}>Show results</Btn>
        </div>
      </Sheet>
    </div>
  );
}
