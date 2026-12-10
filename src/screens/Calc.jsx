import { useState } from 'react';
import { api, birr, errText, toast, haptic, loanPayment, typicalConsumption, monthlyRunningCost, FUELS } from '../lib.js';
import { useApp, Icon, Btn, Field, Seg, Sheet } from '../ui.jsx';

const digits = (v) => String(v ?? '').replace(/\D/g, '');
const money = (v) => (v ? Number(v).toLocaleString('en-US') : '');

// Car loan calculator with a "request financing" form. Used on sale listings and on the Calculators screen.
export function LoanCalc({ price: priceIn, listingId, editablePrice = false }) {
  const { me } = useApp();
  const s = me.settings;
  const minDown = s.loan_min_down ?? 20;
  const [price, setPrice] = useState(String(priceIn || ''));
  const [downPct, setDownPct] = useState(Math.max(minDown, 30));
  const [months, setMonths] = useState(Math.min(36, s.loan_max_months || 60));
  const [rate, setRate] = useState(String(s.loan_rate ?? 15));
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ monthly_income: '', employment: '', note: '' });
  const [busy, setBusy] = useState(false);
  const P = Number(price) || 0;
  const down = Math.round((P * downPct) / 100);
  const loan = P - down;
  const pay = loanPayment(loan, Number(rate), months);
  const interest = pay * months - loan;

  const send = async () => {
    setBusy(true);
    try {
      await api('finance-requests', { method: 'POST', body: { listing_id: listingId, price: P, down_payment: down, months, ...form } });
      haptic(); toast('Request sent. Our team will contact you in Telegram.'); setOpen(false);
    } catch (e) { haptic('error'); toast(errText(e)); }
    setBusy(false);
  };

  return (
    <div className="calc">
      {editablePrice && <Field label="Car price (birr)"><input inputMode="numeric" value={money(price)} onChange={(e) => setPrice(digits(e.target.value).slice(0, 10))} placeholder="1,850,000" /></Field>}
      <Field label={`Down payment: ${downPct}% (${birr(down)})`}>
        <input type="range" min={minDown} max={80} step={5} value={downPct} onChange={(e) => setDownPct(Number(e.target.value))} />
      </Field>
      <Field label={`Loan length: ${months} months (${Math.round((months / 12) * 10) / 10} years)`}>
        <input type="range" min={6} max={s.loan_max_months || 60} step={6} value={months} onChange={(e) => setMonths(Number(e.target.value))} />
      </Field>
      <Field label="Interest rate (% a year)" hint="Rates differ by bank and change often. Ask the lender for theirs.">
        <input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} />
      </Field>
      {P > 0 && (
        <div className="estimate">
          <span className="muted small">About</span>
          <span className="big-num">{birr(pay)} / month</span>
          <span className="muted small">Loan {birr(loan)} · total interest about {birr(Math.max(0, interest))}. An estimate only: banks add fees and decide the final terms.</span>
        </div>
      )}
      {P > 0 && (
        <Btn className="wide" icon="send" onClick={() => setOpen(true)}>Request financing</Btn>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Request car financing">
        <p className="muted">We pass your request to {s.finance_partners ? s.finance_partners : 'our bank and microfinance partners'}. They contact you directly. Nothing is approved until the lender checks your documents.</p>
        <dl className="kv">
          <dt>Car price</dt><dd>{birr(P)}</dd>
          <dt>Down payment</dt><dd>{birr(down)}</dd>
          <dt>Loan length</dt><dd>{months} months</dd>
        </dl>
        <Field label="Monthly income (birr, optional)"><input inputMode="numeric" value={money(form.monthly_income)} onChange={(e) => setForm({ ...form, monthly_income: digits(e.target.value).slice(0, 9) })} /></Field>
        <Field label="Work (optional)"><input maxLength={80} placeholder="e.g. Salaried, own business" value={form.employment} onChange={(e) => setForm({ ...form, employment: e.target.value })} /></Field>
        <Field label="Anything else? (optional)"><textarea rows={3} maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        <p className="muted small">We share your name, Telegram and phone number with the lender for this request only.</p>
        <Btn className="wide" disabled={busy} onClick={send}>Send request</Btn>
      </Sheet>
    </div>
  );
}

