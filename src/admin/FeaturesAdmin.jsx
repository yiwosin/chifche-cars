// Admin → Features: an on/off switch for every growth and trust feature, plus the queues and lists they need.
import { useEffect, useRef, useState } from 'react';
import { api, qs, birr, num, dateTime, errText, toast, haptic, confirmBox, userCan } from '../lib.js';
import { FEATURE_TAB_PERMS } from '../../lib/staff.js';
import { useApp, Icon, Btn, Badge, StatusChip, Loader, Empty, Field, Toggle, Seg, Sheet } from '../ui.jsx';
import { FEATURES, FEATURE_GROUPS, REQUEST_TYPES, REQUEST_STATUS, requestLabel } from '../../lib/featureList.js';

const PARTS = [
  ['switches', 'Switches'], ['requests', 'Requests'], ['chargers', 'Chargers'], ['garages', 'Partner garages'], ['people', 'Brokers & staff'],
  ['payments', 'Payments'], ['channels', 'Channels'], ['market', 'Market prices'], ['cards', 'Price cards'], ['api', 'API & leads'],
];
const call = async (path, body, msg, then) => { try { await api(path, { method: 'POST', body }); haptic(); if (msg) toast(msg); then?.(); } catch (e) { toast(errText(e)); } };

export default function FeaturesAdmin() {
  const { me } = useApp();
  const parts = PARTS.filter(([k]) => me.user.is_admin || (FEATURE_TAB_PERMS[k] && userCan(me.user, FEATURE_TAB_PERMS[k])));
  const [part, setPart] = useState(parts[0]?.[0] || 'switches');
  if (!parts.length) return <Empty icon="lock" title="Nothing here for your role" />;
  return (
    <div className="feat-admin">
      <div className="chips scroll">{parts.map(([k, l]) => <button key={k} className={`chip ${part === k ? 'on' : ''}`} onClick={() => setPart(k)}>{l}</button>)}</div>
      {part === 'switches' && <Switches />}
      {part === 'requests' && <RequestsAdmin />}
      {part === 'chargers' && <ChargersAdmin />}
      {part === 'garages' && <GaragesPartner />}
      {part === 'people' && <People />}
      {part === 'payments' && <Payments />}
      {part === 'channels' && <Channels />}
      {part === 'market' && <MarketAdmin />}
      {part === 'cards' && <PriceCards />}
      {part === 'api' && <ApiLeads />}
    </div>
  );
}

