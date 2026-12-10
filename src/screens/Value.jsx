import { useState } from 'react';
import { api, qs, birr, errText, toast, birrRange } from '../lib.js';
import { useApp, Icon, Btn, Field, Strip, TrendChart } from '../ui.jsx';

const digits = (v) => String(v ?? '').replace(/\D/g, '');
const money = (v) => (v ? Number(v).toLocaleString('en-US') : '');
const BASIS = {
  sales_band: (n) => `Based on ${n} cars of this model with similar mileage sold on Chifche Cars.`,
  sales: (n) => `Based on ${n} cars of this model sold on Chifche Cars, adjusted for mileage.`,
  guide: () => 'Based on the Chifche price guide for this model and year.',
  asking: (n) => `Based on ${n} similar cars for sale now, minus 5% because cars usually sell a little below the asking price.`,
};

// "What is my car worth?": an instant estimate, then one tap to list it.
export default function Value() {
  const { me, nav } = useApp();
  const [f, setF] = useState({ brand: '', model: '', year: '', mileage: '' });
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const go = async () => {
    if (!f.brand.trim() || !f.model.trim() || f.year.length !== 4) return toast('Add the make, model and year.');
    setBusy(true);
    try { setR(await api(`value?${qs(f)}`)); } catch (e) { toast(errText(e)); }
    setBusy(false);
  };
  const e = r?.estimate;
  const trend = r?.trend;
  return (
    <div className="page form">
      <h1 className="page-title"><Icon n="tag" size={22} /> What’s my car worth?</h1>
      <p className="muted">An instant estimate from real sales and cars for sale on Chifche Cars. Free, and nothing is posted.</p>
      <div className="two">
        <Field label="Make">
          <input list="value-makes" maxLength={40} value={f.brand} onChange={set('brand')} placeholder="Toyota" />
          <datalist id="value-makes">{(me.settings.makes || []).map((m) => <option key={m} value={m} />)}</datalist>
        </Field>
        <Field label="Model"><input maxLength={60} value={f.model} onChange={set('model')} placeholder="Vitz" /></Field>
      </div>
      <div className="two">
        <Field label="Year"><input inputMode="numeric" maxLength={4} value={f.year} onChange={(ev) => setF({ ...f, year: digits(ev.target.value).slice(0, 4) })} placeholder="2014" /></Field>
        <Field label="Mileage (km)"><input inputMode="numeric" value={money(f.mileage)} onChange={(ev) => setF({ ...f, mileage: digits(ev.target.value).slice(0, 7) })} placeholder="120,000" /></Field>
      </div>
      <Btn className="wide" disabled={busy} onClick={go}>{busy ? 'Working it out…' : 'Get my estimate'}</Btn>

      {r && !e && (
        <div className="notice">We don’t have enough prices for this car yet. List it anyway and set your own price, or check the price guide for similar cars.</div>
      )}
      {e && (
        <>
          <div className="estimate">
            <span className="muted small">Your {f.year} {f.brand} {f.model} is worth about</span>
            <span className="big-num">{birr(e.mid)}</span>
            <span><strong>{birrRange(e.low, e.high)}</strong> typical range</span>
            <span className="muted small">
              {BASIS[e.basis]?.(e.count)}
              {e.adjust_pct ? ` Your mileage moves the estimate ${e.adjust_pct > 0 ? 'up' : 'down'} about ${Math.abs(e.adjust_pct)}%.` : ''}
              {' '}Condition, papers and duty status change the real price.
            </span>
          </div>
          <Btn className="wide" icon="plus" onClick={() => nav.push({ s: 'sell', prefill: { brand: f.brand, model: f.model, year: f.year, mileage: f.mileage, price: String(e.mid) } })}>List it for sale at this price</Btn>
        </>
      )}
      {trend?.months?.some((m) => m.asking) && (
        <section className="block">
          <h2><Icon n="trend" size={16} /> Price trend, last 12 months</h2>
          {trend.change_3m !== null && <p className="small">{trend.change_3m === 0 ? 'Prices are flat over the last 3 months.' : `Asking prices are ${trend.change_3m > 0 ? 'up' : 'down'} ${Math.abs(trend.change_3m)}% over the last 3 months.`}</p>}
          <TrendChart months={trend.months} />
          <div className="legend"><span><i />Asking prices</span><span><i className="sold" />Sold prices</span></div>
        </section>
      )}
      {r?.comps?.length > 0 && <Strip title="Similar cars for sale now" items={r.comps} onOpen={(id) => nav.push({ s: 'listing', id })} />}
    </div>
  );
}
