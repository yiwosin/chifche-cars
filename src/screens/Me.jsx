import { t } from '../i18n.js';
import { useEffect, useState } from 'react';
import { api, birr, dateTime, errText, toast, openTg, confirmBox, tg, setSession, userCan } from '../lib.js';
import { roleLabel } from '../../lib/staff.js';
import { InstallApp } from './Login.jsx';
import { useApp, Icon, Btn, Badge, StatusChip, Loader, Empty, Row, Avatar, Seg } from '../ui.jsx';
import { meLinks } from './Features.jsx';

// What visitors see on the website before they log in: the free tools, login and the app install.
function GuestMe() {
  const { me, nav, askLogin } = useApp();
  const tools = [
    ['globe', t('Language') === 'Language' ? 'Language · ቋንቋ' : 'ቋንቋ · Language', () => window.dispatchEvent(new CustomEvent('mekina360:lang'))],
    ['tag', 'What’s my car worth?', () => nav.push({ s: 'value' })],
    ['book', 'Price guide', () => nav.push({ s: 'guide' })],
    ['calc', 'Loan and running-cost calculators', () => nav.push({ s: 'calc' })],
    ['wrench', 'Garages for electric cars', () => nav.push({ s: 'garages' })],
    ...(me.settings.support_username ? [['chat', 'Contact support', () => openTg(`https://t.me/${me.settings.support_username.replace('@', '')}`)]] : []),
  ];
  return (
    <div className="page">
      <div className="empty login-card">
        <span className="empty-ic"><Icon n="user" size={26} /></span>
        <h3>{t('Welcome to Mekina360')}</h3>
        <p>Log in with your Telegram account to save cars, make offers, book rentals and sell your car. It’s free.</p>
        <Btn icon="send" onClick={() => askLogin()}>{t('Log in with Telegram')}</Btn>
      </div>
      <InstallApp />
      <div className="menu">
        {tools.map(([ic, label, fn]) => (
          <button key={label} onClick={fn}><Icon n={ic} size={18} /><span className="grow">{t(label)}</span><Icon n="chevron" size={16} /></button>
        ))}
        {me.bot && <button onClick={() => openTg(`https://t.me/${me.bot}`)}><Icon n="send" size={18} /><span className="grow">{t('Open in Telegram')}</span><Icon n="chevron" size={16} /></button>}
      </div>
    </div>
  );
}

export default function Me() {
  const { guest } = useApp();
  return guest ? <GuestMe /> : <MyAccount />;
}