const NUMS = [
  ['price_battery_check', 'Battery test price (birr)'], ['price_garage_check', 'Garage check default price (birr)'], ['price_pro_month', 'Broker Pro, 30 days (birr)'], ['price_pro_3months', 'Broker Pro, 90 days (birr, 0 = hide)'],
  ['price_boost_week', 'Paid boost price (birr)'], ['boost_days', 'Paid boost length (days)'], ['price_paperwork', 'Paperwork runner price (birr)'],
  ['battery_valid_days', 'Battery Passport valid for (days)'], ['share_boost_views', 'Share link opens for a free boost'], ['reserve_hours', 'Reservation length (hours)'],
];
function Switches() {
  const { reloadMe } = useApp();
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('admin/settings').then(({ _links, ...r }) => setS({ ...r, packages: (r.diaspora_packages || []).map((p) => [p.name, p.days, p.price, p.includes].join(' | ')).join('\n') })).catch((e) => toast(errText(e))); }, []);
  if (!s) return <Loader />;
  const on = (k) => s.features?.[k] !== false;
  const flip = (k, v) => setS({ ...s, features: { ...s.features, [k]: v } });
  const all = (v) => setS({ ...s, features: Object.fromEntries(FEATURES.map(([k]) => [k, v])) });
  const save = async () => {
    setBusy(true);
    const diaspora_packages = s.packages.split('\n').map((line) => { const [name, days, price, includes] = line.split('|').map((x) => x.trim()); return { name, days, price: String(price || '').replace(/\D/g, ''), includes }; }).filter((p) => p.name);
    const body = { features: Object.fromEntries(FEATURES.map(([k]) => [k, on(k)])), diaspora_packages };
    for (const [k] of NUMS) body[k] = s[k];
    for (const k of ['chassis_required', 'proof_required', 'channel_bot_pro_only', 'insurers', 'installers', 'pay_instructions', 'extra_models']) body[k] = s[k];
    await call('admin/settings', body, 'Saved. The app updates for everyone now.', reloadMe);
    setBusy(false);
  };
  const count = FEATURES.filter(([k]) => on(k)).length;
  return (
    <div className="settings">
      <div className="page-head"><p className="muted">{count} of {FEATURES.length} features on. Switched-off features disappear from the app, the bot and the API.</p>
        <div className="btn-row"><Btn size="sm" kind="ghost" onClick={() => all(true)}>All on</Btn><Btn size="sm" kind="ghost" onClick={() => all(false)}>All off</Btn></div></div>
      {FEATURE_GROUPS.map(([g, label]) => (
        <section key={g} className="block">
          <h2>{label}</h2>
          {FEATURES.filter((f) => f[1] === g).map(([k, , title, desc]) => <Toggle key={k} label={title} hint={desc} checked={on(k)} onChange={(v) => flip(k, v)} />)}
        </section>
      ))}
      <section className="block">
        <h2>Rules</h2>
        <Toggle label="Chassis number required for cars for sale" hint="When Mileage Memory is on." checked={s.chassis_required} onChange={(v) => setS({ ...s, chassis_required: v })} />
        <Toggle label="Live photo required" hint="When Live-proof photo is on. Off: optional." checked={s.proof_required} onChange={(v) => setS({ ...s, proof_required: v })} />
        <Toggle label="Channel Bot only for Broker Pro" checked={s.channel_bot_pro_only} onChange={(v) => setS({ ...s, channel_bot_pro_only: v })} />
      </section>
      <section className="block">
        <h2>Prices and numbers</h2>
        <div className="two">{NUMS.map(([k, label]) => <Field key={k} label={label}><input inputMode="numeric" value={s[k] ?? ''} onChange={(e) => setS({ ...s, [k]: e.target.value.replace(/[^\d.]/g, '') })} /></Field>)}</div>
        <Field label="Manual payment instructions" hint="Shown when Chapa isn’t set up (CHAPA_SECRET_KEY in Vercel)."><textarea rows={3} value={s.pay_instructions || ''} onChange={(e) => setS({ ...s, pay_instructions: e.target.value })} /></Field>
        <Field label="Insurance partners (shown to buyers)"><input value={s.insurers || ''} onChange={(e) => setS({ ...s, insurers: e.target.value })} placeholder="e.g. Nyala Insurance, Awash Insurance" /></Field>
        <Field label="Home-charger installers (shown to EV buyers)"><input value={s.installers || ''} onChange={(e) => setS({ ...s, installers: e.target.value })} /></Field>
        <Field label="Extra car models" hint="For reading posts when only the model is written. One per line: Make | Model | body (Sedan, SUV, Hatchback, Pickup, Minibus, Truck) | fuel (electric, hybrid or empty) | other spellings, comma separated. About 300 models are built in."><textarea rows={4} value={s.extra_models || ''} onChange={(e) => setS({ ...s, extra_models: e.target.value })} placeholder="BYD | Sealion 08 | SUV | electric | sealion08, sea lion 8" /></Field>
        <Field label="Diaspora packages" hint="One per line: Name | days | price (0 = on request) | what’s included"><textarea rows={4} value={s.packages} onChange={(e) => setS({ ...s, packages: e.target.value })} /></Field>
      </section>
      <Btn className="wide" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Btn>
    </div>
  );
}

function RequestsAdmin() {
  const [type, setType] = useState('');
  const [status, setStatus] = useState('new');
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(null);
  const load = () => api(`admin/requests?${qs({ type, status })}`).then(setRows).catch((e) => { toast(errText(e)); setRows([]); });
  useEffect(() => { setRows(null); load(); }, [type, status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <div className="two">
        <Field label="Type"><select value={type} onChange={(e) => setType(e.target.value)}><option value="">All</option>{REQUEST_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Status"><select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{REQUEST_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      </div>
      {!rows ? <Loader /> : rows.length === 0 ? <Empty icon="list" title="No requests" /> : (
        <div className="list">{rows.map((r) => (
          <button key={r.id} className="block req" onClick={() => setOpen(r)}>
            <div className="grow"><b>{r.label}</b> <span className="muted small">#{r.id} · {dateTime(r.created_at)} · {r.user?.name}{r.user?.username ? ` @${r.user.username}` : ''}</span>
              <div className="small">{r.listing ? r.listing.title : Object.values(r.details || {}).filter((v) => v !== '' && typeof v !== 'boolean').slice(0, 4).join(' · ')}</div></div>
            <StatusChip s={r.status} />
          </button>
        ))}</div>
      )}
      {open && <RequestSheet r={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); load(); }} />}
    </div>
  );
}

