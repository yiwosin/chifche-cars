import { useCallback, useEffect, useState } from 'react';
import { api, birr, ago, errText, toast, haptic, openTg } from '../lib.js';
import { useApp, Btn, StatusChip, Seg, Loader, Empty, Sheet, Field, Row } from '../ui.jsx';

export function OfferRow({ o, side, onDone, hideListing }) {
  const { nav, reloadMe } = useApp();
  const [busy, setBusy] = useState(false);
  const [counter, setCounter] = useState(null);
  const other = side === 'received' ? o.buyer : o.seller;
  const go = async (path, body, msg) => {
    setBusy(true);
    try { await api(path, { method: 'POST', body }); haptic(); if (msg) toast(msg); setCounter(null); onDone(); reloadMe(); }
    catch (e) { haptic('error'); toast(errText(e)); }
    setBusy(false);
  };
  const live = o.listing?.status === 'approved';
  return (
    <div className="offer">
      <Row
        img={hideListing ? undefined : o.listing?.photos?.[0] || ''}
        title={hideListing ? `${other?.name || 'User'} offered ${birr(o.amount)}` : o.listing?.title}
        sub={hideListing ? ago(o.created_at) : `${side === 'received' ? `From ${other?.name || 'buyer'}` : `To ${other?.name || 'seller'}`} · ${ago(o.created_at)}`}
        right={<StatusChip s={o.status} />}
        onClick={hideListing ? undefined : () => nav.push({ s: 'listing', id: o.listing_id })}
      >
        {!hideListing && (
          <div className="offer-amounts">
            <strong>{birr(o.amount)}</strong>
            <span className="muted small">asking {birr(o.listing?.price)}</span>
            {o.status === 'countered' && <span className="small">Counter: <strong>{birr(o.counter_amount)}</strong></span>}
          </div>
        )}
        {o.message && <div className="quote">“{o.message}”</div>}
      </Row>
      {live && (
        <div className="offer-actions">
          {side === 'received' && o.status === 'pending' && (
            <>
              <Btn size="sm" icon="check" disabled={busy} onClick={() => go(`offers/${o.id}/respond`, { action: 'accept' }, 'Accepted. The buyer was notified.')}>Accept</Btn>
              {o.amount < o.listing.price && <Btn size="sm" kind="ghost" disabled={busy} onClick={() => setCounter(String(Math.round((o.amount + o.listing.price) / 200) * 100))}>Counter</Btn>}
              <Btn size="sm" kind="ghost" disabled={busy} onClick={() => go(`offers/${o.id}/respond`, { action: 'decline' })}>Decline</Btn>
            </>
          )}
          {side === 'sent' && o.status === 'countered' && (
            <>
              <Btn size="sm" icon="check" disabled={busy} onClick={() => go(`offers/${o.id}/respond`, { action: 'accept' }, 'Accepted. The seller was notified.')}>Accept {birr(o.counter_amount)}</Btn>
              <Btn size="sm" kind="ghost" disabled={busy} onClick={() => go(`offers/${o.id}/respond`, { action: 'decline' })}>Decline</Btn>
            </>
          )}
          {side === 'sent' && o.status === 'pending' && (
            <Btn size="sm" kind="ghost" disabled={busy} onClick={() => go(`offers/${o.id}/withdraw`)}>Withdraw</Btn>
          )}
          {o.status === 'accepted' && other?.username && (
            <Btn size="sm" icon="chat" onClick={() => openTg(`https://t.me/${other.username}`)}>Message {other.name}</Btn>
          )}
          {o.status === 'accepted' && !other?.username && side === 'sent' && (
            <Btn size="sm" kind="ghost" onClick={() => nav.push({ s: 'listing', id: o.listing_id })}>See seller contact</Btn>
          )}
        </div>
      )}
      <Sheet open={counter !== null} onClose={() => setCounter(null)} title="Counter-offer">
        <p className="muted">They offered {birr(o.amount)}. Asking price is {birr(o.listing?.price)}.</p>
        <Field label="Your counter (birr)"><input inputMode="numeric" autoFocus value={counter || ''} onChange={(e) => setCounter(e.target.value.replace(/\D/g, ''))} /></Field>
        <Btn className="wide" disabled={busy || !counter} onClick={() => go(`offers/${o.id}/respond`, { action: 'counter', amount: counter }, 'Counter-offer sent.')}>Send counter</Btn>
      </Sheet>
    </div>
  );
}

export default function Offers() {
  const [side, setSide] = useState('received');
  const [data, setData] = useState(null);
  const load = useCallback(() => api('offers').then(setData).catch((e) => { toast(errText(e)); setData({ received: [], sent: [] }); }), []);
  useEffect(() => { load(); }, [load]);
  const list = data?.[side] || [];
  const waiting = (k, st) => (data?.[k] || []).filter((o) => o.status === st && o.listing?.status === 'approved').length;
  return (
    <div className="page">
      <h1 className="page-title">Offers</h1>
      <Seg value={side} onChange={setSide} options={[
        ['received', `Received${waiting('received', 'pending') ? ` (${waiting('received', 'pending')})` : ''}`],
        ['sent', `Sent${waiting('sent', 'countered') ? ` (${waiting('sent', 'countered')})` : ''}`],
      ]} />
      {!data ? <Loader /> : list.length === 0 ? (
        <Empty icon="chat" title={side === 'received' ? 'No offers yet' : 'You haven’t made any offers'}>
          {side === 'received' ? 'Offers buyers make on your listings show up here.' : 'Open a listing and tap Make offer to negotiate the price.'}
        </Empty>
      ) : (
        <div className="list">{list.map((o) => <OfferRow key={o.id} o={o} side={side} onDone={load} />)}</div>
      )}
    </div>
  );
}
