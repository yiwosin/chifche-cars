import { useCallback, useEffect, useRef, useState } from 'react';
import { api, qs, birr, num, ago, dateTime, errText, toast, haptic, confirmBox, openTg, shrink, specLine, birrRange, mileageCheck, rentalDays, userCan } from '../lib.js';
import { TAB_PERMS, roleLabel } from '../../lib/staff.js';
import StaffAdmin from './StaffAdmin.jsx';
import PostMaker from './PostMaker.jsx';
import FeaturesAdmin, { ProofCheck } from './FeaturesAdmin.jsx';
import { useApp, Icon, Btn, Badge, StatusChip, Chips, Loader, Empty, Sheet, Field, Toggle, Stat, Row, Avatar, Seg } from '../ui.jsx';

const SECTIONS = [
  ['overview', 'Overview', 'chart'],
  ['listings', 'Listings', 'tag'],
  ['rentals', 'Rentals', 'key'],
  ['finance', 'Car loans', 'calc'],
  ['garages', 'Garages', 'wrench'],
  ['reports', 'Reports', 'flag'],
  ['community', 'Comments', 'chat'],
  ['users', 'Users', 'user'],
  ['guide', 'Price guide', 'book'],
  ['features', 'Features', 'bolt'],
  ['settings', 'Settings', 'gear'],
  ['broadcast', 'Broadcast', 'megaphone'],
  ['posts', 'Post maker', 'camera'],
  ['staff', 'Staff', 'shield'],
  ['log', 'Activity log', 'list'],
];

function useLoad(fn, deps) {
  const [data, setData] = useState(null);
  const load = useCallback(() => fn().then(setData).catch((e) => { toast(errText(e)); setData((d) => d || []); }), deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  return [data, load, setData];
}

async function doAct(path, body, msg, after) {
  try { await api(path, { method: 'POST', body }); haptic(); if (msg) toast(msg); if (after) await after(); return true; }
  catch (e) { haptic('error'); toast(errText(e)); return false; }
}

export default function Admin({ tab: initial, user }) {
  const { me } = useApp();
  const u0 = me.user;
  // Staff only see the parts they were given (lib/staff.js).
  const sections = SECTIONS.filter(([k]) => u0.is_admin || (TAB_PERMS[k] === 'any' ? userCan(u0, 'any') : TAB_PERMS[k] && userCan(u0, TAB_PERMS[k])));
  const [tab, setTab] = useState(sections.some(([k]) => k === initial) ? initial : sections[0]?.[0] || 'overview');
  const [stats, reloadStats] = useLoad(() => api('admin/stats'), []);
  const badge = { listings: stats?.pending, reports: stats?.reports, community: stats?.flags, rentals: stats?.bookings_waiting, finance: stats?.finance_new };
  return (
    <div className="page admin">
      <h1 className="page-title">{u0.is_admin ? 'Admin dashboard' : `Staff dashboard · ${u0.staff_role === 'custom' ? 'Staff' : roleLabel(u0.staff_role)}`}</h1>
      <div className="admin-tabs">
        {sections.map(([k, l, ic]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); reloadStats(); }}>
            <Icon n={ic} size={16} />{l}{badge[k] > 0 && <span className="dot inline">{badge[k]}</span>}
          </button>
        ))}
      </div>
      {tab === 'overview' && <Overview stats={stats} go={setTab} />}
      {tab === 'listings' && <Listings onChange={reloadStats} />}
      {tab === 'reports' && <Reports onChange={reloadStats} />}
      {tab === 'rentals' && <Bookings onChange={reloadStats} />}
      {tab === 'finance' && <Finance onChange={reloadStats} />}
      {tab === 'garages' && <GaragesAdmin />}
      {tab === 'community' && <Community onChange={reloadStats} />}
      {tab === 'users' && <Users openId={user} />}
      {tab === 'guide' && <Guide />}
      {tab === 'features' && <FeaturesAdmin />}
      {tab === 'settings' && <Settings />}
      {tab === 'broadcast' && <Broadcast />}
      {tab === 'posts' && <PostMaker />}
      {tab === 'log' && <Log />}
      {tab === 'staff' && <StaffAdmin />}
    </div>
  );
}