function RequestSheet({ r, onClose, onDone }) {
  const [st, setSt] = useState(r.status);
  const [note, setNote] = useState('');
  const [garages, setGarages] = useState([]);
  const [lines, setLines] = useState(() => (r.result?.cars || r.result?.items || []).map((x) => `${x.listing_id} | ${x.price || x.monthly}`).join('\n'));
  const [terms, setTerms] = useState(r.result?.terms || '');
  useEffect(() => { if (['battery_check', 'garage_check'].includes(r.type)) api('admin/partner-garages').then(setGarages).catch(() => {}); }, [r.type]);
  const parse = () => lines.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((x) => x[0]);
  const act = (body, msg) => call(`requests/${r.id}/action`, body, msg, onDone);
  return (
    <Sheet open onClose={onClose} title={`${requestLabel(r.type)} #${r.id}`} wide>
      <p className="small">{r.user?.name}{r.user?.username ? ` · @${r.user.username}` : ''}{r.target ? ` → ${r.target.name}` : ''}{r.listing ? ` · ${r.listing.title} (#${r.listing.id})` : ''}{r.garage ? ` · ${r.garage.name}` : ''}</p>
      <dl className="req-kv">{Object.entries(r.details || {}).map(([k, v]) => <div key={k}><dt>{k.replace(/_/g, ' ')}</dt><dd>{String(v)}</dd></div>)}</dl>
      {Object.keys(r.result || {}).length > 0 && <details><summary className="small">Result</summary><pre className="small pre">{JSON.stringify(r.result, null, 2)}</pre></details>}
      {['battery_check', 'garage_check'].includes(r.type) && (
        <Field label="Garage"><select value={r.garage_id || ''} onChange={(e) => act({ action: 'assign_garage', garage_id: e.target.value }, 'Garage assigned.')}><option value="">None</option>{garages.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
      )}
      {r.type === 'convoy' && (
        <>
          <Field label="Cars: listing id | price for the day (one per line)" hint="Each owner gets a Yes/No message in the bot."><textarea rows={4} value={lines} onChange={(e) => setLines(e.target.value)} placeholder="123 | 6000" /></Field>
          <Btn size="sm" onClick={() => act({ action: 'convoy_cars', cars: parse().map(([listing_id, price]) => ({ listing_id, price })) }, 'Owners asked.')}>Ask the owners</Btn>
        </>
      )}
      {r.type === 'lease' && (
        <>
          <Field label="Vehicles: listing id | monthly price (one per line)"><textarea rows={4} value={lines} onChange={(e) => setLines(e.target.value)} placeholder="123 | 90000" /></Field>
          <Field label="Terms"><textarea rows={3} value={terms} onChange={(e) => setTerms(e.target.value)} placeholder="Driver 8 hours a day, fuel by the client, VAT receipt…" /></Field>
          <Btn size="sm" onClick={() => act({ action: 'proposal', items: parse().map(([listing_id, monthly]) => ({ listing_id, monthly, driver: true })), terms }, 'Proposal sent.')}>Send proposal</Btn>
        </>
      )}
      <div className="two">
        <Field label="Status"><select value={st} onChange={(e) => setSt(e.target.value)}>{REQUEST_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Message to the customer (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
      <Btn className="wide" onClick={() => act({ action: 'status', status: st, note }, 'Updated and the customer was told.')}>Update</Btn>
    </Sheet>
  );
}

function ChargersAdmin() {
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = () => api('admin/chargers').then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  const F = [['name', 'Name'], ['operator', 'Operator', 'EEU, Ethio Telecom…'], ['city', 'City'], ['area', 'Area'], ['power_kw', 'Power (kW)'], ['plugs', 'Plugs', 'GB/T, CCS2'], ['map_url', 'Map link'], ['note', 'Note']];
  return (
    <div>
      <Btn size="sm" icon="plus" onClick={() => setEdit({ city: 'Addis Ababa', active: true })}>Add charger</Btn>
      {!rows ? <Loader /> : rows.length === 0 ? <Empty icon="bolt" title="No chargers yet" /> : (
        <div className="list">{rows.map((c) => (
          <div key={c.id} className="block req"><div className="grow"><b>{c.name}</b> <span className="muted small">{[c.area, c.city].filter(Boolean).join(', ')}{c.power_kw ? ` · ${c.power_kw} kW` : ''}</span>{!c.active && <Badge tone="bad">Hidden</Badge>}</div>
            <Btn size="sm" kind="ghost" icon="edit" onClick={() => setEdit(c)}>Edit</Btn>
            <Btn size="sm" kind="ghost" icon="trash" onClick={async () => { if (await confirmBox(`Delete ${c.name}?`)) { await api(`admin/chargers/${c.id}`, { method: 'DELETE' }).catch((e) => toast(errText(e))); load(); } }} /></div>
        ))}</div>
      )}
      {edit && (
        <Sheet open onClose={() => setEdit(null)} title={edit.id ? 'Edit charger' : 'Add charger'}>
          {F.map(([k, label, ph]) => <Field key={k} label={label}><input value={edit[k] ?? ''} placeholder={ph} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></Field>)}
          <Toggle label="Show in the app" checked={edit.active !== false} onChange={(active) => setEdit({ ...edit, active })} />
          <Btn className="wide" onClick={() => call('admin/chargers', edit, 'Saved.', () => { setEdit(null); load(); })}>Save</Btn>
        </Sheet>
      )}
    </div>
  );
}

function GaragesPartner() {
  const [rows, setRows] = useState(null);
  const load = () => api('admin/partner-garages').then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  const set = (g, patch) => call(`admin/partner-garages/${g.id}`, patch, null, load);
  return (
    <div>
      <p className="muted small">Add garages in the Garages tab, then mark partners here. Add each garage’s staff in “Brokers & staff” (Garage ID) so they get checks in the app.</p>
      {!rows ? <Loader /> : rows.length === 0 ? <Empty icon="wrench" title="No garages yet" /> : rows.map((g) => (
        <section key={g.id} className="block">
          <h3>{g.name} <span className="muted small">ID {g.id} · {[g.area, g.city].filter(Boolean).join(', ')}</span></h3>
          <Toggle label="Battery Passport partner" checked={g.ev_partner} onChange={(v) => set(g, { ev_partner: v })} />
          <Toggle label="Pre-purchase check partner" checked={g.check_partner} onChange={(v) => set(g, { check_partner: v })} />
          <Field label="Check price (birr)"><input inputMode="numeric" defaultValue={g.check_price || ''} onBlur={(e) => set(g, { check_price: e.target.value })} /></Field>
        </section>
      ))}
    </div>
  );
}

function People() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState(null);
  const load = () => api(`admin/people?${qs({ q })}`).then(setRows).catch(() => setRows([]));
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (u, patch, msg) => call(`admin/people/${u.id}`, patch, msg, load);
  return (
    <div>
      <label className="search"><Icon n="search" size={18} /><input type="search" placeholder="Name or @username" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {!q && <p className="muted small">Showing verified brokers, businesses and garage staff. Search to find anyone.</p>}
      {!rows ? <Loader /> : rows.length === 0 ? <Empty icon="user" title="No one found" /> : rows.map((u) => {
        const pro = u.pro_until && new Date(u.pro_until) > new Date();
        return (
          <section key={u.id} className="block">
            <h3>{u.name} <span className="muted small">{u.username ? `@${u.username}` : ''} · ID {u.id}</span> {pro && <Badge tone="brass" icon="star">Pro to {String(u.pro_until).slice(0, 10)}</Badge>}</h3>
            <Toggle label="Verified broker" checked={u.delala_verified} onChange={(v) => set(u, { delala_verified: v })} />
            <Toggle label="Verified business (procurement-ready rentals)" checked={u.business_verified} onChange={(v) => set(u, { business_verified: v })} />
            {u.business_verified && <div className="two"><Field label="Organisation"><input defaultValue={u.org_name} onBlur={(e) => set(u, { org_name: e.target.value })} /></Field><Field label="TIN"><input defaultValue={u.tin} onBlur={(e) => set(u, { tin: e.target.value })} /></Field></div>}
            <div className="two">
              <Field label="Garage staff: garage ID" hint="Empty = not staff"><input inputMode="numeric" defaultValue={u.garage_id || ''} onBlur={(e) => String(e.target.value) !== String(u.garage_id || '') && set(u, { garage_id: e.target.value }, 'Saved.')} /></Field>
              <Field label="Give Pro"><div className="btn-row"><Btn size="sm" kind="ghost" onClick={() => set(u, { pro_days: 30 }, 'Pro for 30 days.')}>30 days</Btn>{pro && <Btn size="sm" kind="ghost" onClick={() => set(u, { pro_days: 0 }, 'Pro removed.')}>Remove</Btn>}</div></Field>
            </div>
          </section>
        );
      })}
    </div>
  );
}

const PAY_LABEL = { pro: 'Broker Pro · 30 days', pro3: 'Broker Pro · 90 days', boost: 'Featured listing', service: 'Service' };
const BANKS = ['Telebirr', 'CBE Birr', 'Commercial Bank of Ethiopia', 'Awash Bank', 'Bank of Abyssinia', 'Dashen Bank', 'M-Pesa', 'Amole', 'Coopay-Ebirr', 'Hibret Bank', 'Wegagen Bank', 'Nib Bank', 'Zemen Bank'];

// Where people send money: shown in the app's pay sheet.
function PayAccounts() {
  const [list, setList] = useState(null);
  const [saved, setSaved] = useState('');
  useEffect(() => { api('admin/settings').then((r) => { const v = r.pay_accounts || []; setList(v); setSaved(JSON.stringify(v)); }).catch(() => setList([])); }, []);
  if (!list) return <Loader />;
  const set = (i, k, v) => setList(list.map((a, j) => (j === i ? { ...a, [k]: v } : a)));
  const dirty = JSON.stringify(list) !== saved;
  const save = async () => {
    const clean = list.filter((a) => a.bank.trim() && a.number.trim());
    await call('admin/settings', { pay_accounts: clean }, 'Accounts saved. People see them when they pay.', () => { setList(clean); setSaved(JSON.stringify(clean)); });
  };
  return (
    <section className="block">
      <h2><Icon n="card" size={16} /> Your accounts</h2>
      <p className="muted small">People pay into one of these, then upload a screenshot. Add Telebirr, CBE or any bank. The number is shown big with a Copy button.</p>
      <datalist id="banks">{BANKS.map((b) => <option key={b} value={b} />)}</datalist>
      {list.map((a, i) => (
        <div key={i} className="account-row">
          <Field label="Bank or wallet"><input list="banks" maxLength={40} value={a.bank} onChange={(e) => set(i, 'bank', e.target.value)} placeholder="Telebirr" /></Field>
          <Field label="Account number"><input maxLength={40} inputMode="numeric" value={a.number} onChange={(e) => set(i, 'number', e.target.value)} placeholder="0911 000 000" /></Field>
          <Field label="Account name"><input maxLength={80} value={a.holder} onChange={(e) => set(i, 'holder', e.target.value)} placeholder="Name on the account" /></Field>
          <Field label="Note (optional)"><input maxLength={120} value={a.note || ''} onChange={(e) => set(i, 'note', e.target.value)} placeholder="e.g. Business account" /></Field>
          <Btn size="sm" kind="ghost" icon="trash" aria-label="Remove account" onClick={() => setList(list.filter((_, j) => j !== i))} />
        </div>
      ))}
      <div className="btn-row">
        {list.length < 10 && <Btn size="sm" kind="ghost" icon="plus" onClick={() => setList([...list, { bank: '', number: '', holder: '', note: '' }])}>Add account</Btn>}
        <Btn size="sm" icon="check" disabled={!dirty} onClick={save}>Save accounts</Btn>
      </div>
      {list.length === 0 && <div className="notice warn small">Add at least one account, or people can’t pay by transfer.</div>}
    </section>
  );
}

function Payments() {
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState('pending');
  const [view, setView] = useState(null);
  const [reject, setReject] = useState(null);
  const [note, setNote] = useState('');
  const load = () => api('admin/payments').then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  const shown = (rows || []).filter((p) => filter === 'all' || p.status === filter);
  const waiting = (rows || []).filter((p) => p.status === 'pending').length;
  return (
    <div>
      <PayAccounts />
      <Seg value={filter} onChange={setFilter} options={[['pending', `To check${waiting ? ` (${waiting})` : ''}`], ['paid', 'Confirmed'], ['rejected', 'Rejected'], ['all', 'All']]} />
      {!rows ? <Loader /> : shown.length === 0 ? <Empty icon="tag" title={filter === 'pending' ? 'Nothing to check' : 'No payments'} /> : (
        <div className="list">{shown.map((p) => (
          <div key={p.id} className="block req">
            {p.receipt_url ? <img className="receipt-thumb" src={p.receipt_url} alt="Receipt" onClick={() => setView(p)} /> : <span className="receipt-thumb" />}
            <div className="grow"><b>{PAY_LABEL[p.purpose] || p.purpose}{p.listing ? `: ${p.listing.title}` : ''}</b> · {birr(p.amount)}
              <div className="small muted">{p.user?.name}{p.user?.username ? ` @${p.user.username}` : ''} · {dateTime(p.created_at)} · {p.method}</div>
              {(p.account || p.reference) && <div className="small">{p.account && <>To <b>{p.account}</b></>}{p.reference ? ` · ref ${p.reference}` : ''}</div>}
              {p.note && <div className="small muted">Reason: {p.note}</div>}
              {p.status === 'pending' && (
                <div className="btn-row">
                  <Btn size="sm" icon="check" onClick={async () => { if (await confirmBox(`Confirm ${birr(p.amount)} from ${p.user?.name || 'this person'}? Check the money is in your account first.`)) call(`admin/payments/${p.id}`, { status: 'paid' }, 'Confirmed and applied.', load); }}>Confirm</Btn>
                  <Btn size="sm" kind="ghost" icon="x" onClick={() => { setReject(p); setNote(''); }}>Reject</Btn>
                </div>
              )}
            </div>
            <StatusChip s={p.status === 'paid' ? 'approved' : p.status === 'pending' ? 'new' : 'rejected'} label={p.status === 'paid' ? 'Confirmed' : p.status === 'pending' ? 'To check' : p.status} />
          </div>
        ))}</div>
      )}
      <Sheet open={!!view} onClose={() => setView(null)} title={view ? `${birr(view.amount)} · ${view.user?.name || ''}` : ''} wide>
        {view && <img src={view.receipt_url} alt="Payment screenshot" style={{ width: '100%', borderRadius: 12 }} />}
      </Sheet>
      <Sheet open={!!reject} onClose={() => setReject(null)} title="Reject payment">
        <Field label="Reason the person will see"><textarea rows={3} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. The amount didn’t arrive in our account." /></Field>
        <Btn className="wide" kind="danger" onClick={() => { call(`admin/payments/${reject.id}`, { status: 'rejected', note }, 'Rejected. They got a message.', load); setReject(null); }}>Reject and tell them</Btn>
      </Sheet>
    </div>
  );
}

function Channels() {
  const { me } = useApp();
  const [rows, setRows] = useState(null);
  const load = () => api('admin/channels').then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  return (
    <div>
      <p className="muted small">Brokers connect a channel by adding @{me.bot} as an admin. Cars they post there become drafts for them to finish. Run /api/setup once after this update so the bot receives channel posts.</p>
      {!rows ? <Loader /> : rows.length === 0 ? <Empty icon="send" title="No channels connected yet" /> : rows.map((c) => (
        <div key={c.chat_id} className="block req"><div className="grow"><b>{c.title}</b> {c.username && <span className="muted small">@{c.username}</span>}
          <div className="small muted">{c.user?.name} · {c.imported} drafts · since {String(c.added_at).slice(0, 10)}</div></div>
          <Toggle label="Active" checked={c.active} onChange={(active) => call(`admin/channels/${c.chat_id}`, { active }, null, load)} /></div>
      ))}
    </div>
  );
}

// Market prices from the web: sources, dealer prices and what was found.
function MarketAdmin() {
  const [d, setD] = useState(null);
  const [edit, setEdit] = useState(null);
  const [dealer, setDealer] = useState({ dealer: '', make: '', model: '', year: '', price: '' });
  const [busy, setBusy] = useState('');
  const load = () => api('admin/market').then(setD).catch((e) => { toast(errText(e)); setD({ sources: [], dealer: [], top: [], total: 0 }); });
  useEffect(() => { load(); }, []);
  const runNow = async (id) => {
    setBusy(id || 'all');
    try {
      const { report } = await api('admin/market/run', { method: 'POST', body: { id } });
      toast(report.map((x) => `${x.name}: ${x.error ? x.error : x.skipped ? 'next time' : `${x.found} prices`}`).join('\n') || 'Nothing to read.');
    } catch (e) { toast(errText(e)); }
    setBusy(''); load();
  };
  if (!d) return <Loader />;
  const web = d.sources.filter((x) => x.kind !== 'dealer');
  return (
    <div>
      <p className="muted small">Every night the server reads the sources not read for 7 days, so each one updates weekly. Before reading a website it checks the site’s robots.txt and skips pages the site asks bots not to read. Only make, model, year, price and mileage are kept, for 6 months. {num(d.total)} prices from the last 60 days.</p>
      <div className="btn-row">
        <Btn size="sm" icon="plus" onClick={() => setEdit({ kind: 'telegram', active: true })}>Add Telegram channel</Btn>
        <Btn size="sm" kind="ghost" icon="plus" onClick={() => setEdit({ kind: 'web', active: true })}>Add website</Btn>
        <Btn size="sm" kind="ghost" icon="trend" disabled={!!busy} onClick={() => runNow(null)}>{busy === 'all' ? 'Reading…' : 'Update all now'}</Btn>
      </div>
      <div className="list">{web.map((x) => (
        <section key={x.id} className="block">
          <h3>{x.name} <Badge>{x.kind === 'telegram' ? 'Telegram' : 'Website'}</Badge>{!x.active && <Badge tone="warn">Off</Badge>}</h3>
          <span className="small muted">{x.url}</span>
          <span className="small">{x.last_run ? `Last read ${dateTime(x.last_run)}: ${x.last_error || `${x.last_found} prices`}` : 'Not read yet.'}</span>
          {x.note && <span className="small muted">{x.note}</span>}
          <div className="btn-row">
            <Toggle label="On" checked={x.active} onChange={(active) => call('admin/market/sources', { ...x, active }, null, load)} />
            <Btn size="sm" kind="ghost" disabled={!!busy} onClick={() => runNow(x.id)}>{busy === x.id ? 'Reading…' : 'Read now'}</Btn>
            <Btn size="sm" kind="ghost" icon="edit" onClick={() => setEdit(x)}>Edit</Btn>
            <Btn size="sm" kind="ghost" icon="trash" onClick={async () => { if (await confirmBox(`Remove ${x.name} and its prices?`)) { await api(`admin/market/sources/${x.id}`, { method: 'DELETE' }).catch((e) => toast(errText(e))); load(); } }} />
          </div>
        </section>
      ))}</div>
      <section className="block">
        <h2>Dealer prices (new cars)</h2>
        <div className="two">
          <Field label="Dealer"><input value={dealer.dealer} onChange={(e) => setDealer({ ...dealer, dealer: e.target.value })} placeholder="e.g. MOENCO" /></Field>
          <Field label="Make"><input value={dealer.make} onChange={(e) => setDealer({ ...dealer, make: e.target.value })} placeholder="BYD" /></Field>
          <Field label="Model"><input value={dealer.model} onChange={(e) => setDealer({ ...dealer, model: e.target.value })} placeholder="Seagull" /></Field>
          <Field label="Year"><input inputMode="numeric" value={dealer.year} onChange={(e) => setDealer({ ...dealer, year: e.target.value })} placeholder="2026" /></Field>
          <Field label="Price (birr)"><input inputMode="numeric" value={dealer.price} onChange={(e) => setDealer({ ...dealer, price: e.target.value.replace(/\D/g, '') })} /></Field>
        </div>
        <Btn size="sm" onClick={() => call('admin/market/dealer', dealer, 'Added.', () => { setDealer({ ...dealer, model: '', price: '' }); load(); })}>Add dealer price</Btn>
        {d.dealer.map((x) => (
          <div key={x.id} className="link-row static"><span className="grow">{x.brand} {x.model} {x.year} · {birr(x.price)}</span>
            <Btn size="sm" kind="ghost" icon="trash" onClick={() => api(`admin/market/dealer/${x.id}`, { method: 'DELETE' }).then(load).catch((e) => toast(errText(e)))} /></div>
        ))}
      </section>
      {d.top.length > 0 && (
        <section className="block">
          <h2>Most-seen models, last 60 days</h2>
          {d.top.map((g) => <div key={`${g.brand}${g.model}${g.years}`} className="link-row static"><span className="grow">{g.brand} {g.model} · {g.years} · {g.count} cars</span><b>{birr(g.median)}</b></div>)}
        </section>
      )}
      {edit && (
        <Sheet open onClose={() => setEdit(null)} title={edit.kind === 'telegram' ? 'Telegram channel' : 'Website'}>
          <Field label="Name"><input value={edit.name || ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          {edit.kind === 'telegram'
            ? <Field label="Channel" hint="A public channel: @name or its t.me link."><input value={edit.url || ''} onChange={(e) => setEdit({ ...edit, url: e.target.value })} placeholder="@channelname" /></Field>
            : <>
              <Field label="Page addresses" hint="One or more listing pages, separated by spaces."><textarea rows={2} value={edit.url || ''} onChange={(e) => setEdit({ ...edit, url: e.target.value })} placeholder="https://example.et/cars" /></Field>
              <Field label="Listing link pattern (optional)" hint="Part of the address every car ad link has, e.g. /cars/ . Leave empty to guess."><input value={edit.link_re || ''} onChange={(e) => setEdit({ ...edit, link_re: e.target.value })} /></Field>
            </>}
          <Toggle label="On" checked={edit.active !== false} onChange={(active) => setEdit({ ...edit, active })} />
          <Btn className="wide" onClick={() => call('admin/market/sources', edit, 'Saved.', () => { setEdit(null); load(); })}>Save</Btn>
        </Sheet>
      )}
    </div>
  );
}

// Weekly price cards drawn in the browser, then posted to the channel.
function PriceCards() {
  const [data, setData] = useState(null);
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('price-index').then(setData).catch((e) => { toast(errText(e)); setData({ items: [] }); }); }, []);
  const items = (data?.items || data?.rows || data || []).slice?.(0, 6) || [];
  useEffect(() => {
    const c = ref.current;
    if (!c || !items.length) return;
    const x = c.getContext('2d');
    c.width = 1080; c.height = 1350;
    x.fillStyle = '#0E1525'; x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = '#2563EB'; x.fillRect(0, 0, 1080, 14);
    x.fillStyle = '#fff'; x.font = '800 64px "Plus Jakarta Sans", sans-serif'; x.fillText('Weekly price index', 72, 150);
    x.fillStyle = '#8fa0c4'; x.font = '600 34px "Plus Jakarta Sans", sans-serif'; x.fillText(`Mekina360 · ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, 72, 210);
    items.forEach((it, i) => {
      const y = 280 + i * 165;
      x.fillStyle = '#16203a'; x.beginPath(); x.roundRect(60, y, 960, 140, 28); x.fill();
      x.fillStyle = '#fff'; x.font = '700 42px "Plus Jakarta Sans", sans-serif'; x.fillText(String(it.name || it.label || `${it.brand || ''} ${it.model || ''}`).slice(0, 26), 100, y + 62);
      x.fillStyle = '#8fa0c4'; x.font = '500 30px "Plus Jakarta Sans", sans-serif'; x.fillText(`${it.count || it.n || ''} cars${it.change != null ? ` · ${it.change > 0 ? '+' : ''}${it.change}% vs the month before` : ''}`, 100, y + 108);
      x.fillStyle = '#60a5fa'; x.font = '800 44px "Plus Jakarta Sans", sans-serif'; x.textAlign = 'right';
      x.fillText(`${num(it.median || it.price || it.asking || 0)} birr`, 980, y + 85); x.textAlign = 'left';
    });
    x.fillStyle = '#8fa0c4'; x.font = '500 28px "Plus Jakarta Sans", sans-serif'; x.fillText('Median asking price of live listings. Check yours: “What is my car worth?” in the app.', 72, 1300);
  }, [items.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const post = async () => {
    setBusy(true);
    try {
      const { url } = await api('upload', { method: 'POST', body: { data: ref.current.toDataURL('image/jpeg', 0.92), purpose: 'broadcast' } });
      await api('admin/price-card', { method: 'POST', body: { url, caption: '📊 <b>Weekly price index</b>\nMedian asking prices on Mekina360 this week.' } });
      toast('Posted to the channel.');
    } catch (e) { toast(errText(e)); }
    setBusy(false);
  };
  if (!data) return <Loader />;
  if (!items.length) return <Empty icon="chart" title="Not enough listings yet for a price index" />;
  return (
    <div>
      <canvas ref={ref} className="price-card" />
      <div className="btn-row">
        <Btn icon="download" kind="ghost" onClick={() => { const a = document.createElement('a'); a.href = ref.current.toDataURL('image/png'); a.download = 'Mekina360 price index.png'; a.click(); }}>Download</Btn>
        <Btn icon="send" disabled={busy} onClick={post}>Post to the channel</Btn>
      </div>
    </div>
  );
}

function ApiLeads() {
  const [keys, setKeys] = useState(null);
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState('');
  const load = () => api('admin/api-keys').then(setKeys).catch(() => setKeys([]));
  useEffect(() => { load(); }, []);
  const create = async () => { try { const r = await api('admin/api-keys', { method: 'POST', body: { name } }); setFresh(r.key); setName(''); load(); } catch (e) { toast(errText(e)); } };
  const leads = async () => {
    try {
      const rows = await api('admin/finance-leads');
      if (!rows.length) return toast('No finance leads yet.');
      const cols = Object.keys(rows[0]);
      const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'Mekina360 finance leads.csv'; a.click();
    } catch (e) { toast(errText(e)); }
  };
  return (
    <div>
      <section className="block">
        <h2>Valuation API for banks</h2>
        <p className="small">Partners call <code>GET /api/v1/valuation?make=Toyota&amp;model=Vitz&amp;year=2014&amp;mileage=98000</code> with the header <code>x-api-key</code>.</p>
        <div className="btn-row"><input placeholder="Partner name, e.g. Awash Bank" value={name} onChange={(e) => setName(e.target.value)} /><Btn size="sm" disabled={name.length < 2} onClick={create}>Create key</Btn></div>
        {fresh && <div className="notice warn small">Copy this key now; it won’t be shown again:<br /><code className="code">{fresh}</code></div>}
        {!keys ? <Loader /> : keys.map((k) => (
          <div key={k.id} className="link-row static"><span className="grow">{k.name} · {num(k.calls)} calls{k.last_used ? ` · last ${dateTime(k.last_used)}` : ''}</span>
            <Toggle label="Active" checked={k.active} onChange={(active) => call(`admin/api-keys/${k.id}`, { active }, null, load)} /></div>
        ))}
      </section>
      <section className="block">
        <h2>Finance leads</h2>
        <p className="small">Loan requests from the calculator, for partner banks and leasing companies.</p>
        <Btn size="sm" icon="download" onClick={leads}>Download CSV</Btn>
      </section>
    </div>
  );
}

// Shown on a listing in Admin → Listings when it has a live photo.
export function ProofCheck({ l, onDone }) {
  if (!l.proof_photo) return null;
  return (
    <div className="proof-check">
      <a href={l.proof_photo} target="_blank" rel="noreferrer"><img src={l.proof_photo} alt="Live photo" /></a>
      <span className="small">Code should read <b className="code">{l.proof_code || '—'}</b></span>
      <Toggle label="Live photo checked" checked={l.proof_ok} onChange={(proof_ok) => api(`listings/${l.id}`, { method: 'PATCH', body: { proof_ok } }).then(onDone).catch((e) => toast(errText(e)))} />
      {l.mileage_flag && <Badge tone="warn" icon="flag">{l.mileage_flag}</Badge>}
      {l.group_id && <Badge tone="warn" icon="list">Same car as #{l.group_id}</Badge>}
    </div>
  );
}
