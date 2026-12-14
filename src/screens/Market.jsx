import { t, getLang } from '../i18n.js';
import { useEffect, useState } from 'react';
import { api, qs, errText, TRANSMISSIONS, FUELS, BODY_TYPES } from '../lib.js';
import { useApp, Icon, Chips, ListingCard, Loader, Empty, Sheet, Field, Btn, Toggle, Seg, Strip, BrandMark, useDesktop } from '../ui.jsx';
import { ServiceShortcuts } from './Features.jsx';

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
  const desktop = useDesktop();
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

  if (desktop) {
    const setFilter = (patch) => { setPage(0); setF({ ...f, ...patch }); };
    const cats = rent ? me.settings.rent_categories : me.settings.categories;
    const title = cat || (rent ? 'Cars for rent' : f.sort === 'foryou' && personal && plain ? 'Picked for you' : 'Cars for sale');
    const results = () => document.getElementById('results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return (
      <div className="market-d">
        {me.settings.announcement && <div className="announce"><Icon n="megaphone" size={18} /><span>{me.settings.announcement}</span></div>}
        <section className={`hero ${rent ? 'hero-rent' : ''}`}>
          <div className="hero-copy">
            <span className="eyebrow">{rent ? 'Car rental across Ethiopia' : 'Ethiopia’s car marketplace'}</span>
            <h1>{getLang() === 'am' ? (rent ? <>ትክክለኛውን <span className="accent">መኪና</span> ይከራዩ፣<br />በቀን፣ በሳምንት ወይም በወር።</> : <>የሚፈልጉትን <span className="accent">መኪና</span><br />በቀላሉ ያግኙ።</>) : rent ? <>Rent the <span className="accent">right car</span>,<br />by the day, week or month.</> : <>Find your <span className="accent">dream car</span><br />with ease.</>}</h1>
            <p>{rent ? 'Self-drive or with a driver. Wedding and event cars, delivery and airport pickup.' : 'Every listing is reviewed before it goes live, with typical prices and a mileage check on each car.'}</p>
            <form className="hero-search" onSubmit={(e) => { e.preventDefault(); results(); }}>
              <label className="hs-field grow">
                <span>{rent ? 'What do you need?' : 'Make or model'}</span>
                <input type="search" value={q} onChange={(e) => reset(setQ)(e.target.value)} placeholder={rent ? 'e.g. Prado, minibus, wedding car' : 'e.g. Vitz 2014, Corolla, Hilux'} />
              </label>
              {rent ? (
                <label className="hs-field">
                  <span>{t('Driver')}</span>
                  <select value={f.mode} onChange={(e) => setFilter({ mode: e.target.value })}>
                    <option value="">{t('Any')}</option><option value="self">{t('Self-drive')}</option><option value="driver">{t('With driver')}</option>
                  </select>
                </label>
              ) : (
                <label className="hs-field">
                  <span>{t('Body type')}</span>
                  <select value={cat} onChange={(e) => reset(setCat)(e.target.value)}>
                    <option value="">{t('Any type')}</option>
                    {cats.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
              )}
              <label className="hs-field">
                <span>{rent ? 'Max per day' : 'Max price'}</span>
                <select value={f.max} onChange={(e) => setFilter({ max: e.target.value })}>
                  <option value="">{t('No limit')}</option>
                  {(rent ? [2000, 3500, 5000, 8000, 12000, 20000] : [500000, 1000000, 1500000, 2000000, 3000000, 5000000, 8000000]).map((v) => <option key={v} value={v}>{v.toLocaleString('en-US')} birr</option>)}
                </select>
              </label>
              <Btn icon="search" type="submit">{t('Search')}</Btn>
            </form>
            <div className="hero-trust">
              <span><Icon n="shield" size={16} />{t('Reviewed listings')}</span>
              <span><Icon n="check" size={16} />{t('Verified sellers')}</span>
              <span><Icon n={rent ? 'calendar' : 'trend'} size={16} />{rent ? 'Book dates, owner confirms' : 'Typical prices on every car'}</span>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true"><BrandMark width={300} inverse tile={false} /></div>
        </section>

        {!rent && plain && (
          <section className="tool-cards">
            <button onClick={() => nav.push({ s: 'value' })}><Icon n="tag" size={22} /><b>{t('What’s my car worth?')}</b><span>{t('A price range in seconds, from real listings and sales.')}</span></button>
            <button onClick={() => nav.push({ s: 'guide' })}><Icon n="book" size={22} /><b>{t('Price guide')}</b><span>{t('Typical prices by make, model, year and mileage.')}</span></button>
            <button onClick={() => nav.push({ s: 'calc' })}><Icon n="calc" size={22} /><b>{t('Loan and running costs')}</b><span>{t('Monthly payments, fuel and charging costs.')}</span></button>
            <button onClick={() => nav.tab('sell')}><Icon n="plus" size={22} /><b>{t('Sell your car, free')}</b><span>{t('Post in two minutes. It goes to the app and the channel.')}</span></button>
          </section>
        )}

        <div className="market-cols" id="results">
          <aside className="filters-panel">
            <div className="fp-head">
              <h3>Filters{active > 0 && <span className="count">{active}</span>}</h3>
              {(active > 0 || cat || q) && <button className="link" onClick={() => { setPage(0); setF({ ...BLANK }); setCat(''); setQ(''); }}>{t('Clear all')}</button>}
            </div>
            <div className="fp-section">
              <h4>{rent ? 'Type of car' : 'Category'}</h4>
              <div className="fp-cats">
                <button className={!cat ? 'on' : ''} onClick={() => reset(setCat)('')}>{t('All')}</button>
                {cats.map((c) => <button key={c} className={cat === c ? 'on' : ''} onClick={() => reset(setCat)(cat === c ? '' : c)}>{c}</button>)}
              </div>
            </div>
            <div className="fp-section fp-fields">
              <FilterFields d={f} set={setFilter} rent={rent} ev={ev} makes={me.settings.makes} noSort />
            </div>
          </aside>

          <div className="results">
            {plain && home && !rent && (
              <>
                <Strip title="Recently viewed" items={home.recent} onOpen={openListing} />
                {home.because && <Strip title="Because you viewed" sub={home.because.anchor.title} items={home.because.items} onOpen={openListing} />}
              </>
            )}
            <div className="results-head">
              <div>
                <h2>{title}</h2>
                {items && <span className="muted small">{items.length}{more ? '+' : ''} {items.length === 1 ? 'car' : 'cars'}{q ? ` matching “${q}”` : ''}</span>}
              </div>
              <label className="sort">
                <span className="muted small">{t('Sort')}</span>
                <select value={f.sort} onChange={(e) => setFilter({ sort: e.target.value })}>
                  <option value="foryou">{t('Best match')}</option>
                  <option value="new">{t('Newest listings')}</option>
                  <option value="price_asc">{rent ? 'Lowest daily price' : 'Lowest price'}</option>
                  <option value="price_desc">{rent ? 'Highest daily price' : 'Highest price'}</option>
                  <option value="year_desc">{t('Newest cars (year)')}</option>
                  {!rent && <option value="km_asc">{t('Lowest mileage')}</option>}
                </select>
              </label>
            </div>
            {error && <div className="notice bad">{error}</div>}
            {items === null ? <Loader /> : items.length === 0 ? (
              <Empty icon={rent ? 'key' : 'search'} title={rent ? 'No cars for rent here yet' : 'Nothing matches yet'}>
                Try fewer filters, or check again soon: new cars are added every day.
                {rent && <Btn kind="ghost" onClick={() => nav.push({ s: 'sell', kind: 'rent' })}>{t('Rent out my car')}</Btn>}
              </Empty>
            ) : (
              <>
                <div className="grid">{items.map((l) => <ListingCard key={l.id} l={l} onOpen={openListing} />)}</div>
                {more && <Btn kind="ghost" className="load-more" onClick={() => setPage((p) => p + 1)}>{t('Show more cars')}</Btn>}
              </>
            )}
            {rent && plain && (
              <button className="promo" onClick={() => nav.push({ s: 'sell', kind: 'rent' })}>
                <small>{t('Earn from your car')}</small>
                <strong>{t('Rent out your car on Mekina360, free')}</strong>
                <span className="go">{t('Rent out my car')}</span>
                <BrandMark className="car" width={120} inverse tile={false} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      {me.settings.announcement && <div className="announce"><Icon n="megaphone" size={18} /><span>{me.settings.announcement}</span></div>}
      {/* Search card (navy), as in the app's design kit */}
      <section className="find-card">
        <div className="find-head">
          <h2>{getLang() === 'am' ? (rent ? <>ትክክለኛውን <span className="accent">መኪና</span> ይከራዩ</> : <>የሚፈልጉትን <span className="accent">መኪና</span> ያግኙ</>) : rent ? <>Rent the <span className="accent">right car</span></> : <>Find your <span className="accent">perfect car</span></>}</h2>
          <button className={`find-filter ${active ? 'on' : ''}`} onClick={() => { setDraft(f); setOpen(true); }} aria-label={`Filters${active ? `, ${active} on` : ''}`}>
            <Icon n="sliders" size={20} />
            {active > 0 && <span className="dot">{active}</span>}
          </button>
        </div>
        <label className="find-input">
          <Icon n="search" size={18} />
          <input type="search" aria-label={t('Search')} placeholder={t(rent ? 'Search, e.g. Prado, minibus' : 'Search by make, model or year')} value={q} onChange={(e) => reset(setQ)(e.target.value)} enterKeyHint="search" />
        </label>
        <div className="find-row">
          <label className="find-select">
            <Icon n="tag" size={16} />
            <select aria-label={rent ? 'Max price per day' : 'Max price'} value={f.max} onChange={(e) => reset(setF)({ ...f, max: e.target.value })}>
              <option value="">{t(rent ? 'Any daily price' : 'Any price')}</option>
              {(rent ? [2000, 3500, 5000, 8000, 12000, 20000] : [500000, 1000000, 1500000, 2000000, 3000000, 5000000, 8000000]).map((v) => <option key={v} value={v}>Up to {v >= 1e6 ? `${v / 1e6}M` : v.toLocaleString('en-US')} birr</option>)}
            </select>
          </label>
          <label className="find-select">
            <Icon n="map" size={16} />
            <select aria-label={t('City')} value={f.city} onChange={(e) => reset(setF)({ ...f, city: e.target.value })}>
              <option value="">{t('All cities')}</option>
              {['Addis Ababa', 'Adama', 'Hawassa', 'Bahir Dar', 'Dire Dawa', 'Mekelle', 'Gondar', 'Jimma'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
      </section>
      <ServiceShortcuts rent={rent} />
      {!rent && plain && (me.settings.makes || []).length > 0 && (
        <section className="brand-row" aria-label={t('Browse by make')}>
          <div className="sec-head"><h2>{t('Browse by make')}</h2></div>
          <div className="brand-tiles">
            {me.settings.makes.slice(0, 10).map((m) => (
              <button key={m} className={f.make === m ? 'on' : ''} onClick={() => reset(setF)({ ...f, make: f.make === m ? '' : m })}>
                <span className="brand-badge" aria-hidden="true">{m.slice(0, 1)}</span>{m}
              </button>
            ))}
          </div>
        </section>
      )}
      <Chips value={cat} onChange={reset(setCat)} options={rent ? me.settings.rent_categories : me.settings.categories} />
      <div className="quick-links">
        {rent ? (
          <>
            <button onClick={() => reset(setF)({ ...f, mode: f.mode === 'driver' ? '' : 'driver' })} className={f.mode === 'driver' ? 'on' : ''}><Icon n="user" size={16} />{t('With driver')}</button>
            <button onClick={() => reset(setF)({ ...f, mode: f.mode === 'self' ? '' : 'self' })} className={f.mode === 'self' ? 'on' : ''}><Icon n="key" size={16} />{t('Self-drive')}</button>
            <button onClick={() => toggle('delivery')} className={f.delivery ? 'on' : ''}><Icon n="truck" size={16} />{t('Delivery')}</button>
            <button onClick={() => toggle('airport')} className={f.airport ? 'on' : ''}><Icon n="plane" size={16} />{t('Airport')}</button>
          </>
        ) : (
          <>
            <button onClick={() => nav.push({ s: 'value' })}><Icon n="tag" size={16} />{t('What’s my car worth?')}</button>
            <button onClick={() => nav.push({ s: 'guide' })}><Icon n="book" size={16} />{t('Price guide')}</button>
            <button onClick={() => toggle('duty')} className={f.duty ? 'on' : ''}><Icon n="doc" size={16} />{t('Duty paid')}</button>
            <button onClick={() => reset(setF)({ ...f, fuel: f.fuel === 'electric' ? '' : 'electric' })} className={f.fuel === 'electric' ? 'on' : ''}><Icon n="bolt" size={16} />{t('Electric')}</button>
          </>
        )}
      </div>

      {error && <div className="notice bad">{error}</div>}
      {items === null ? <Loader /> : items.length === 0 ? (
        <Empty icon={rent ? 'key' : 'search'} title={rent ? 'No cars for rent here yet' : 'Nothing matches yet'}>
          {rent ? 'Try fewer filters, or check again soon. Have a car to rent out? List it free.' : 'Try fewer filters, or check again soon: new cars are added every day.'}
          {rent && <Btn kind="ghost" onClick={() => nav.push({ s: 'sell', kind: 'rent' })}>{t('Rent out my car')}</Btn>}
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
              <small>{t(rent ? 'Earn from your car' : 'Selling?')}</small>
              <strong>{t(rent ? 'Rent out your car on Mekina360, free' : 'Find out what your car is worth in seconds')}</strong>
              <span className="go">{t(rent ? 'Rent out my car' : 'Value my car')}</span>
              <BrandMark className="car" width={120} inverse tile={false} />
            </button>
          )}
          {f.sort === 'foryou' && personal && <h2 className="feed-h"><Icon n="star" size={16} />{plain ? (rent ? 'Cars for rent' : 'For you') : 'Best matches for you'}</h2>}
          <div className="grid">{items.map((l) => <ListingCard key={l.id} l={l} onOpen={openListing} />)}</div>
          {more && <Btn kind="ghost" className="wide" onClick={() => setPage((p) => p + 1)}>{t('Load more')}</Btn>}
        </>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="Filters">
        <FilterFields d={draft} set={(patch) => setDraft({ ...draft, ...patch })} rent={rent} ev={ev} makes={me.settings.makes} />
        <div className="actions">
          <Btn kind="ghost" onClick={() => setDraft(BLANK)}>{t('Clear')}</Btn>
          <Btn onClick={() => { setPage(0); setF(draft); setOpen(false); }}>{t('Show results')}</Btn>
        </div>
      </Sheet>
    </div>
  );
}

// The filter fields: in a pop-up window on phones, in the left-hand panel on computers.
function FilterFields({ d, set, rent, ev, makes, noSort }) {
  return (
    <>
    {!noSort && (
      <Field label="Sort by">
      <select value={d.sort} onChange={(e) => set({ sort: e.target.value })}>
        <option value="foryou">{t('For you')}</option>
        <option value="new">{t('Newest listings')}</option>
        <option value="price_asc">{rent ? 'Lowest daily price' : 'Lowest price'}</option>
        <option value="price_desc">{rent ? 'Highest daily price' : 'Highest price'}</option>
        <option value="year_desc">{t('Newest cars (year)')}</option>
        {!rent && <option value="km_asc">{t('Lowest mileage')}</option>}
      </select>
    </Field>
      )}
    {rent && (
      <Field label="Driver">
        <Seg value={d.mode} onChange={(mode) => set({ mode })} options={[['', 'Any'], ['self', 'Self-drive'], ['driver', 'With driver']]} />
      </Field>
    )}
    <div className="two">
      <Field label="Make">
        <input list="filter-makes" value={d.make} onChange={(e) => set({ make: e.target.value })} placeholder="Any make" />
        <datalist id="filter-makes">{(makes || []).map((m) => <option key={m} value={m} />)}</datalist>
      </Field>
      <Field label="Model"><input value={d.model} onChange={(e) => set({ model: e.target.value })} placeholder="Any model" /></Field>
    </div>
    <div className="two">
      <Field label="Year from"><input inputMode="numeric" maxLength={4} value={d.year_min} onChange={(e) => set({ year_min: digits(e.target.value) })} placeholder="e.g. 2012" /></Field>
      <Field label="Year to"><input inputMode="numeric" maxLength={4} value={d.year_max} onChange={(e) => set({ year_max: digits(e.target.value) })} placeholder="e.g. 2020" /></Field>
    </div>
    <div className="two">
      <Field label={rent ? 'Min per day (birr)' : 'Min price (birr)'}><input inputMode="numeric" value={money(d.min)} onChange={(e) => set({ min: digits(e.target.value) })} /></Field>
      <Field label={rent ? 'Max per day (birr)' : 'Max price (birr)'}><input inputMode="numeric" value={money(d.max)} onChange={(e) => set({ max: digits(e.target.value) })} /></Field>
    </div>
    {!rent && <Field label="Mileage up to (km)"><input inputMode="numeric" value={money(d.km_max)} onChange={(e) => set({ km_max: digits(e.target.value) })} placeholder="e.g. 150,000" /></Field>}
    <Field label="Gearbox">
      <Seg value={d.transmission} onChange={(transmission) => set({ transmission })} options={[['', 'Any'], ...TRANSMISSIONS]} />
    </Field>
    <Field label="Fuel">
      <Seg value={d.fuel} onChange={(fuel) => set({ fuel })} options={[['', 'Any'], ...FUELS]} />
    </Field>
    {(d.fuel === 'electric' || ev) && (
      <div className="two">
        <Field label="Battery health at least (%)"><input inputMode="numeric" maxLength={3} value={d.soh_min} onChange={(e) => set({ soh_min: digits(e.target.value) })} placeholder="e.g. 85" /></Field>
        <Field label="Range at least (km)"><input inputMode="numeric" maxLength={4} value={d.range_min} onChange={(e) => set({ range_min: digits(e.target.value) })} placeholder="e.g. 300" /></Field>
      </div>
    )}
    <Field label="Body type">
      <select value={d.body} onChange={(e) => set({ body: e.target.value })}>
        <option value="">{t('Any body type')}</option>
        {BODY_TYPES.map((b) => <option key={b}>{b}</option>)}
      </select>
    </Field>
    <div className="two">
      <Field label="City"><input value={d.city} onChange={(e) => set({ city: e.target.value })} placeholder="e.g. Addis Ababa" /></Field>
      <Field label="Area"><input value={d.area} onChange={(e) => set({ area: e.target.value })} placeholder="e.g. Bole" /></Field>
    </div>
    {rent ? (
      <>
        <Toggle label="Delivers the car" checked={d.delivery} onChange={(delivery) => set({ delivery })} />
        <Toggle label="Bole airport pickup" checked={d.airport} onChange={(airport) => set({ airport })} />
        <Toggle label="Verified owners only" checked={d.verified} onChange={(verified) => set({ verified })} />
      </>
    ) : (
      <>
        <Toggle label="Duty paid only" hint="Hide duty-free cars, which have transfer restrictions" checked={d.duty} onChange={(duty) => set({ duty })} />
        <Toggle label="Verified sellers only" checked={d.verified} onChange={(verified) => set({ verified })} />
        <Toggle label="Negotiable price only" hint="Hide fixed-price listings" checked={d.negotiable} onChange={(negotiable) => set({ negotiable })} />
      </>
    )}
    </>
  );
}
