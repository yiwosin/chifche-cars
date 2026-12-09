import { useEffect, useState } from 'react';
import { api, birr, dateTime, errText, toast, openTg, confirmBox } from '../lib.js';
import { useApp, Icon, Btn, Badge, StatusChip, Loader, Empty, Row, Avatar, Seg } from '../ui.jsx';

export default function Me() {
  const { me, nav } = useApp();
  const u = me.user;
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState('active');
  useEffect(() => { api('my/listings').then(setItems).catch((e) => { toast(errText(e)); setItems([]); }); }, []);

  const shown = (items || []).filter((l) => (filter === 'active' ? ['approved', 'pending', 'rejected'].includes(l.status) : l.status === 'sold'));
  const links = [
    ['heart', 'Saved items', () => nav.push({ s: 'saved' })],
    ['user', 'My public profile', () => nav.push({ s: 'profile', id: u.id })],
    ['tag', `My offers${me.offers_waiting ? ` · ${me.offers_waiting} waiting` : ''}`, () => nav.push({ s: 'offers' })],
    ['bell', 'My wanted requests', () => nav.push({ s: 'wanted', mine: true })],
    ['book', 'Price guide', () => nav.push({ s: 'guide' })],
    ['eye', 'Clear my browsing history', async () => {
      if (!(await confirmBox('Clear your browsing history? Your “For you” feed and “Recently viewed” will start fresh.'))) return;
      try { await api('my/history', { method: 'DELETE' }); toast('History cleared.'); } catch (e) { toast(errText(e)); }
    }],
    ...(me.settings.support_username ? [['chat', 'Contact support', () => openTg(`https://t.me/${me.settings.support_username.replace('@', '')}`)]] : []),
    ...(u.is_admin ? [['chart', 'Admin dashboard', () => nav.push({ s: 'admin' })]] : []),
  ];

  return (
    <div className="page">
      <section className="me-head">
        <Avatar name={u.name} size={56} />
        <div className="grow">
          <h1>{u.name}</h1>
          <div className="tags">
            {u.username && <Badge>@{u.username}</Badge>}
            {u.verified && <Badge tone="ok" icon="shield">Verified seller</Badge>}
            {u.is_admin && <Badge tone="brass" icon="gear">Admin</Badge>}
            {u.has_phone ? <Badge tone="ok" icon="phone">Phone verified</Badge> : <Badge tone="warn" icon="phone">Phone not verified</Badge>}
          </div>
        </div>
      </section>
      {!u.has_phone && (
        <div className="notice warn">
          Share your phone number with the bot to start selling.
          <button className="link" onClick={() => openTg(`https://t.me/${me.bot}?start=phone`)}>Open the bot</button>
        </div>
      )}

      <div className="menu">
        {links.map(([ic, label, fn]) => (
          <button key={label} onClick={fn}><Icon n={ic} size={18} /><span className="grow">{label}</span><Icon n="chevron" size={16} /></button>
        ))}
      </div>

      <div className="page-head">
        <h2>My listings</h2>
        <Btn size="sm" icon="plus" onClick={() => nav.tab('sell')}>New</Btn>
      </div>
      <Seg value={filter} onChange={setFilter} options={[['active', 'Active'], ['sold', 'Sold']]} />
      {items === null ? <Loader /> : shown.length === 0 ? (
        <Empty icon="tag" title={filter === 'active' ? 'Nothing listed yet' : 'No sales yet'}>
          {filter === 'active' && <Btn kind="ghost" onClick={() => nav.tab('sell')}>Sell your first car</Btn>}
        </Empty>
      ) : (
        <div className="list">
          {shown.map((l) => (
            <Row key={l.id} img={l.photos[0]} title={l.title} onClick={() => nav.push({ s: 'listing', id: l.id })}
              sub={`${birr(l.status === 'sold' ? l.sold_price || l.price : l.price)} · ${l.views} view${l.views === 1 ? '' : 's'}`}
              right={<StatusChip s={l.status} />}>
              <div className="tags">
                {l.pending_offers > 0 && <Badge tone="brass" icon="chat">{l.pending_offers} new offer{l.pending_offers > 1 ? 's' : ''}</Badge>}
                {l.tested && <Badge tone="ok" icon="check">Inspected</Badge>}
                {l.inspection?.status === 'requested' && <Badge tone="warn" icon="wrench">Inspection requested</Badge>}
                {l.inspection?.status === 'scheduled' && <Badge tone="info" icon="wrench">Inspection {dateTime(l.inspection.scheduled_at)}</Badge>}
                {l.status === 'rejected' && <Badge tone="bad">Edit to resubmit</Badge>}
              </div>
            </Row>
          ))}
        </div>
      )}
    </div>
  );
}