function MyAccount() {
  const { me, nav, reloadMe } = useApp();
  const u = me.user;
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState('active');
  useEffect(() => { api('my/listings').then(setItems).catch((e) => { toast(errText(e)); setItems([]); }); }, []);

  const shown = (items || []).filter((l) => (filter === 'active' ? ['approved', 'pending', 'rejected', 'paused'].includes(l.status) : l.status === 'sold'));
  const links = [
    ['globe', t('Language') === 'Language' ? 'Language · ቋንቋ' : 'ቋንቋ · Language', () => window.dispatchEvent(new CustomEvent('mekina360:lang'))],
    ['user', 'My public profile', () => nav.push({ s: 'profile', id: u.id })],
    ['receipt', 'My payments', () => nav.push({ s: 'payments' })],
    ['tag', `My offers${me.offers_waiting ? ` · ${me.offers_waiting} waiting` : ''}`, () => nav.push({ s: 'offers', view: 'offers' })],
    ['calendar', `Rentals and bookings${me.bookings_waiting ? ` · ${me.bookings_waiting} waiting` : ''}`, () => nav.push({ s: 'offers', view: 'rentals' })],
    ['tag', 'What’s my car worth?', () => nav.push({ s: 'value' })],
    ['book', 'Price guide', () => nav.push({ s: 'guide' })],
    ['calc', 'Loan and running-cost calculators', () => nav.push({ s: 'calc' })],
    ['wrench', 'Garages for electric cars', () => nav.push({ s: 'garages' })],
    ['eye', 'Clear my browsing history', async () => {
      if (!(await confirmBox('Clear your browsing history? Your “For you” feed and “Recently viewed” will start fresh.'))) return;
      try { await api('my/history', { method: 'DELETE' }); toast('History cleared.'); } catch (e) { toast(errText(e)); }
    }],
    ...(me.settings.support_username ? [['chat', 'Contact support', () => openTg(`https://t.me/${me.settings.support_username.replace('@', '')}`)]] : []),
    ...meLinks(me, nav, (k) => me.settings.features?.[k] !== false),
    ...(userCan(u, 'any') ? [['chart', u.is_admin ? 'Admin dashboard' : 'Staff dashboard', () => nav.push({ s: 'admin' })]] : []),
    ...(!tg ? [['logout', 'Log out', async () => {
      if (!(await confirmBox('Log out of Mekina360 on this device?'))) return;
      setSession(''); reloadMe();
    }]] : []),
  ];

  return (
    <div className="page">
      <section className="me-head">
        <Avatar name={u.name} size={56} />
        <div className="grow">
          <h1>{u.name}</h1>
          <div className="tags">
            {u.username && <Badge>@{u.username}</Badge>}
            {u.verified && <Badge tone="ok" icon="shield">{t('Verified seller')}</Badge>}
            {u.delala_verified && <Badge tone="ok" icon="user">{t('Verified broker')}</Badge>}
            {u.pro && <Badge tone="brass" icon="star">Pro</Badge>}
            {u.business_verified && <Badge tone="ok" icon="shield">Procurement-ready</Badge>}
            {u.garage_id && <Badge icon="wrench">Garage staff</Badge>}
            {u.is_admin && <Badge tone="brass" icon="gear">Admin</Badge>}
            {!u.is_admin && u.staff_role && <Badge tone="info" icon="gear">{u.staff_role === 'custom' ? 'Staff' : roleLabel(u.staff_role)}</Badge>}
            {u.has_phone ? <Badge tone="ok" icon="phone">{t('Phone verified')}</Badge> : <Badge tone="warn" icon="phone">{t('Phone not verified')}</Badge>}
          </div>
        </div>
      </section>
      {!u.has_phone && (
        <div className="notice warn">
          Share your phone number with the bot to start selling.
          <button className="link" onClick={() => openTg(`https://t.me/${me.bot}?start=phone`)}>{t('Open the bot')}</button>
        </div>
      )}

      {!tg && <InstallApp />}
      <div className="menu">
        {links.map(([ic, label, fn]) => (
          <button key={label} onClick={fn}><Icon n={ic} size={18} /><span className="grow">{t(label)}</span><Icon n="chevron" size={16} /></button>
        ))}
      </div>

      <div className="page-head">
        <h2>{t('My listings')}</h2>
        <Btn size="sm" icon="plus" onClick={() => nav.tab('sell')}>{t('New')}</Btn>
      </div>
      <Seg value={filter} onChange={setFilter} options={[['active', 'Active'], ['sold', 'Sold']]} />
      {items === null ? <Loader /> : shown.length === 0 ? (
        <Empty icon="tag" title={filter === 'active' ? 'Nothing listed yet' : 'No sales yet'}>
          {filter === 'active' && <Btn kind="ghost" onClick={() => nav.tab('sell')}>{t('Sell your first car')}</Btn>}
        </Empty>
      ) : (
        <div className="list">
          {shown.map((l) => (
            <Row key={l.id} img={l.photos[0]} title={l.title} onClick={() => nav.push({ s: 'listing', id: l.id })}
              sub={`${l.kind === 'rent' ? `For rent · ${birr(l.price)}/day` : birr(l.status === 'sold' ? l.sold_price || l.price : l.price)} · ${l.views} view${l.views === 1 ? '' : 's'}`}
              right={<StatusChip s={l.status} />}>
              <div className="tags">
                {l.pending_offers > 0 && <Badge tone="brass" icon="chat">{l.pending_offers} new offer{l.pending_offers > 1 ? 's' : ''}</Badge>}
                {l.status === 'rejected' && <Badge tone="bad">{t('Edit to resubmit')}</Badge>}
              </div>
            </Row>
          ))}
        </div>
      )}
    </div>
  );
}
