import { useEffect, useState } from 'react';
import { api, qs, errText, TRANSMISSIONS, FUELS, BODY_TYPES } from '../lib.js';
import { useApp, Icon, Chips, ListingCard, Loader, Empty, Sheet, Field, Btn, Toggle, Seg, Strip, CarMark } from '../ui.jsx';

const BLANK = {
  make: '', model: '', year_min: '', year_max: '', min: '', max: '', km_max: '', transmission: '', fuel: '', body: '', city: '', area: '',
  duty: false, tested: false, verified: false, negotiable: false, sort: 'foryou',
};
const digits = (v) => v.replace(/\D/g, '');
const money = (v) => (v ? Number(v).toLocaleString('en-US') : '');
// Links from the bot can open the market already searched or filtered (?open=M&q=…&cat=…&tested=1). Used once.
let INITIAL = (() => { const p = new URLSearchParams(window.location.search); return { q: p.get('q') || '', cat: p.get('cat') || '', tested: p.get('tested') === '1' }; })();

export default function Market() {
  const { me, nav } = useApp();
  const [init] = useState(() => { const i = INITIAL; INITIAL = { q: '', cat: '', tested: false }; return i; });
  const [q, setQ] = useState(init.q);
  const [cat, setCat] = useState(init.cat);
  const [f, setF] = useState({ ...BLANK, tested: init.tested });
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

  useEffect(() => { api('feed/home').then(setHome).catch(() => setHome(null)); }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setError(null);
      api(`listings?${qs({ q, cat, ...f, sort: f.sort === 'foryou' ? '' : f.sort, duty: f.duty ? 1 : '', tested: f.tested ? 1 : '', verified: f.verified ? 1 : '', negotiable: f.negotiable ? 1 : '', page })}`)
        .then((r) => { setItems((prev) => (page ? [...(prev || []), ...r.items] : r.items)); setMore(r.more); setPersonal(!!r.personalised); })
        .catch((e) => { setError(errText(e)); setItems((p) => p || []); });
    }, page ? 0 : 300);
    return () => clearTimeout(t);
  }, [q, cat, f, page]);

  const reset = (fn) => (v) => { setPage(0); fn(v); };
  const openListing = (id) => nav.push({ s: 'listing', id });

  return (
    <div className="page">
      {me.settings.announcement && <div className="announce"><Icon n="megaphone" size={18} /><span>{me.settings.announcement}</span></div>}
      <div className="searchbar">
        <label className="search">
          <Icon n="search" size={18} />
          <input type="search" placeholder="Search make, model or year, e.g. vitz 2014" value={q} onChange={(e) => reset(setQ)(e.target.value)} enterKeyHint="search" />
        </label>
        <button className={`icon-btn boxed ${active ? 'on' : ''}`} onClick={() => { setDraft(f); setOpen(true); }} aria-label="Filters">
          <Icon n="sliders" />
          {active > 0 && <span className="dot">{active}</span>}
        </button>
      </div>
      <Chips value={cat} onChange={reset(setCat)} options={me.settings.categories} />
      <div className="quick-links">
        <button onClick={() => nav.push({ s: 'guide' })}><Icon n="book" size={16} />Price guide</button>
        <button onClick={() => nav.push({ s: 'saved' })}><Icon n="heart" size={16} />Saved</button>
        <button onClick={() => reset(setF)({ ...f, tested: !f.tested })} className={f.tested ? 'on' : ''}><Icon n="check" size={16} />Inspected</button>
        <button onClick={() => reset(setF)({ ...f, duty: !f.duty })} className={f.duty ? 'on' : ''}><Icon n="doc" size={16} />Duty paid</button>
      </div>

      {error && <div className="notice bad">{error}</div>}
      {items === null ? <Loader /> : items.length === 0 ? (
        <Empty icon="bell" title="Nothing matches yet">
          Post a wanted request and we’ll message you when a matching car is listed.
          <Btn kind="ghost" onClick={() => nav.push({ s: 'wanted', compose: true })}>Post a wanted request</Btn>
        </Empty>
      ) : (
        <>
          {plain && home && (
            <>
              <Strip title="Recently viewed" items={home.recent} onOpen={openListing} />
              {home.because && <Strip title="Because you viewed" sub={home.because.anchor.title} items={home.because.items} onOpen={openListing} />}
            </>
          )}
          {plain && !page && (
            <button className="promo" onClick={() => nav.push({ s: 'sell' })}>
              <small>Sell with Chifche</small>
              <strong>List your car free in two minutes</strong>
              <span className="go">Sell my car</span>
              <CarMark className="car" width={190} color="#fff" hole="#dd6652" />
            </button>
          )}
          {f.sort === 'foryou' && personal && <h2 className="feed-h"><Icon n="star" size={16} />{plain ? 'For you' : 'Best matches for you'}</h2>}
          <div className="grid">{items.map((l) => <ListingCard key={l.id} l={l} onOpen={openListing} />)}</div>
          {more && <Btn kind="ghost" className="wide" onClick={() => setPage((p) => p + 1)}>Load more</Btn>}
        </>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="Filters">
        <Field label="Sort by">
          <select value={draft.sort} onChange={(e) => setDraft({ ...draft, sort: e.target.value })}>
            <option value="foryou">For you</option>
            <option value="new">Newest listings</option>
            <option value="price_asc">Lowest price</option>
            <option value="price_desc">Highest price</option>
            <option value="year_desc">Newest cars (year)</option>
            <option value="km_asc">Lowest mileage</option>
          </select>
        </Field>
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
          <Field label="Min price (birr)"><input inputMode="numeric" value={money(draft.min)} onChange={(e) => setDraft({ ...draft, min: digits(e.target.value) })} /></Field>
          <Field label="Max price (birr)"><input inputMode="numeric" value={money(draft.max)} onChange={(e) => setDraft({ ...draft, max: digits(e.target.value) })} /></Field>
        </div>
        <Field label="Mileage up to (km)"><input inputMode="numeric" value={money(draft.km_max)} onChange={(e) => setDraft({ ...draft, km_max: digits(e.target.value) })} placeholder="e.g. 150,000" /></Field>
        <Field label="Gearbox">
          <Seg value={draft.transmission} onChange={(transmission) => setDraft({ ...draft, transmission })} options={[['', 'Any'], ...TRANSMISSIONS]} />
        </Field>
        <Field label="Fuel">
          <Seg value={draft.fuel} onChange={(fuel) => setDraft({ ...draft, fuel })} options={[['', 'Any'], ...FUELS]} />
        </Field>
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
        <Toggle label="Duty paid only" hint="Hide duty-free cars, which have transfer restrictions" checked={draft.duty} onChange={(duty) => setDraft({ ...draft, duty })} />
        <Toggle label="Inspected by Chifche only" checked={draft.tested} onChange={(tested) => setDraft({ ...draft, tested })} />
        <Toggle label="Verified sellers only" checked={draft.verified} onChange={(verified) => setDraft({ ...draft, verified })} />
        <Toggle label="Negotiable price only" hint="Hide fixed-price listings" checked={draft.negotiable} onChange={(negotiable) => setDraft({ ...draft, negotiable })} />
        <div className="actions">
          <Btn kind="ghost" onClick={() => setDraft(BLANK)}>Clear</Btn>
          <Btn onClick={() => { setPage(0); setF(draft); setOpen(false); }}>Show results</Btn>
        </div>
      </Sheet>
    </div>
  );
}
