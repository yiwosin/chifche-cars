import { useCallback, useEffect, useState } from 'react';
import { api, qs, birr, ago, errText, toast, haptic, confirmBox, openTg, km } from '../lib.js';
import { useApp, Btn, Chips, Seg, Loader, Empty, Sheet, Field, Badge, Avatar, StatusChip } from '../ui.jsx';

const BLANK = { title: '', category: '', make: '', model: '', year_min: '', year_max: '', max_mileage: '', keywords: '', max_price: '', area: '' };

export default function Wanted({ mine, compose }) {
  const { me, nav } = useApp();
  const [view, setView] = useState(mine ? 'mine' : 'all');
  const [cat, setCat] = useState('');
  const [items, setItems] = useState(null);
  const [open, setOpen] = useState(!!compose);
  const [f, setF] = useState(BLANK);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setItems(null);
    api(`wanted?${qs({ cat, mine: view === 'mine' ? 1 : '' })}`).then(setItems).catch((e) => { toast(errText(e)); setItems([]); });
  }, [cat, view]);
  useEffect(() => { load(); }, [load]);

  const post = async () => {
    setBusy(true);
    try { await api('wanted', { method: 'POST', body: f }); haptic(); toast('Posted. We’ll message you when a matching car is listed.'); setOpen(false); setF(BLANK); setView('mine'); load(); }
    catch (e) { haptic('error'); toast(errText(e)); }
    setBusy(false);
  };
  const close = async (w) => {
    if (!(await confirmBox('Close this request? You’ll stop getting alerts for it.'))) return;
    try { await api(`wanted/${w.id}`, { method: 'DELETE' }); load(); } catch (e) { toast(errText(e)); }
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="page-title">Wanted</h1>
        <Btn size="sm" icon="plus" onClick={() => setOpen(true)}>Post a request</Btn>
      </div>
      <p className="muted">Tell sellers what you’re looking for. We message you on Telegram the moment a matching car is approved.</p>
      <Seg value={view} onChange={setView} options={[['all', 'All requests'], ['mine', 'My requests']]} />
      {view === 'all' && <Chips value={cat} onChange={setCat} options={me.settings.categories} />}

      {items === null ? <Loader /> : items.length === 0 ? (
        <Empty icon="bell" title={view === 'mine' ? 'No requests yet' : 'No open requests'}>
          {view === 'mine' ? 'Post what you’re looking for and get alerts.' : 'Be the first to post what you need.'}
        </Empty>
      ) : (
        <div className="list">
          {items.map((w) => {
            const mine = w.user_id === me.user.id;
            return (
              <div key={w.id} className="wanted">
                <div className="wanted-top">
                  <Avatar name={w.user?.name} size={36} />
                  <div className="grow">
                    <div className="row-title">{w.title}</div>
                    <div className="muted small">{w.user?.name}{w.user?.verified ? ' ✓' : ''} · {ago(w.created_at)}</div>
                  </div>
                  {mine && <StatusChip s={w.status} />}
                </div>
                <div className="tags">
                  {w.category && <Badge>{w.category}</Badge>}
                  {(w.make || w.model) && <Badge icon="car">{[w.make, w.model].filter(Boolean).join(' ')}</Badge>}
                  {(w.year_min || w.year_max) && <Badge>{w.year_min && w.year_max ? `${w.year_min}–${w.year_max}` : w.year_min ? `${w.year_min} or newer` : `Up to ${w.year_max}`}</Badge>}
                  {w.max_mileage && <Badge icon="road">Under {km(w.max_mileage)}</Badge>}
                  {w.max_price && <Badge tone="brass">Up to {birr(w.max_price)}</Badge>}
                  {w.area && <Badge icon="store">{w.area}</Badge>}
                  {w.keywords && <Badge>“{w.keywords}”</Badge>}
                </div>
                <div className="offer-actions">
                  {mine ? (
                    w.status === 'open' && <Btn size="sm" kind="ghost" onClick={() => close(w)}>Close request</Btn>
                  ) : (
                    <>
                      <Btn size="sm" icon="plus" onClick={() => nav.push({ s: 'sell', prefill: { category: w.category || undefined, brand: w.make, model: w.model } })}>I have this car</Btn>
                      {w.user?.username && <Btn size="sm" kind="ghost" icon="chat" onClick={() => openTg(`https://t.me/${w.user.username}`)}>Message</Btn>}
                    </>
                  )}
                  {!mine && me.user.is_admin && <Btn size="sm" kind="ghost" onClick={() => close(w)}>Close (admin)</Btn>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="What are you looking for?">
        <Field label="Title"><input autoFocus maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Looking for a Toyota Vitz 2010–2014 under 1.5M birr" /></Field>
        <Field label="Category (optional)">
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            <option value="">Any category</option>
            {me.settings.categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <div className="two">
          <Field label="Make (optional)">
            <input list="wanted-makes" maxLength={40} value={f.make} onChange={(e) => setF({ ...f, make: e.target.value })} placeholder="Toyota" />
            <datalist id="wanted-makes">{(me.settings.makes || []).map((m) => <option key={m} value={m} />)}</datalist>
          </Field>
          <Field label="Model (optional)"><input maxLength={60} value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} placeholder="Vitz" /></Field>
        </div>
        <div className="two">
          <Field label="Year from"><input inputMode="numeric" maxLength={4} value={f.year_min} onChange={(e) => setF({ ...f, year_min: e.target.value.replace(/\D/g, '') })} placeholder="2010" /></Field>
          <Field label="Year to"><input inputMode="numeric" maxLength={4} value={f.year_max} onChange={(e) => setF({ ...f, year_max: e.target.value.replace(/\D/g, '') })} placeholder="2014" /></Field>
        </div>
        <div className="two">
          <Field label="Budget up to (birr)"><input inputMode="numeric" placeholder="1500000" value={f.max_price} onChange={(e) => setF({ ...f, max_price: e.target.value.replace(/\D/g, '') })} /></Field>
          <Field label="Mileage up to (km)"><input inputMode="numeric" value={f.max_mileage} onChange={(e) => setF({ ...f, max_mileage: e.target.value.replace(/\D/g, '') })} /></Field>
        </div>
        <Field label="Other keywords (optional)" hint="e.g. “automatic hybrid”. We alert you when a new listing matches everything you filled in."><input maxLength={80} value={f.keywords} onChange={(e) => setF({ ...f, keywords: e.target.value })} /></Field>
        <Field label="Area (optional)"><input maxLength={60} value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} /></Field>
        <Btn className="wide" disabled={busy || f.title.trim().length < 3} onClick={post}>Post request</Btn>
      </Sheet>
    </div>
  );
}