// ---------- overview ----------
function Overview({ stats: s, go }) {
  const { nav } = useApp();
  if (!s) return <Loader />;
  const max = Math.max(1, ...s.by_category.map((c) => c[1]));
  return (
    <>
      <div className="stats">
        <Stat label="Waiting for review" value={num(s.pending)} tone={s.pending ? 'hot' : ''} onClick={() => go('listings')} />
        <Stat label="Open reports" value={num(s.reports)} tone={s.reports ? 'hot' : ''} onClick={() => go('reports')} />
        <Stat label="Comment reports" value={num(s.flags)} tone={s.flags ? 'hot' : ''} onClick={() => go('community')} />
        <Stat label="Car loan requests" value={num(s.finance_new)} tone={s.finance_new ? 'hot' : ''} onClick={() => go('finance')} />
        <Stat label="Booking requests waiting" value={num(s.bookings_waiting)} onClick={() => go('rentals')} />
        <Stat label="Live listings" value={num(s.live)} />
        <Stat label="Cars for rent" value={num(s.rentals)} />
        <Stat label="Bookings, 7 days" value={num(s.bookings_7d)} />
        <Stat label="Sold, last 30 days" value={num(s.sales_30d)} />
        <Stat label="Sales value, 30 days" value={birr(s.sales_value_30d)} />
        <Stat label="Users" value={num(s.users)} onClick={() => go('users')} />
        <Stat label="New users, 7 days" value={num(s.new_users)} />
        <Stat label="New listings, 7 days" value={num(s.new_listings)} />
        <Stat label="Offers, 7 days" value={num(s.offers_7d)} />
        <Stat label="Sold, all time" value={num(s.sold)} />
        <Stat label="Rejected" value={num(s.rejected)} />
      </div>
      <section className="block">
        <h2>Live listings by category</h2>
        {s.by_category.length === 0 ? <p className="muted">No live listings yet.</p> : (
          <table className="table">
            <tbody>
              {s.by_category.map(([c, n]) => (
                <tr key={c}>
                  <td>{c}</td>
                  <td className="bar-cell"><span className="bar" style={{ width: `${(n / max) * 100}%` }} /></td>
                  <td className="num">{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="block">
        <h2>Most viewed live listings</h2>
        {s.top_viewed.length === 0 ? <p className="muted">Nothing yet.</p> : s.top_viewed.map((l) => (
          <Row key={l.id} title={l.title} sub={birr(l.price)} right={<span className="muted small"><Icon n="eye" size={13} /> {l.views}</span>} onClick={() => nav.push({ s: 'listing', id: l.id })} />
        ))}
      </section>
    </>
  );
}

// ---------- listings ----------
function Listings({ onChange }) {
  const { nav, me } = useApp();
  const [status, setStatus] = useState('pending');
  const [kind, setKind] = useState('');
  const [broker, setBroker] = useState(false);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [reject, setReject] = useState(null);
  const [reason, setReason] = useState('');

  const load = useCallback(() => {
    api(`admin/listings?${qs({ status, q, page, kind, broker: broker ? 1 : '' })}`)
      .then((r) => setData((d) => (page ? { items: [...(d?.items || []), ...r.items], more: r.more } : r)))
      .catch((e) => { toast(errText(e)); setData({ items: [], more: false }); });
  }, [status, q, page, kind, broker]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const refresh = () => { setPage(0); load(); onChange(); };
  const act = (l, action, body, msg) => doAct(`admin/listings/${l.id}/${action}`, body, msg, refresh);

  return (
    <>
      <div className="toolbar">
        <label className="search"><Icon n="search" size={18} /><input type="search" placeholder="Search make, model, year or listing number" value={q} onChange={(e) => { setPage(0); setQ(e.target.value); }} /></label>
      </div>
      <Chips value={status} all={null} onChange={(v) => { setPage(0); setStatus(v || 'all'); }}
        options={[['pending', 'Waiting'], ['approved', 'Live'], ['sold', 'Sold'], ['paused', 'Paused'], ['rejected', 'Rejected'], ['removed', 'Removed'], ['all', 'All']]} />
      <Seg value={kind} onChange={(v) => { setPage(0); setKind(v); }} options={[['', 'Sale and rent'], ['sale', 'For sale'], ['rent', 'For rent']]} />
      <Toggle checked={broker} onChange={(v) => { setPage(0); setBroker(v); }} label="Only broker listings" hint="Cars you imported to sell for their owners." />
      {broker && status === 'pending' && <div className="notice info small">Approve a broker car only after its owner has agreed you can sell it. Open it to see the original ad.</div>}
      {!data ? <Loader /> : data.items.length === 0 ? <Empty icon="tag" title={status === 'pending' ? 'Nothing waiting for review' : 'No listings'} /> : (
        <div className="list">
          {data.items.map((l) => (
            <div key={l.id} className="admin-item">
              <Row img={l.photos[0]} title={`#${l.id} ${l.title}`} onClick={() => nav.push({ s: 'listing', id: l.id })}
                sub={`${l.kind === 'rent' ? `For rent · ${birr(l.price)}/day` : birr(l.price)} · ${[specLine(l), l.category].filter(Boolean).join(' · ')} · ${l.seller?.name}${l.seller?.verified ? ' (verified)' : ''} · ${ago(l.created_at)}`}
                right={<StatusChip s={l.status} />}>
                <div className="tags">
                  {l.featured && <Badge tone="brass" icon="star">Featured</Badge>}
                  {l.broker && <Badge tone="info" icon="user">Broker</Badge>}
                  {l.photos.length < 4 && <Badge tone="warn">{l.photos.length} photo{l.photos.length === 1 ? '' : 's'}</Badge>}
                  {l.kind === 'rent' && <Badge tone="brass" icon="key">For rent</Badge>}
                  {l.kind !== 'rent' && mileageCheck(l, me.settings.low_km_per_year) && <Badge tone="warn" icon="flag">Low km for its age: ~{num(mileageCheck(l, me.settings.low_km_per_year).avg)} km/yr</Badge>}
                  {l.duty === 'free' && <Badge tone="warn">Duty free</Badge>}
                  {l.libre && l.libre !== 'yes' && <Badge tone="warn">{l.libre === 'no' ? 'No libre' : 'Libre not in name'}</Badge>}
                  {l.reject_reason && l.status === 'rejected' && <Badge tone="bad">{l.reject_reason}</Badge>}
                </div>
              </Row>
              <ProofCheck l={l} onDone={refresh} />
              <div className="offer-actions">
                {['pending', 'rejected'].includes(l.status) && <Btn size="sm" icon="check" onClick={() => act(l, 'approve', undefined, 'Approved and posted to the channel.')}>Approve</Btn>}
                {['pending', 'approved'].includes(l.status) && <Btn size="sm" kind="danger" onClick={() => { setReason(''); setReject(l); }}>Reject</Btn>}
                {l.status === 'approved' && <Btn size="sm" kind="ghost" icon="star" onClick={() => act(l, 'feature')}>{l.featured ? 'Unfeature' : 'Feature'}</Btn>}
                {l.status === 'approved' && l.kind !== 'rent' && <Btn size="sm" kind="ghost" onClick={() => doAct(`listings/${l.id}/sold`, {}, 'Marked sold.', refresh)}>Mark sold</Btn>}
                {['approved', 'pending', 'rejected'].includes(l.status) && <Btn size="sm" kind="ghost" icon="trash" onClick={async () => { if (await confirmBox(`Remove “${l.title}”?`)) { try { await api(`listings/${l.id}`, { method: 'DELETE' }); refresh(); } catch (e) { toast(errText(e)); } } }}>Remove</Btn>}
                {['removed', 'sold'].includes(l.status) && <Btn size="sm" kind="ghost" onClick={() => act(l, 'restore', undefined, 'Moved back to review.')}>Restore</Btn>}
                <Btn size="sm" kind="ghost" icon="edit" onClick={() => nav.push({ s: 'sell', edit: l })}>Edit</Btn>
              </div>
            </div>
          ))}
          {data.more && <Btn kind="ghost" className="wide" onClick={() => setPage((p) => p + 1)}>Load more</Btn>}
        </div>
      )}
      <Sheet open={!!reject} onClose={() => setReject(null)} title={`Reject “${reject?.title || ''}”`}>
        <div className="chips wrap">
          {['Photos are unclear or not real', 'Price looks wrong', 'Missing details or papers', 'Mileage or year looks wrong', 'Duplicate listing'].map((r) => (
            <button key={r} className={`chip ${reason === r ? 'on' : ''}`} onClick={() => setReason(r)}>{r}</button>
          ))}
        </div>
        <Field label="Reason the seller will see"><textarea rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <Btn kind="danger" className="wide" onClick={async () => { if (await act(reject, 'reject', { reason }, 'Rejected. The seller was notified.')) setReject(null); }}>Reject</Btn>
      </Sheet>
    </>
  );
}

// ---------- reports ----------
function Reports({ onChange }) {
  const { nav } = useApp();
  const [resolved, setResolved] = useState('0');
  const [items, load] = useLoad(() => api(`admin/reports?resolved=${resolved}`), [resolved]);
  const after = async () => { await load(); onChange(); };
  return (
    <>
      <Chips value={resolved} all={null} onChange={(v) => setResolved(v || '0')} options={[['0', 'Open'], ['1', 'Resolved']]} />
      {!items ? <Loader /> : items.length === 0 ? <Empty icon="flag" title={resolved === '0' ? 'No open reports' : 'No resolved reports'} /> : (
        <div className="list">
          {items.map((r) => (
            <div key={r.id} className="admin-item">
              <Row img={r.listing?.photos?.[0] || ''} title={r.listing?.title || 'Deleted listing'} onClick={() => r.listing && nav.push({ s: 'listing', id: r.listing.id })}
                sub={`Reported by ${r.reporter?.name || 'user'}${r.reporter?.username ? ` (@${r.reporter.username})` : ''} · ${ago(r.created_at)}`}
                right={r.listing && <StatusChip s={r.listing.status} />}>
                <div className="quote">{r.reason || 'No reason given'}</div>
              </Row>
              {!r.resolved && (
                <div className="offer-actions">
                  {r.listing && ['approved', 'pending'].includes(r.listing.status) && (
                    <Btn size="sm" kind="danger" icon="trash" onClick={async () => {
                      if (!(await confirmBox('Remove this listing and resolve the report?'))) return;
                      try { await api(`listings/${r.listing.id}`, { method: 'DELETE' }); await doAct(`admin/reports/${r.id}/resolve`, {}, 'Listing removed.', after); } catch (e) { toast(errText(e)); }
                    }}>Remove listing</Btn>
                  )}
                  <Btn size="sm" kind="ghost" icon="check" onClick={() => doAct(`admin/reports/${r.id}/resolve`, {}, null, after)}>Mark resolved</Btn>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ---------- users ----------
function Users({ openId }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState('new');
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [sel, setSel] = useState(openId || null);
  const [exporting, setExporting] = useState(false);
  const load = useCallback(() => api(`admin/users?${qs({ q, filter, sort, page })}`)
    .then((r) => setData((d) => (page ? { ...r, items: [...(d?.items || []), ...r.items] } : r)))
    .catch((e) => { toast(errText(e)); setData((d) => d || { items: [], total: 0, all: 0, with_phone: 0 }); }), [q, filter, sort, page]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const reset = (fn) => (v) => { setPage(0); fn(v); };
  const exportAll = async () => {
    setExporting(true);
    try { const r = await api('admin/users/export', { method: 'POST' }); haptic(); toast(`Sent a spreadsheet of ${r.count} users to your Telegram chat with the bot.`); }
    catch (e) { toast(errText(e)); }
    setExporting(false);
  };
  return (
    <>
      {data && (
        <div className="stats four">
          <Stat label="Registered users" value={num(data.all)} />
          <Stat label="With phone number" value={num(data.with_phone)} />
          <Stat label="Without phone" value={num(data.all - data.with_phone)} tone={data.all - data.with_phone ? 'hot' : ''} onClick={() => reset(setFilter)('nophone')} />
          <Stat label="Shown below" value={num(data.total)} />
        </div>
      )}
      <div className="toolbar">
        <label className="search"><Icon n="search" size={18} /><input type="search" placeholder="Name, @username, phone or Telegram id" value={q} onChange={(e) => reset(setQ)(e.target.value)} /></label>
        <select className="sort" value={sort} onChange={(e) => reset(setSort)(e.target.value)} aria-label="Sort users">
          <option value="new">Newest first</option>
          <option value="active">Recently active</option>
          <option value="name">Name A–Z</option>
        </select>
      </div>
      <Chips value={filter} onChange={reset(setFilter)} options={[['phone', 'With phone'], ['nophone', 'No phone'], ['new', 'Joined this week'], ['member', 'Channel members'], ['verified', 'Verified'], ['admins', 'Admins'], ['banned', 'Banned']]} />
      <div className="toolbar">
        <p className="muted small grow">People appear here after they open the app or the bot once. Tap someone to verify, ban or make them an admin.</p>
        <Btn size="sm" kind="ghost" icon="list" disabled={exporting} onClick={exportAll}>{exporting ? 'Preparing…' : 'Export all to Telegram'}</Btn>
      </div>
      {!data ? <Loader /> : data.items.length === 0 ? <Empty icon="user" title="No users found" /> : (
        <>
          <div className="table-wrap">
            <table className="table users-table">
              <thead><tr><th>Name</th><th>Phone</th><th>Listings</th><th>Joined</th><th>Last seen</th><th /></tr></thead>
              <tbody>
                {data.items.map((u) => (
                  <tr key={u.id} className="tap" onClick={() => setSel(u.id)}>
                    <td><strong>{u.name}</strong>{u.username && <div className="muted small">@{u.username}</div>}</td>
                    <td className="nowrap">{u.phone ? <a href={`tel:${u.phone}`} onClick={(e) => e.stopPropagation()}>{u.phone}</a> : <span className="muted">Not shared</span>}</td>
                    <td className="num">{u.listings}</td>
                    <td className="nowrap muted">{ago(u.created_at)}</td>
                    <td className="nowrap muted">{ago(u.last_seen)}</td>
                    <td><span className="tags">
                      {u.is_admin && <Badge tone="brass">Admin</Badge>}
                      {u.verified && <Badge tone="ok">Verified</Badge>}
                      {u.channel_ok_at && <Badge tone="info">Member</Badge>}
                      {u.banned && <Badge tone="bad">Banned</Badge>}
                    </span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.more && <Btn kind="ghost" className="wide" onClick={() => setPage((x) => x + 1)}>Load more ({num(data.total - data.items.length)} left)</Btn>}
        </>
      )}
      {sel && <UserSheet id={sel} onClose={() => setSel(null)} onChange={() => { setPage(0); load(); }} />}
    </>
  );
}

function UserSheet({ id, onClose, onChange }) {
  const { me, nav } = useApp();
  const [u, setU] = useState(null);
  const load = useCallback(() => api(`admin/users/${id}`).then(setU).catch((e) => { toast(errText(e)); onClose(); }), [id, onClose]);
  useEffect(() => { load(); }, [load]);
  const set = async (patch, warn) => {
    if (warn && !(await confirmBox(warn))) return;
    await doAct(`admin/users/${id}`, patch, null, async () => { await load(); onChange(); });
  };
  const self = id === me.user.id;
  return (
    <Sheet open onClose={onClose} title="User" wide>
      {!u ? <Loader /> : (
        <>
          <div className="me-head">
            <Avatar name={u.name} size={48} />
            <div className="grow">
              <h3>{u.name}</h3>
              <div className="muted small">{u.username ? `@${u.username} · ` : ''}id {u.id}</div>
              <div className="muted small">{u.phone || 'Phone not verified'} · joined {dateTime(u.created_at)}</div>
            </div>
          </div>
          <div className="stats four">
            <Stat label="Live" value={u.active} /><Stat label="Sold" value={u.sold} /><Stat label="Reports made" value={u.reports_made} />
          </div>
          <Toggle label="Verified seller" hint="Shows a Verified badge. Can skip review if auto-approve is on in Settings." checked={u.verified} onChange={(v) => set({ verified: v })} />
          {me.user.is_admin && <Toggle label="Admin" hint="Full access to this dashboard. For limited access, use the Staff tab." checked={u.is_admin} onChange={(v) => !self && set({ is_admin: v }, v ? `Make ${u.name} an admin? They will be able to control everything.` : null)} />}
          <Toggle label="Banned" hint="Blocks the account and removes their live listings and requests." checked={u.banned} onChange={(v) => !self && set({ banned: v }, v ? `Ban ${u.name}? Their live listings will be removed.` : null)} />
          <div className="offer-actions">
            {u.username && <Btn size="sm" kind="ghost" icon="chat" onClick={() => openTg(`https://t.me/${u.username}`)}>Message</Btn>}
            <Btn size="sm" kind="ghost" icon="user" onClick={() => { onClose(); nav.push({ s: 'profile', id: u.id }); }}>Public profile</Btn>
          </div>
          <h3>Listings ({u.listings.length})</h3>
          {u.listings.length === 0 ? <p className="muted">No listings.</p> : u.listings.map((l) => (
            <Row key={l.id} img={l.photos[0]} title={l.title} sub={`${birr(l.price)} · ${ago(l.created_at)}`} right={<StatusChip s={l.status} />}
              onClick={() => { onClose(); nav.push({ s: 'listing', id: l.id }); }} />
          ))}
        </>
      )}
    </Sheet>
  );
}

// ---------- price guide ----------
function Guide() {
  const { me } = useApp();
  const [q, setQ] = useState('');
  const [data, load] = useLoad(() => api(`price-guide?${qs({ q })}`), [q]);
  const [edit, setEdit] = useState(null);
  const save = async () => { if (await doAct('admin/price-guide', edit, 'Saved.', load)) setEdit(null); };
  const blank = { category: me.settings.categories[0], brand: '', model: '', year_from: '', year_to: '', low: '', high: '', note: '' };
  const years = (e) => (e.year_from && e.year_to ? `${e.year_from}–${e.year_to}` : e.year_from ? `${e.year_from}+` : e.year_to ? `up to ${e.year_to}` : 'any year');
  return (
    <>
      <div className="toolbar">
        <label className="search"><Icon n="search" size={18} /><input type="search" placeholder="Make, model or year" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <Btn size="sm" icon="plus" onClick={() => setEdit(blank)}>Add price</Btn>
      </div>
      <PriceIndex />
      {!data ? <Loader /> : (
        <>
          <section className="block">
            <h2>Guide prices ({data.entries.length})</h2>
            {data.entries.length === 0 ? <p className="muted">No guide prices yet. Add typical ranges for the makes, models and years you see most.</p> : data.entries.map((e) => (
              <Row key={e.id} title={`${e.brand} ${e.model} · ${years(e)}`.replace('  ', ' ')} sub={[e.category, e.note, `updated ${ago(e.updated_at)}`].filter(Boolean).join(' · ')} onClick={() => setEdit({ ...e })}
                right={<span className="range">{birrRange(e.low, e.high)}</span>} />
            ))}
          </section>
          <section className="block">
            <h2>Suggestions from sales</h2>
            <p className="muted small">Make, model and 5-year groups that sold at least twice on Mekina360, with the median by mileage. Tap one to add it to the guide.</p>
            {data.sales.length === 0 ? <p className="muted">No repeat sales yet.</p> : data.sales.map((s) => (
              <Row key={`${s.brand}|${s.model}|${s.year_band}`} title={`${s.brand} ${s.model} · ${s.years}`}
                sub={[`${s.count} sales · median ${birr(s.median)}`, ...(s.bands || []).map((b) => `${b.label}: ${birr(b.median)}`)].join(' · ')}
                right={<span className="range">{birrRange(s.low, s.high)}</span>}
                onClick={() => setEdit({ ...blank, category: s.category, brand: s.brand, model: s.model, year_from: s.year_band || '', year_to: s.year_band ? s.year_band + 4 : '', low: s.low, high: s.high, note: `From ${s.count} sales` })} />
            ))}
          </section>
        </>
      )}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit guide price' : 'Add guide price'}>
        {edit && (
          <>
            <Field label="Category">
              <select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{me.settings.categories.map((c) => <option key={c}>{c}</option>)}</select>
            </Field>
            <div className="two">
              <Field label="Make">
                <input list="guide-makes" value={edit.brand} onChange={(e) => setEdit({ ...edit, brand: e.target.value })} />
                <datalist id="guide-makes">{(me.settings.makes || []).map((m) => <option key={m} value={m} />)}</datalist>
              </Field>
              <Field label="Model" hint="Leave empty for a make-wide range"><input value={edit.model} onChange={(e) => setEdit({ ...edit, model: e.target.value })} /></Field>
            </div>
            <div className="two">
              <Field label="Year from" hint="Empty = any"><input inputMode="numeric" maxLength={4} value={edit.year_from ?? ''} onChange={(e) => setEdit({ ...edit, year_from: e.target.value.replace(/\D/g, '') })} /></Field>
              <Field label="Year to"><input inputMode="numeric" maxLength={4} value={edit.year_to ?? ''} onChange={(e) => setEdit({ ...edit, year_to: e.target.value.replace(/\D/g, '') })} /></Field>
            </div>
            <div className="two">
              <Field label="Low (birr)"><input inputMode="numeric" value={edit.low} onChange={(e) => setEdit({ ...edit, low: e.target.value.replace(/\D/g, '') })} /></Field>
              <Field label="High (birr)"><input inputMode="numeric" value={edit.high} onChange={(e) => setEdit({ ...edit, high: e.target.value.replace(/\D/g, '') })} /></Field>
            </div>
            <Field label="Note (optional)"><input maxLength={200} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder="e.g. Automatic, 80,000–150,000 km, duty paid" /></Field>
            <div className="actions">
              {edit.id && <Btn kind="danger" icon="trash" onClick={async () => { if (await confirmBox('Delete this guide price?')) { try { await api(`admin/price-guide/${edit.id}`, { method: 'DELETE' }); setEdit(null); load(); } catch (e) { toast(errText(e)); } } }}>Delete</Btn>}
              <Btn onClick={save}>Save</Btn>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

// ---------- settings ----------
function Settings() {
  const { reloadMe } = useApp();
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);
  const [links, setLinks] = useState(null);
  const [saved, setSaved] = useState(null);
  const loadSettings = () => api('admin/settings').then(({ _links, ...r }) => { setLinks(_links); setSaved(r); setS({ ...r, categories: r.categories.join('\n'), rent_categories: (r.rent_categories || []).join('\n'), makes: (r.makes || []).join('\n'), plate_regions: (r.plate_regions || []).join('\n') }); }).catch((e) => toast(errText(e)));
  useEffect(() => { loadSettings(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return <Loader />;
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    const linkChanged = saved && saved.channel_link !== s.channel_link;
    if (await doAct('admin/settings', { ...s, categories: s.categories.split('\n'), rent_categories: s.rent_categories.split('\n'), makes: s.makes.split('\n'), plate_regions: s.plate_regions.split('\n') }, linkChanged ? null : 'Settings saved.')) {
      reloadMe();
      if (linkChanged) {
        try { const r = await api('admin/channel/relink', { method: 'POST' }); toast(`Settings saved. ${r.fixed} channel posts now use: ${r.link_example}`); }
        catch (e) { toast(errText(e)); }
      }
      await loadSettings();
    }
    setBusy(false);
  };
  return (
    <div className="form">
      <section className="block">
        <h2>Marketplace</h2>
        <Field label="Announcement banner" hint="Shown at the top of the market. Leave empty to hide."><textarea rows={2} value={s.announcement} onChange={set('announcement')} /></Field>
        <Field label="Categories" hint="One per line. Renaming a category doesn’t move existing listings. Categories with “parts” or “accessories” in the name don’t ask for car details."><textarea rows={8} value={s.categories} onChange={set('categories')} /></Field>
        <Field label="Makes" hint="One per line. Suggested as sellers type; they can still write any make."><textarea rows={6} value={s.makes} onChange={set('makes')} /></Field>
        <Field label="Plate regions" hint="One per line, code first, e.g. “AA (Addis Ababa)”."><textarea rows={6} value={s.plate_regions} onChange={set('plate_regions')} /></Field>
        <Field label="Safety rules" hint="Shown on every listing."><textarea rows={5} value={s.rules} onChange={set('rules')} /></Field>
        <Field label="Support Telegram username (optional)"><input value={s.support_username} onChange={set('support_username')} placeholder="yiwosin" /></Field>
      </section>
      <section className="block">
        <h2>Listings</h2>
        <Toggle label="Post approved listings to the channel" checked={s.channel_enabled} onChange={(v) => setS({ ...s, channel_enabled: v })} />
        <div className="toggle-row">
          <span><span className="toggle-label">Fix channel buttons</span><span className="field-hint">Updates the “View & make an offer” button on every live channel post to the current link.</span></span>
          <Btn size="sm" kind="ghost" disabled={busy} onClick={async () => {
            setBusy(true);
            try { const r = await api('admin/channel/relink', { method: 'POST' }); toast(`${r.fixed} posts updated${r.failed ? `, ${r.failed} could not be changed (deleted from the channel)` : ''}. Links now look like: ${r.link_example}`); }
            catch (e) { toast(errText(e)); }
            setBusy(false);
          }}>Fix links</Btn>
        </div>
        <Toggle label="Auto-approve verified sellers" hint="Listings from verified sellers go live without review." checked={s.auto_approve_verified} onChange={(v) => setS({ ...s, auto_approve_verified: v })} />
        <div className="three">
          <Field label="Min photos"><input inputMode="numeric" value={s.min_photos} onChange={set('min_photos')} /></Field>
          <Field label="Max photos"><input inputMode="numeric" value={s.max_photos} onChange={set('max_photos')} /></Field>
          <Field label="Listings per day"><input inputMode="numeric" value={s.daily_limit} onChange={set('daily_limit')} /></Field>
        </div>
      </section>
      <section className="block">
        <h2>Rentals</h2>
        <Field label="Rental categories" hint="One per line. Shown on the Rent tab."><textarea rows={8} value={s.rent_categories} onChange={set('rent_categories')} /></Field>
        <Field label="Rental safety tips" hint="Shown on every rental listing."><textarea rows={5} value={s.rent_rules} onChange={set('rent_rules')} /></Field>
      </section>
      <section className="block">
        <h2>Calculators and checks</h2>
        <p className="muted small">Used by the running-cost and loan calculators. Update them when fuel or electricity prices change.</p>
        <div className="two">
          <Field label="Petrol (birr/litre)"><input inputMode="decimal" value={s.fuel_petrol} onChange={set('fuel_petrol')} /></Field>
          <Field label="Diesel (birr/litre)"><input inputMode="decimal" value={s.fuel_diesel} onChange={set('fuel_diesel')} /></Field>
        </div>
        <div className="two">
          <Field label="Home electricity (birr/kWh)"><input inputMode="decimal" value={s.power_home} onChange={set('power_home')} /></Field>
          <Field label="Public charging (birr/kWh)"><input inputMode="decimal" value={s.power_public} onChange={set('power_public')} /></Field>
        </div>
        <div className="three">
          <Field label="Loan rate (% a year)"><input inputMode="decimal" value={s.loan_rate} onChange={set('loan_rate')} /></Field>
          <Field label="Min down payment (%)"><input inputMode="numeric" value={s.loan_min_down} onChange={set('loan_min_down')} /></Field>
          <Field label="Longest loan (months)"><input inputMode="numeric" value={s.loan_max_months} onChange={set('loan_max_months')} /></Field>
        </div>
        <Field label="Finance partners" hint="Named on the loan request form, e.g. “Awash Bank and Nisir Microfinance”. Leave empty to say “our partners”."><input value={s.finance_partners} onChange={set('finance_partners')} /></Field>
        <Field label="Low-mileage warning (km a year)" hint="Cars 3+ years old that average less than this get a “check the mileage” warning."><input inputMode="numeric" value={s.low_km_per_year} onChange={set('low_km_per_year')} /></Field>
        <Toggle label="Weekly price index" hint="Posts the Mekina360 Price Index to the channel every Monday." checked={s.price_index_weekly} onChange={(v) => setS({ ...s, price_index_weekly: v })} />
      </section>
      <section className="block">
        <h2>Feed and comments</h2>
        <Toggle label="Personalised “For you” feed" hint="Ranks the Market for each person from what they view, save, offer on and search, and shows Recently viewed and Because you viewed. Off: newest first." checked={s.personalized_feed} onChange={(v) => setS({ ...s, personalized_feed: v })} />
        <Toggle label="Comments on listings" hint="Buyers ask questions under a listing and everyone sees the seller’s answers." checked={s.comments_enabled} onChange={(v) => setS({ ...s, comments_enabled: v })} />
      </section>
      <section className="block">
        <h2>Channel posts</h2>
        <Field label="Post style">
          <Seg value={s.post_style} onChange={(v) => setS({ ...s, post_style: v })} options={[['fun', 'Detailed and fun'], ['simple', 'Short and simple']]} />
        </Field>
        <p className="muted small">Detailed posts show the make, model and year, badges, a deal rating against the price guide, the key specs (year · km · gearbox · fuel), papers, the seller’s level and hashtags. Sold posts show how fast the car sold, with a Sell your car button.</p>
        <div className="toggle-row">
          <span><span className="toggle-label">Refresh live posts</span><span className="field-hint">Rewrites the 120 newest live posts in the current style. Save first if you changed the style.</span></span>
          <Btn size="sm" kind="ghost" disabled={busy} onClick={async () => {
            setBusy(true);
            try { const r = await api('admin/channel/relink', { method: 'POST', body: { captions: true } }); toast(`${r.fixed} posts refreshed${r.failed ? `, ${r.failed} could not be changed` : ''}.`); }
            catch (e) { toast(errText(e)); }
            setBusy(false);
          }}>Refresh posts</Btn>
        </div>
      </section>
      <section className="block">
        <h2>Bot</h2>
        <Field label="When people use the bot chat">
          <Seg value={s.bot_mode} onChange={(v) => setS({ ...s, bot_mode: v })} options={[['app', 'Send them to the Mini App'], ['chat', 'Full marketplace in the chat']]} />
        </Field>
        <p className="muted small">Send them to the Mini App: every bot reply leads with buttons into the app (Browse, Sell, My listings, search results), and the chat version is offered only as a fallback. Full marketplace in the chat: the bot menu works on its own, with the app as an extra.</p>
        <Toggle label="Buttons inside the message" hint="The welcome card and pickers are sent as Telegram rich messages, with the buttons inside the message itself. If Telegram refuses one, the bot sends normal buttons under the message instead." checked={s.bot_rich !== false} onChange={(v) => setS({ ...s, bot_rich: v })} />
      </section>
      <section className="block">
        <h2>Registration</h2>
        <Toggle label="Require a Telegram phone number" hint="Everyone shares their phone number before using the app or the bot. Admins are never blocked." checked={s.require_phone} onChange={(v) => setS({ ...s, require_phone: v })} />
      </section>
      <section className="block">
        <h2>Channel membership</h2>
        <Toggle label="Require joining the channel" hint="From their second visit, people must join the channel to use the app and the bot. Admins are never blocked." checked={s.require_channel} onChange={(v) => setS({ ...s, require_channel: v })} />
        <Field label="Join link (optional)" hint="Leave empty for a public channel. For a private channel, paste its invite link (https://t.me/+...)."><input value={s.channel_join_url} onChange={set('channel_join_url')} placeholder="https://t.me/mekina360" /></Field>
        <Field label="Message people see"><textarea rows={3} value={s.join_message} onChange={set('join_message')} /></Field>
      </section>
      <section className="block">
        <h2>Photos</h2>
        <Toggle label="Watermark photos" hint="Adds the Mekina360 logo to every new photo, from the app and the bot. Photos already uploaded don’t change." checked={s.watermark} onChange={(v) => setS({ ...s, watermark: v })} />
        <Field label="Watermark position">
          <Seg value={s.watermark_position} onChange={(v) => setS({ ...s, watermark_position: v })} options={[['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left'], ['center', 'Centre, faint']]} />
        </Field>
        <Field label={`Watermark size: ${s.watermark_size}% of the photo width`}>
          <input type="range" min="10" max="60" step="1" value={s.watermark_size} onChange={(e) => setS({ ...s, watermark_size: Number(e.target.value) })} />
        </Field>
        <div className={`wm-preview ${s.watermark ? '' : 'off'}`} aria-label="Watermark preview">
          <img src="/watermark.png" alt="" className={`wm-${s.watermark_position}`}
            style={{ width: `${s.watermark_position === 'center' ? Math.min(90, s.watermark_size * 1.8) : s.watermark_size}%` }} />
          <span className="wm-caption">Preview</span>
        </div>
      </section>
      {links && (
        <section className="block">
          <h2>Channel links</h2>
          <Field label="The button on channel posts opens">
            <Seg value={s.channel_link} onChange={(v) => setS({ ...s, channel_link: v })} options={[['bot', 'The bot chat'], ['app', 'The Mini App']]} />
          </Field>
          <p className="muted small">The bot chat works on every phone with no BotFather setup: the bot shows the listing with Message seller and Open in app buttons. Saving a change here also updates the buttons on posts already in the channel.</p>
          {saved?.channel_link === 'app' && links.mode === 'bot' ? (
            <div className="notice warn small">
              <strong>The Mini App wasn’t found, so buttons open the bot chat for now.</strong> To open the Mini App, do one of these, then tap Fix links:
              <ol className="steps">
                <li>Made the app with /newapp? In Vercel, add <code>APP_SHORT_NAME</code> with its short name (or the full t.me link BotFather gave you) and redeploy.</li>
                <li>Or in BotFather: /mybots &gt; @{links.bot} &gt; Bot Settings &gt; Configure Mini App &gt; Enable Mini App, and set the URL to {links.app_url || 'your Vercel URL'}.</li>
              </ol>
            </div>
          ) : (
            <p className="small">
              {links.mode === 'bot' ? `Right now buttons open the bot chat (@${links.bot}).`
                : links.mode === 'main' ? 'Right now buttons open the bot’s main Mini App, straight on the listing.'
                  : 'Right now buttons open the Mini App set in APP_SHORT_NAME, straight on the listing.'}
            </p>
          )}
          <div className="notice small">Example: {links.example}</div>
          <p className="muted small">The Mini App URL in BotFather must be {links.app_url || 'your Vercel URL'}. If it points anywhere else, listings open in the wrong app.</p>
        </section>
      )}
      <Btn className="wide" disabled={busy} onClick={save}>Save settings</Btn>
    </div>
  );
}

// ---------- broadcast ----------
const BUTTON_ACTIONS = [
  ['app', 'Open the app'], ['market', 'Open the Market'], ['sell', 'Open Sell'],
  ['offers', 'Open Offers'], ['listing', 'Open a listing'], ['url', 'Open a web link'],
];
const BUTTON_PRESETS = { app: '🚗 Open Mekina360', market: '🛒 Browse cars', sell: '➕ Sell your car', offers: '💬 See my offers', listing: '👀 View listing', url: '🔗 Learn more' };

function Broadcast() {
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState(null);
  const [buttons, setButtons] = useState([{ text: BUTTON_PRESETS.app, action: 'app', value: '' }]);
  const [audience, setAudience] = useState('all');
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState('');
  const fileRef = useRef();
  const limit = photo ? 1024 : 3500;
  const body = () => ({ text, photo: photo?.url, buttons, audience });

  const pickPhoto = async (file) => {
    if (!file) return;
    setBusy('Uploading image…');
    try {
      const data = await shrink(file, 1600);
      const r = await api('upload', { method: 'POST', body: { data, purpose: 'broadcast' } });
      setPhoto({ url: r.url, preview: data });
    } catch (e) { toast(errText(e)); }
    setBusy('');
  };
  const setBtn = (i, patch) => setButtons((b) => b.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const test = async () => {
    setBusy('Sending test…');
    try { await api('admin/broadcast', { method: 'POST', body: { ...body(), test: true } }); haptic(); toast('Sent to your chat with the bot. Check it in Telegram.'); }
    catch (e) { toast(errText(e)); }
    setBusy('');
  };
  const send = async () => {
    const who = { all: 'every user', phone: 'every user with a phone number', sellers: 'every seller' }[audience];
    if (!(await confirmBox(`Send this message to ${who}?`))) return;
    let offset = 0, sent = 0, failed = 0;
    setState({ sent, failed, running: true });
    try {
      for (;;) {
        const r = await api('admin/broadcast', { method: 'POST', body: { ...body(), offset } });
        sent += r.sent; failed += r.failed; offset = r.next;
        setState({ sent, failed, running: !r.done });
        if (r.done) break;
      }
      haptic();
    } catch (e) { toast(errText(e)); setState({ sent, failed, running: false }); }
  };

  return (
    <div className="broadcast">
      <div className="form">
        <p className="muted">Sends a Telegram message from the bot. Use it rarely, for launches, meetups and important updates. Basic HTML works: &lt;b&gt;bold&lt;/b&gt;, &lt;i&gt;italic&lt;/i&gt;, &lt;a href="…"&gt;links&lt;/a&gt;.</p>
        <Field label="Send to">
          <Seg value={audience} onChange={setAudience} options={[['all', 'Everyone'], ['phone', 'Registered with phone'], ['sellers', 'Sellers']]} />
        </Field>
        <Field label="Image (optional)" hint="Shown above the text. Not watermarked.">
          {photo ? (
            <div className="bc-photo">
              <img src={photo.preview || photo.url} alt="" />
              <Btn size="sm" kind="ghost" icon="x" onClick={() => setPhoto(null)}>Remove image</Btn>
            </div>
          ) : (
            <Btn kind="ghost" icon="camera" disabled={!!busy} onClick={() => fileRef.current.click()}>{busy === 'Uploading image…' ? busy : 'Add an image'}</Btn>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { pickPhoto(e.target.files[0]); e.target.value = ''; }} />
        </Field>
        <Field label={`Message (${text.length} / ${limit.toLocaleString('en-US')})`} hint={photo ? 'With an image, Telegram allows up to 1,024 characters.' : undefined}>
          <textarea rows={7} maxLength={limit} value={text} onChange={(e) => setText(e.target.value)} placeholder="🚗 New this week: 40 cars for sale and 12 for rent…" />
        </Field>

        <div className="field">
          <span className="field-label">Buttons ({buttons.length} of 6)</span>
          {buttons.map((b, i) => (
            <div key={i} className="bc-button">
              <div className="two">
                <select value={b.action} onChange={(e) => setBtn(i, { action: e.target.value, text: Object.values(BUTTON_PRESETS).includes(b.text) || !b.text ? BUTTON_PRESETS[e.target.value] : b.text, value: '' })}>
                  {BUTTON_ACTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <input maxLength={40} value={b.text} onChange={(e) => setBtn(i, { text: e.target.value })} placeholder="Button label" aria-label="Button label" />
              </div>
              {b.action === 'listing' && <input inputMode="numeric" value={b.value} onChange={(e) => setBtn(i, { value: e.target.value.replace(/\D/g, '') })} placeholder="Listing number, e.g. 42 (shown in the listing’s link)" />}
              {b.action === 'url' && <input type="url" value={b.value} onChange={(e) => setBtn(i, { value: e.target.value })} placeholder="https://" />}
              <div className="bc-tools">
                {i > 0 && <button onClick={() => setButtons((x) => { const a = [...x]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; return a; })}>Move up</button>}
                <button onClick={() => setButtons((x) => x.filter((_, j) => j !== i))}>Remove</button>
              </div>
            </div>
          ))}
          {buttons.length < 6 && <Btn size="sm" kind="ghost" icon="plus" onClick={() => setButtons((x) => [...x, { text: BUTTON_PRESETS.market, action: 'market', value: '' }])}>Add a button</Btn>}
        </div>

        {state && <div className={`notice ${state.running ? 'info' : 'ok'}`}>{state.running ? 'Sending… ' : 'Done. '}{state.sent} delivered{state.failed ? `, ${state.failed} failed (people who blocked the bot)` : ''}.</div>}
        <div className="actions">
          <Btn kind="ghost" disabled={!!busy || state?.running || (!text.trim() && !photo)} onClick={test}>{busy === 'Sending test…' ? busy : 'Send me a test'}</Btn>
          <Btn icon="megaphone" disabled={!!busy || state?.running || (!text.trim() && !photo)} onClick={send}>Send</Btn>
        </div>
      </div>

      <div className="bc-preview-wrap">
        <span className="field-label">Preview</span>
        <div className="bc-preview">
          <div className="bc-bubble">
            {photo && <img src={photo.preview || photo.url} alt="" />}
            {text ? <div className="bc-text" dangerouslySetInnerHTML={{ __html: previewHtml(text) }} /> : !photo && <div className="bc-text muted">Your message appears here.</div>}
          </div>
          {buttons.filter((b) => b.text).map((b, i) => <div key={i} className="bc-btn">{b.text}{b.action === 'url' ? ' ↗' : ''}</div>)}
        </div>
      </div>
    </div>
  );
}

// Safe preview of Telegram's HTML subset: escape everything, then allow <b>, <i>, <u>, <s> and links back.
function previewHtml(t) {
  const esc = t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc
    .replace(/&lt;(\/?)(b|strong|i|em|u|s)&gt;/g, '<$1$2>')
    .replace(/&lt;a href="(https?:\/\/[^"<>]+)"&gt;/g, '<a href="$1" target="_blank" rel="noreferrer">')
    .replace(/&lt;\/a&gt;/g, '</a>');
}

// ---------- log ----------
// ---------- comments moderation ----------
function Community({ onChange }) {
  const { nav } = useApp();
  const [view, setView] = useState('flags');
  const [resolved, setResolved] = useState('0');
  const [items, load] = useLoad(() => api(`admin/community?${qs({ view, resolved })}`), [view, resolved]);
  const after = async () => { await load(); onChange(); };
  const act = (id, action, msg) => doAct(`admin/community/comment/${id}`, { action }, msg, after);
  const del = async (id) => {
    if (!(await confirmBox('Delete this comment for good?'))) return;
    try { await api(`comments/${id}`, { method: 'DELETE' }); toast('Deleted.'); await after(); } catch (e) { toast(errText(e)); }
  };
  const who = (u) => (u ? `${u.name || 'Member'}${u.username ? ` (@${u.username})` : ''}` : 'Deleted user');
  const tools = (t, extra) => (
    <div className="offer-actions">
      <Btn size="sm" kind="ghost" icon="eye" onClick={() => nav.push({ s: 'listing', id: t.listing_id || t.listing?.id })}>Open</Btn>
      <Btn size="sm" kind="ghost" onClick={() => act(t.id, t.hidden ? 'unhide' : 'hide', t.hidden ? 'Visible again.' : 'Hidden.')}>{t.hidden ? 'Unhide' : 'Hide'}</Btn>
      <Btn size="sm" kind="danger" icon="trash" onClick={() => del(t.id)}>Delete</Btn>
      {extra}
    </div>
  );
  return (
    <>
      <Seg value={view} onChange={setView} options={[['flags', 'Reports'], ['comments', 'All comments']]} />
      {view === 'flags' && <Chips value={resolved} all={null} onChange={(v) => setResolved(v || '0')} options={[['0', 'Open'], ['1', 'Resolved']]} />}
      {!items ? <Loader /> : items.length === 0 ? <Empty icon="chat" title={view === 'flags' ? 'No reports' : 'No comments yet'} /> : (
        <div className="list">
          {view === 'flags' ? items.map((f) => (
            <div key={f.id} className="admin-item">
              <Row title={`Comment${f.target ? ` by ${who(f.target.user)}` : ' (deleted)'}`}
                sub={`Reported by ${who(f.reporter)} · ${ago(f.created_at)}${f.reason ? ` · “${f.reason}”` : ''}`}
                right={f.target?.hidden && <Badge tone="bad">Hidden</Badge>}>
                {f.target && <div className="quote">{String(f.target.body || '').slice(0, 280)}</div>}
              </Row>
              {(() => {
                const done = !f.resolved && <Btn size="sm" kind="ghost" icon="check" onClick={() => doAct(`admin/flags/${f.id}/resolve`, {}, null, after)}>Mark resolved</Btn>;
                return f.target ? tools(f.target, done) : done && <div className="offer-actions">{done}</div>;
              })()}
            </div>
          )) : items.map((t) => (
            <div key={t.id} className="admin-item">
              <Row title={t.listing ? `On “${t.listing.title}”` : 'Comment'} sub={`${who(t.user)} · ${ago(t.created_at)}`}
                right={t.hidden && <Badge tone="bad">Hidden</Badge>}>
                <div className="quote">{String(t.body || '').slice(0, 280)}</div>
              </Row>
              {tools(t)}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ---------- rentals ----------
function Bookings({ onChange }) {
  const { nav } = useApp();
  const [status, setStatus] = useState('requested');
  const [items, load] = useLoad(() => api(`admin/bookings?${qs({ status })}`), [status]);
  const fmt = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const who = (u) => (u ? `${u.name}${u.username ? ` (@${u.username})` : ''}` : '?');
  return (
    <>
      <Chips value={status} all={null} onChange={(v) => setStatus(v || 'all')} options={[['requested', 'Waiting'], ['accepted', 'Accepted'], ['declined', 'Declined'], ['cancelled', 'Cancelled'], ['all', 'All']]} />
      {!items ? <Loader /> : items.length === 0 ? <Empty icon="calendar" title="No bookings here" /> : (
        <div className="list">
          {items.map((b) => (
            <div key={b.id} className="admin-item">
              <Row img={b.listing?.photos?.[0] || ''} title={b.listing?.title} onClick={() => nav.push({ s: 'listing', id: b.listing_id })}
                sub={`${fmt(b.start_date)}–${fmt(b.end_date)} (${rentalDays(b.start_date, b.end_date)} days) · ${who(b.renter)} → ${who(b.owner)}${b.quote ? ` · ${birr(b.quote)}` : ''} · ${ago(b.created_at)}`}
                right={<StatusChip s={b.status} />}>
                {b.note && <div className="quote">“{b.note}”</div>}
              </Row>
              {b.status === 'requested' && (
                <div className="offer-actions">
                  <span className="muted small">The owner normally answers. Step in only if asked:</span>
                  <Btn size="sm" kind="ghost" onClick={() => doAct(`admin/bookings/${b.id}/accept`, {}, 'Accepted for the owner.', async () => { await load(); onChange(); })}>Accept</Btn>
                  <Btn size="sm" kind="ghost" onClick={() => doAct(`admin/bookings/${b.id}/decline`, {}, 'Declined.', async () => { await load(); onChange(); })}>Decline</Btn>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ---------- car loan requests ----------
function Finance({ onChange }) {
  const { nav } = useApp();
  const [status, setStatus] = useState('new');
  const [items, load] = useLoad(() => api(`admin/finance?${qs({ status })}`), [status]);
  const [sel, setSel] = useState(null);
  const set = (r, st, extra = {}) => doAct(`admin/finance/${r.id}`, { status: st, ...extra }, 'Updated.', async () => { setSel(null); await load(); onChange(); });
  return (
    <>
      <p className="muted small">Requests from the loan calculator. Contact the person, then pass the details to a partner bank or microfinance.</p>
      <Chips value={status} all={null} onChange={(v) => setStatus(v || 'all')} options={[['new', 'New'], ['contacted', 'Contacted'], ['sent', 'Sent to partner'], ['closed', 'Closed'], ['all', 'All']]} />
      {!items ? <Loader /> : items.length === 0 ? <Empty icon="calc" title="No requests here" /> : (
        <div className="list">
          {items.map((r) => (
            <div key={r.id} className="admin-item">
              <Row title={`${r.user?.name || 'User'}${r.user?.username ? ` (@${r.user.username})` : ''} · ${r.user?.phone || ''}`}
                sub={`Car ${birr(r.price)} · down ${birr(r.down_payment)} (${Math.round((r.down_payment / r.price) * 100)}%) · ${r.months} months${r.monthly_income ? ` · income ${birr(r.monthly_income)}/month` : ''}${r.employment ? ` · ${r.employment}` : ''} · ${ago(r.created_at)}`}
                right={<StatusChip s={r.status} />}>
                {r.listing && <button className="link-row" onClick={() => nav.push({ s: 'listing', id: r.listing.id })}><Icon n="car" size={15} />{r.listing.title}</button>}
                {r.note && <div className="quote">“{r.note}”</div>}
                {r.admin_note && <div className="muted small">Note: {r.admin_note}</div>}
              </Row>
              <div className="offer-actions">
                {r.user?.username && <Btn size="sm" icon="chat" onClick={() => openTg(`https://t.me/${r.user.username}`)}>Message</Btn>}
                {r.status === 'new' && <Btn size="sm" kind="ghost" onClick={() => set(r, 'contacted')}>Mark contacted</Btn>}
                {['new', 'contacted'].includes(r.status) && <Btn size="sm" kind="ghost" onClick={() => setSel({ r, partner: '', note: r.admin_note || '' })}>Sent to partner</Btn>}
                {r.status !== 'closed' && <Btn size="sm" kind="ghost" onClick={() => set(r, 'closed')}>Close</Btn>}
              </div>
            </div>
          ))}
        </div>
      )}
      <Sheet open={!!sel} onClose={() => setSel(null)} title="Sent to a partner">
        {sel && (
          <>
            <Field label="Partner"><input value={sel.partner} onChange={(e) => setSel({ ...sel, partner: e.target.value })} placeholder="e.g. Awash Bank, Bole branch" /></Field>
            <Field label="Note (only admins see it)"><textarea rows={3} value={sel.note} onChange={(e) => setSel({ ...sel, note: e.target.value })} /></Field>
            <Btn className="wide" onClick={() => set(sel.r, 'sent', { partner: sel.partner, admin_note: sel.note, notify: true })}>Save and tell the customer</Btn>
          </>
        )}
      </Sheet>
    </>
  );
}

// ---------- garages ----------
function GaragesAdmin() {
  const [items, load] = useLoad(() => api('admin/garages'), []);
  const [edit, setEdit] = useState(null);
  const blank = { name: '', city: 'Addis Ababa', area: '', phone: '', telegram: '', map_url: '', ev: true, hybrid: false, services: '', makes: '', note: '', hidden: false };
  const save = async () => { if (await doAct('admin/garages', edit, 'Saved.', load)) setEdit(null); };
  const f = (k, label, props = {}) => <Field label={label}><input value={edit[k] || ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} {...props} /></Field>;
  return (
    <>
      <div className="toolbar"><span className="muted small grow">Garages shown on electric-car listings and in Me › Garages.</span><Btn size="sm" icon="plus" onClick={() => setEdit(blank)}>Add garage</Btn></div>
      {!items ? <Loader /> : items.length === 0 ? <Empty icon="wrench" title="No garages yet">Add the garages you trust, especially ones that repair electric cars.</Empty> : (
        <div className="list">
          {items.map((g) => (
            <Row key={g.id} title={g.name} sub={[[g.area, g.city].filter(Boolean).join(', '), g.ev && 'Electric', g.hybrid && 'Hybrid', g.makes].filter(Boolean).join(' · ')}
              right={g.hidden ? <Badge>Hidden</Badge> : null} onClick={() => setEdit({ ...g })} />
          ))}
        </div>
      )}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit garage' : 'Add garage'}>
        {edit && (
          <>
            {f('name', 'Name')}
            <div className="two">{f('area', 'Area')}{f('city', 'City')}</div>
            <div className="two">{f('phone', 'Phone', { inputMode: 'tel' })}{f('telegram', 'Telegram username')}</div>
            {f('map_url', 'Map link (optional)', { placeholder: 'https://maps.app.goo.gl/…' })}
            {f('makes', 'Makes', { placeholder: 'e.g. BYD, Changan, Toyota hybrids' })}
            {f('services', 'Services', { placeholder: 'e.g. Battery, motors, diagnostics' })}
            <Field label="Note (shown to users)"><textarea rows={2} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></Field>
            <Toggle label="Repairs electric cars" checked={edit.ev} onChange={(ev) => setEdit({ ...edit, ev })} />
            <Toggle label="Repairs hybrids" checked={edit.hybrid} onChange={(hybrid) => setEdit({ ...edit, hybrid })} />
            <Toggle label="Hidden" checked={edit.hidden} onChange={(hidden) => setEdit({ ...edit, hidden })} />
            <div className="actions">
              {edit.id && <Btn kind="danger" onClick={async () => { if (await confirmBox(`Delete ${edit.name}?`)) { try { await api(`admin/garages/${edit.id}`, { method: 'DELETE' }); setEdit(null); load(); } catch (e) { toast(errText(e)); } } }}>Delete</Btn>}
              <Btn onClick={save}>Save</Btn>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

// ---------- weekly price index ----------
function PriceIndex() {
  const [idx, load] = useLoad(() => api('admin/price-index'), []);
  const [busy, setBusy] = useState(false);
  return (
    <section className="block">
      <h2><Icon n="trend" size={16} /> Mekina360 Price Index</h2>
      <p className="muted small">Posted to the channel every Monday when it’s on in Settings (needs at least 3 models with 3+ cars listed in the last 30 days). Preview:</p>
      {!idx ? <Loader /> : idx.items?.length ? (
        <div className="bc-preview"><div className="pre small" dangerouslySetInnerHTML={{ __html: idx.text.replace(/\n/g, '<br>') }} /></div>
      ) : <p className="muted">Not enough listings yet.</p>}
      <Btn size="sm" kind="ghost" icon="megaphone" disabled={busy || !idx?.items?.length || idx.items.length < 3} onClick={async () => { setBusy(true); await doAct('admin/price-index', {}, 'Posted to the channel.', load); setBusy(false); }}>Post it now</Btn>
    </section>
  );
}

function Log() {
  const [items] = useLoad(() => api('admin/log'), []);
  if (!items) return <Loader />;
  if (!items.length) return <Empty icon="list" title="No admin activity yet" />;
  return (
    <table className="table log">
      <thead><tr><th>When</th><th>Admin</th><th>Action</th><th>Details</th></tr></thead>
      <tbody>
        {items.map((r) => (
          <tr key={r.id}>
            <td className="nowrap">{ago(r.created_at)}</td>
            <td>{r.admin?.name || '—'}</td>
            <td>{r.action.replace(/_/g, ' ')}</td>
            <td className="muted">{[r.target && `#${r.target}`, r.detail].filter(Boolean).join(' · ')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
