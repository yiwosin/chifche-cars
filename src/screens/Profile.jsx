import { useEffect, useState } from 'react';
import { api, birr, errText, openTg } from '../lib.js';
import { useApp, Btn, Badge, Loader, Empty, ListingCard, Avatar, Stat, Row } from '../ui.jsx';

export default function Profile({ id }) {
  const { me, nav } = useApp();
  const [u, setU] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { api(`users/${id}`).then(setU).catch(setErr); }, [id]);
  if (err) return <Empty icon="user" title="Profile not available">{errText(err)}</Empty>;
  if (!u) return <Loader />;
  const resp = u.response_hours === null ? '—' : u.response_hours < 1 ? '<1 h' : `${Math.round(u.response_hours)} h`;
  return (
    <div className="page">
      <section className="me-head">
        <Avatar name={u.name} size={64} />
        <div className="grow">
          <h1>{u.name}</h1>
          <div className="tags">
            {u.verified && <Badge tone="ok" icon="shield">Verified seller</Badge>}
            <Badge>Member since {new Date(u.created_at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</Badge>
          </div>
        </div>
      </section>
      <div className="stats four">
        <Stat label="Live" value={u.active} />
        <Stat label="Sold" value={u.sold} />
        <Stat label="Inspected" value={u.tested} />
        <Stat label="Replies in" value={resp} />
      </div>
      {u.username && u.id !== me.user.id && <Btn kind="ghost" icon="chat" className="wide" onClick={() => openTg(`https://t.me/${u.username}`)}>Message {u.name}</Btn>}
      {me.user.is_admin && <Btn kind="ghost" className="wide" onClick={() => nav.push({ s: 'admin', tab: 'users', user: u.id })}>Manage in admin</Btn>}
      <h2>Listings</h2>
      {u.listings.length === 0 ? <Empty icon="tag" title="No live listings" /> : (
        <div className="grid">{u.listings.map((l) => <ListingCard key={l.id} l={l} onOpen={(lid) => nav.push({ s: 'listing', id: lid })} />)}</div>
      )}
      {u.recent_sold.length > 0 && (
        <>
          <h2>Recently sold</h2>
          <div className="list">{u.recent_sold.map((l) => <Row key={l.id} img={l.photos[0]} title={l.title} sub={birr(l.sold_price || l.price)} />)}</div>
        </>
      )}
    </div>
  );
}