// Monthly fuel or charging cost, with an electric comparison. `car` can be a listing or { fuel, engine_size, body_type }.
export function RunningCost({ car }) {
  const { me } = useApp();
  const s = me.settings;
  const typ = typicalConsumption(car);
  const ev = car.fuel === 'electric';
  const [km, setKm] = useState('1500');
  const [per100, setPer100] = useState(String(typ.per100));
  const [where, setWhere] = useState('home');
  const unitPrice = ev ? (where === 'home' ? s.power_home : s.power_public) : car.fuel === 'diesel' ? s.fuel_diesel : s.fuel_petrol;
  const cost = monthlyRunningCost({ kmPerMonth: km, per100, pricePerUnit: unitPrice });
  // The other side of the comparison: a similar-size EV for fuel cars, a 1.5-litre petrol car for EVs.
  const other = ev
    ? monthlyRunningCost({ kmPerMonth: km, per100: typicalConsumption({ ...car, fuel: 'petrol', engine_size: '1.5L' }).per100, pricePerUnit: s.fuel_petrol })
    : monthlyRunningCost({ kmPerMonth: km, per100: typicalConsumption({ ...car, fuel: 'electric' }).per100, pricePerUnit: s.power_home });
  return (
    <div className="calc">
      <div className="two">
        <Field label="Km per month"><input inputMode="numeric" value={money(km)} onChange={(e) => setKm(digits(e.target.value).slice(0, 6))} /></Field>
        <Field label={ev ? 'kWh per 100 km' : 'Litres per 100 km'}><input inputMode="decimal" value={per100} onChange={(e) => setPer100(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} /></Field>
      </div>
      {ev && <Seg value={where} onChange={setWhere} options={[['home', `Home charging (${s.power_home} birr/kWh)`], ['public', `Public chargers (${s.power_public} birr/kWh)`]]} />}
      <div className="estimate">
        <span className="muted small">{ev ? 'Charging' : car.fuel === 'diesel' ? 'Diesel' : 'Fuel'} for {money(km)} km a month</span>
        <span className="big-num">{birr(cost)} / month</span>
        <span className="muted small">
          {ev ? `A 1.5-litre petrol car would cost about ${birr(other)} a month in fuel.` : `A similar electric car would cost about ${birr(other)} a month charged at home.`}
          {' '}Prices: petrol {s.fuel_petrol}, diesel {s.fuel_diesel} birr/litre. Insurance, the annual bolo and repairs are extra.
        </span>
      </div>
    </div>
  );
}

export default function Calc({ tab: tabIn }) {
  const [tab, setTab] = useState(tabIn || 'loan');
  const [fuel, setFuel] = useState('petrol');
  const [engine, setEngine] = useState('1.5L');
  const [body, setBody] = useState('Hatchback');
  return (
    <div className="page form">
      <h1 className="page-title"><Icon n="calc" size={22} /> Calculators</h1>
      <Seg value={tab} onChange={setTab} options={[['loan', 'Car loan'], ['run', 'Running costs']]} />
      {tab === 'loan' ? (
        <>
          <p className="muted">See the monthly payment for a car loan, then send a request to our finance partners.</p>
          <LoanCalc editablePrice />
        </>
      ) : (
        <>
          <p className="muted">Compare what a car costs to run each month: petrol, diesel, hybrid or electric.</p>
          <Field label="Fuel"><Seg value={fuel} onChange={setFuel} options={FUELS} /></Field>
          <div className="two">
            <Field label="Engine size">{fuel === 'electric' ? <input disabled value="Electric" /> : <input value={engine} onChange={(e) => setEngine(e.target.value)} placeholder="1.5L" />}</Field>
            <Field label="Body type">
              <select value={body} onChange={(e) => setBody(e.target.value)}>{['Hatchback', 'Sedan', 'SUV', 'Pickup', 'Minibus'].map((b) => <option key={b}>{b}</option>)}</select>
            </Field>
          </div>
          <RunningCost key={`${fuel}-${engine}-${body}`} car={{ fuel, engine_size: engine, body_type: body }} />
        </>
      )}
    </div>
  );
}
