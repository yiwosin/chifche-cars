import { t } from '../i18n.js';
import { useCallback, useEffect, useState } from 'react';
import { api, birr, ago, errText, toast, haptic, openTg } from '../lib.js';
import { useApp, Icon, Btn, StatusChip, Seg, Loader, Empty, Sheet, Field, Row } from '../ui.jsx';
import { BookingRow } from './Listing.jsx';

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
              <Btn size="sm" icon="check" disabled={busy} onClick={() => go(`offers/${o.id}/respond`, { action: 'accept' }, 'Accepted. The buyer was notified.')}>{t('Accept')}</Btn>
              {o.amount < o.listing.price && <Btn size="sm" kind="ghost" disabled={busy} onClick={() => setCounter(String(Math.round((o.amount + o.listing.price) / 200) * 100))}>{t('Counter')}</Btn>}
              <Btn size="sm" kind="ghost" disabled={busy} onClick={() => go(`offers/${o.id}/respond`, { action: 'decline' })}>{t('Decline')}</Btn>
            </>
          )}
          {side === 'sent' && o.status === 'countered' && (
            <>
              <Btn size="sm" icon="check" disabled={busy} onClick={() => go(`offers/${o.id}/respond`, { action: 'accept' }, 'Accepted. The seller was notified.')}>Accept {birr(o.counter_amount)}</Btn>
              <Btn size="sm" kind="ghost" disabled={busy} onClick={() => go(`offers/${o.id}/respond`, { action: 'decline' })}>{t('Decline')}</Btn>
            </>
          )}
          {side === 'sent' && o.status === 'pending' && (
            <Btn size="sm" kind="ghost" disabled={busy} onClick={() => go(`offers/${o.id}/withdraw`)}>{t('Withdraw')}</Btn>
          )}
          {o.status === 'accepted' && other?.username && (
            <Btn size="sm" icon="chat" onClick={() => openTg(`https://t.me/${other.username}`)}>Message {other.name}</Btn>
          )}
          {o.status === 'accepted' && !other?.username && side === 'sent' && (
            <Btn size="sm" kind="ghost" onClick={() => nav.push({ s: 'listing', id: o.listing_id })}>{t('See seller contact')}</Btn>
          )}
        </div>
      )}
      <Sheet open={counter !== null} onClose={() => setCounter(null)} title="Counter-offer">
        <p className="muted">They offered {birr(o.amount)}. Asking price is {birr(o.listing?.price)}.</p>
        <Field label="Your counter (birr)"><input inputMode="numeric" autoFocus value={counter || ''} onChange={(e) => setCounter(e.target.value.replace(/\D/g, ''))} /></Field>
        <Btn className="wide" disabled={busy || !counter} onClick={() => go(`offers/${o.id}/respond`, { action: 'counter', amount: counter }, 'Counter-offer sent.')}>{t('Send counter')}</Btn>
      </Sheet>
    </div>
  );
}

// A booking the renter made.
function MyBookingRow({ b, onDone }) {
  const { nav } = useApp();
  const [busy, setBusy] = useState(false);
  const fmt = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const cancel = async () => {
    setBusy(true);
    try { await api(`bookings/${b.id}/cancel`, { method: 'POST' }); haptic(); toast('Cancelled.'); onDone(); } catch (e) { toast(errText(e)); }
    setBusy(false);
  };
  return (
    <div className="offer">
      <Row img={b.listing?.photos?.[0] || ''} title={b.listing?.title} onClick={() => nav.push({ s: 'listing', id: b.listing_id })}
        sub={`${fmt(b.start_date)}${b.end_date !== b.start_date ? ` – ${fmt(b.end_date)}` : ''}${b.quote ? ` · about ${birr(b.quote)}` : ''}`} right={<StatusChip s={b.status} />}>
        {b.owner_note && <div className="quote">“{b.owner_note}”</div>}
      </Row>
      {['requested', 'accepted'].includes(b.status) && (
        <div className="offer-actions">
          {b.status === 'accepted' && b.owner?.username && <Btn size="sm" icon="chat" onClick={() => openTg(`https://t.me/${b.owner.username}`)}>Message {b.owner.name}</Btn>}
          <Btn size="sm" kind="ghost" disabled={busy} onClick={cancel}>{t('Cancel')}</Btn>
        </div>
      )}
    </div>
  );
}

function Rentals() {
  const { nav } = useApp();
  const [side, setSide] = useState('received');
  const [data, setData] = useState(null);
  const load = useCallback(() => api('bookings').then(setData).catch((e) => { toast(errText(e)); setData({ received: [], sent: [] }); }), []);
  useEffect(() => { load(); }, [load]);
  const list = data?.[side] || [];
  const waiting = (data?.received || []).filter((b) => b.status === 'requested').length;
  return (
    <>
      <Seg value={side} onChange={setSide} options={[['received', `Requests for my cars${waiting ? ` (${waiting})` : ''}`], ['sent', 'My bookings']]} />
      {!data ? <Loader /> : list.length === 0 ? (
        <Empty icon="calendar" title={side === 'received' ? 'No booking requests yet' : 'No bookings yet'}>
          {side === 'received' ? 'When someone wants to rent your car, their request shows up here and in Telegram.' : 'Find a car in the Rent tab and pick your dates.'}
        </Empty>
      ) : (
        <div className="list">
          {list.map((b) => (side === 'received'
            ? <div key={b.id} className="booking-group"><button className="link-row" onClick={() => nav.push({ s: 'listing', id: b.listing_id })}><Icon n="key" size={15} />{b.listing?.title}</button><BookingRow b={b} onDone={load} /></div>
            : <MyBookingRow key={b.id} b={b} onDone={load} />))}
        </div>
      )}
    </>
  );
}

export default function Offers({ view: viewIn }) {
  const { me } = useApp();
  const [view, setView] = useState(viewIn || (me.bookings_waiting && !me.offers_waiting ? 'rentals' : 'offers'));
  return (
    <div className="page">
      <h1 className="page-title">{view === 'rentals' ? 'Rentals' : 'Offers'}</h1>
      <Seg value={view} onChange={setView} options={[['offers', `Offers${me.offers_waiting ? ` (${me.offers_waiting})` : ''}`], ['rentals', `Rentals${me.bookings_waiting ? ` (${me.bookings_waiting})` : ''}`]]} />
      {view === 'rentals' ? <Rentals /> : <OffersList />}
    </div>
  );
}

function OffersList() {
  const [side, setSide] = useState('received');
  const [data, setData] = useState(null);
  const load = useCallback(() => api('offers').then(setData).catch((e) => { toast(errText(e)); setData({ received: [], sent: [] }); }), []);
  useEffect(() => { load(); }, [load]);
  const list = data?.[side] || [];
  const waiting = (k, st) => (data?.[k] || []).filter((o) => o.status === st && o.listing?.status === 'approved').length;
  return (
    <>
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
    </>
  );
}
