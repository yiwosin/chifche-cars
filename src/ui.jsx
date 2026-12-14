import { t } from './i18n.js';
import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import { birr, carName, specLine, place, isPartsCategory, shortBirr, rentModeLabel, listingPath, fuelLabel, transLabel } from './lib.js';

export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

const PATHS = {
  copy: 'M9 9h10v12H9zM5 15V3h10v2',
  card: 'M3 6h18v12H3zM3 10h18M7 15h4',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  image: 'M4 5h16v14H4zM4 16l4-4 3 3 4-5 5 6M9 9.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z',
  receipt: 'M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21V3zM9 8h6M9 12h6M9 16h3',
  store: 'M4 10l1.5-5h13L20 10M5 10v9h14v-9M9.5 19v-5h5v5M4 10c0 1.4 1.1 2.5 2.5 2.5S9 11.4 9 10c0 1.4 1.1 2.5 2.5 2.5h1c1.4 0 2.5-1.1 2.5-2.5 0 1.4 1.1 2.5 2.5 2.5S20 11.4 20 10',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  sliders: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  plus: 'M12 5v14M5 12h14',
  chat: 'M5 5h14v10H9l-4 4z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  flag: 'M6 21V4M6 4h11l-2 4 2 4H6',
  share: 'M12 4v11M8 8l4-4 4 4M5 13v6h14v-6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  chart: 'M4 20V10M10 20V4M16 20v-7M2 20h20',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
  wrench: 'M14.5 4.5a4 4 0 0 0-5 5L4 15l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  shield: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z',
  phone: 'M6 3h4l1.5 5-2.5 1.5a11 11 0 0 0 5.5 5.5L16 12.5l5 1.5v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 8a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z',
  star: 'M12 4l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  megaphone: 'M4 10v4h3l7 4V6L7 10zM17 9a3 3 0 0 1 0 6',
  book: 'M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10',
  chevron: 'M9 5l7 7-7 7',
  send: 'M4 12l16-8-6 16-2-6z',
  download: 'M12 4v11M8 11l4 4 4-4M5 19h14',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  pin: 'M9 3h6l-1 6 3 3H7l3-3zM12 12v9',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  car: 'M5 16h14M3 16v-3l2-5h14l2 5v3M5 16v2M19 16v2M7.5 13h.01M16.5 13h.01M6 11h12',
  road: 'M8 4L5 20M16 4l3 16M12 5v2M12 10v3M12 16v3',
  doc: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  key: 'M14.5 4a5.5 5.5 0 1 0 1.3 10.8L18 17h2v2h2v-3l-5.4-5.4A5.5 5.5 0 0 0 14.5 4zM15.5 8.5h.01',
  truck: 'M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  plane: 'M10.5 14L3 12l1-2 7 .5L15 4h2l-1.5 7H20l1.5-2H23l-1 4 1 4h-1.5L20 15h-4.5L17 22h-2l-4-7z',
  bolt: 'M13 3L5 13h6l-1 8 8-10h-6z',
  battery: 'M4 8h14v8H4zM18 11h2v2h-2M7 11v2M10 11v2',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  calc: 'M6 3h12v18H6zM8 6h8v3H8zM8.5 12.5h.01M12 12.5h.01M15.5 12.5h.01M8.5 16h.01M12 16h.01M15.5 16h.01',
  trend: 'M3 17l6-6 4 4 7-8M15 7h5v5',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 5l12 7-12 7z',
  map: 'M9 4l6 2 5-2v14l-5 2-6-2-5 2V6zM9 4v14M15 6v14',
  gauge: 'M4 17a8 8 0 1 1 16 0M12 17l4-5M8 17h8',
  fuel: 'M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M4 20h11M5 10h9M14 8l3 2v7a1.5 1.5 0 0 0 3 0V9l-2-2',
};
export const Icon = ({ n, size = 20, className = '' }) => (
  <svg className={`ic ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[n]} />
  </svg>
);

export const Btn = ({ kind = 'pri', size, icon, children, className = '', ...p }) => (
  <button className={`btn ${kind} ${size || ''} ${className}`} {...p}>
    {icon && <Icon n={icon} size={size === 'sm' ? 16 : 18} />}
    {t(children)}
  </button>
);

export const Badge = ({ tone = '', icon, children }) => (
  <span className={`badge ${tone}`}>{icon && <Icon n={icon} size={13} />}{t(children)}</span>
);

export const PriceTerms = ({ l, small }) => (l.kind === 'rent'
  ? <span className={`terms neg ${small ? 'sm' : ''}`}><Icon n="key" size={small ? 11 : 13} />{t(l.rent_mode === 'driver' ? 'With driver' : l.rent_mode === 'both' ? 'Driver optional' : 'Self-drive')}</span>
  : l.negotiable === false
  ? <span className={`terms fixed ${small ? 'sm' : ''}`}><Icon n="tag" size={small ? 11 : 13} />{t('Fixed price')}</span>
  : <span className={`terms neg ${small ? 'sm' : ''}`}><Icon n="chat" size={small ? 11 : 13} />{t('Negotiable')}</span>);

// "2015 Toyota Vitz" for cars, the title for parts.
export const listingName = (l) => (isPartsCategory(l.category) ? l.title : carName(l) || l.title);

const STATUS = {
  draft: ['warn', 'Draft'], in_progress: ['info', 'In progress'], done: ['ok', 'Done'], cancelled: ['', 'Cancelled'],
  pending: ['warn', 'In review'], approved: ['ok', 'Live'], rejected: ['bad', 'Rejected'], sold: ['info', 'Sold'], removed: ['', 'Removed'], paused: ['', 'Paused'],
  new: ['warn', 'New'], contacted: ['info', 'Contacted'], sent: ['ok', 'Sent to partner'],
  countered: ['warn', 'Countered'], accepted: ['ok', 'Accepted'], declined: ['bad', 'Declined'], withdrawn: ['', 'Withdrawn'], closed: ['', 'Closed'],
  requested: ['warn', 'Waiting'], cancelled: ['', 'Cancelled'], open: ['ok', 'Open'],
};
export const StatusChip = ({ s, label }) => {
  const [tone, text] = STATUS[s] || ['', s];
  return <Badge tone={tone}>{t(label || text)}</Badge>;
};

export function Sheet({ open, onClose, title, children, wide }) {
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className={`sheet ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={t(title)} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h3>{t(title)}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon n="x" /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export const Field = ({ label, hint, children }) => (
  <label className="field">
    <span className="field-label">{t(label)}</span>
    {children}
    {hint && <span className="field-hint">{t(hint)}</span>}
  </label>
);

export const Toggle = ({ checked, onChange, label, hint }) => (
  <label className="toggle-row">
    <span><span className="toggle-label">{t(label)}</span>{hint && <span className="field-hint">{t(hint)}</span>}</span>
    <input type="checkbox" className="switch" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
  </label>
);

export const Seg = ({ value, onChange, options }) => (
  <div className="seg" role="tablist">
    {options.map(([v, l]) => (
      <button key={v} role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{t(l)}</button>
    ))}
  </div>
);

export const Chips = ({ value, onChange, options, all = 'All' }) => (
  <div className="chips">
    {all && <button className={`chip ${!value ? 'on' : ''}`} onClick={() => onChange('')}>{t(all)}</button>}
    {options.map((o) => {
      const [v, l] = Array.isArray(o) ? o : [o, o];
      return <button key={v} className={`chip ${value === v ? 'on' : ''}`} onClick={() => onChange(value === v ? '' : v)}>{t(l)}</button>;
    })}
  </div>
);

export const Empty = ({ icon = 'search', title, children }) => (
  <div className="empty">
    <span className="empty-ic"><Icon n={icon} size={26} /></span>
    <strong>{t(title)}</strong>
    {children && <div className="empty-body">{t(children)}</div>}
  </div>
);

export const Loader = () => <div className="loader" aria-label="Loading"><span /><span /><span /></div>;

export const Avatar = ({ name = '?', size = 40 }) => (
  <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42 }}>{name.trim().charAt(0).toUpperCase() || '?'}</span>
);

// A real link (crawlable, opens in a new tab with Ctrl/⌘), but a normal tap opens the car inside the app.
export function ListingCard({ l, onOpen }) {
  const open = (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; e.preventDefault(); onOpen(l.id); };
  const parts = isPartsCategory(l.category);
  const pills = parts ? [] : [
    (l.mileage || l.mileage === 0) && ['gauge', `${Math.round(l.mileage / 1000)}k km`],
    l.fuel && ['fuel', fuelLabel(l.fuel)],
    l.transmission && ['gear', transLabel(l.transmission)],
  ].filter(Boolean);
  return (
    <a className="card" href={listingPath(l)} onClick={open}>
      <span className="card-img">
        <img src={l.photos?.[0]} alt="" loading="lazy" />
        {l.featured && <span className="ribbon"><Icon n="star" size={12} />{t('Featured')}</span>}
        {l.status === 'sold' && <span className="ribbon sold">{t('Sold')}</span>}
        {l.fav && <span className="card-fav" aria-label="Saved"><Icon n="heart" size={15} /></span>}
        {l.year && !parts && <span className="card-year">{l.year}</span>}
      </span>
      <span className="card-body">
        <span className="card-title">{listingName(l)}</span>
        {parts && <span className="card-meta">{l.category}</span>}
        {pills.length > 0 && (
          <span className="card-pills">{pills.map(([ic, t]) => <span key={ic}><Icon n={ic} size={13} />{t}</span>)}</span>
        )}
        <span className="price-line"><span className="price">{birr(l.price)}{l.kind === 'rent' && <small className="per">/day</small>}</span><PriceTerms l={l} small /></span>
        {place(l) && <span className="card-meta"><Icon n="map" size={13} />{place(l)}</span>}
        <span className="card-tags">
          {l.group_count > 1 && <Badge tone="warn" icon="list">{l.group_count} sellers</Badge>}
          {l.broker && <Badge tone="info" icon="user">{l.seller?.delala_verified ? 'Verified broker' : 'Broker'}</Badge>}
          {l.battery_check?.soh && <Badge tone="ok" icon="battery">Battery {l.battery_check.soh}%</Badge>}
          {l.kind === 'rent' && l.seller?.business_verified && <Badge tone="ok" icon="shield">Procurement-ready</Badge>}
          {l.kind === 'rent' && l.for_drivers && <Badge icon="road">Drivers{l.rent_to_own ? ' · own it' : ''}</Badge>}
          {l.seller?.verified && <Badge tone="ok" icon="shield">Verified</Badge>}
          {l.kind !== 'rent' && l.duty === 'paid' && <Badge>Duty paid</Badge>}
          {l.fuel === 'electric' && <Badge tone="info" icon="bolt">{l.range_km ? `${l.range_km} km` : 'EV'}</Badge>}
          {l.kind === 'rent' && l.delivery && <Badge icon="truck">Delivery</Badge>}
        </span>
      </span>
    </a>
  );
}

// A horizontal row of small listing cards ("Recently viewed", "Similar cars").
export function Strip({ title, items, onOpen, sub }) {
  if (!items?.length) return null;
  return (
    <section className="strip">
      <div className="strip-head"><h2>{t(title)}</h2>{sub && <span className="muted small">{sub}</span>}</div>
      <div className="strip-row">
        {items.map((l) => (
          <button key={l.id} className="mini-card" onClick={() => onOpen(l.id)}>
            <span className="mini-img"><img src={l.photos?.[0]} alt="" loading="lazy" /></span>
            <span className="price">{birr(l.price)}{l.kind === 'rent' && <small className="per">/day</small>}</span>
            <span className="mini-title">{listingName(l)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export const Stat = ({ label, value, tone, onClick }) => (
  <button className={`stat ${tone || ''}`} onClick={onClick} disabled={!onClick}>
    <span className="stat-v">{value}</span>
    <span className="stat-l">{label}</span>
  </button>
);

export const Row = ({ img, title, sub, right, onClick, children }) => (
  <div className={`row ${onClick ? 'tap' : ''}`} onClick={onClick} role={onClick ? 'button' : undefined}>
    {img !== undefined && (img ? <img className="row-img" src={img} alt="" loading="lazy" /> : <span className="row-img" />)}
    <div className="row-main">
      <div className="row-title">{title}</div>
      {sub && <div className="row-sub">{sub}</div>}
      {children}
    </div>
    {right}
  </div>
);

// The Mekina360 mark: an "M" inside a full-turn (360°) arrow: every way to buy, sell and rent a car.
// tile: the app-icon version on a slate square. Without tile, the mark alone (inverse = white "M" for dark backgrounds).
export const BrandMark = ({ width = 40, inverse = false, tile = true, className }) => {
  const ink = tile || inverse ? '#ffffff' : 'var(--char)';
  return (
    <svg className={className} width={width} height={width} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      {tile && <rect width="64" height="64" rx="15" fill="#0e1525" />}
      <g transform="translate(32 33.5) scale(0.88) translate(-32 -32)">
        <path d="M48.1 18.5A21 21 0 1 1 33.5 11.05" fill="none" stroke="#3b82f6" strokeWidth="6" strokeLinecap="round" />
        <path d="M38.4 4.9 46.2 11.6 37.6 16.9Z" fill="#3b82f6" stroke="#3b82f6" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M22.5 40.5V24.5L32 34l9.5-9.5v16" fill="none" stroke={ink} strokeWidth="5.6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
};

// A small line chart of monthly prices (asking prices solid, selling prices dashed). `months` comes from /api/trend.
export function TrendChart({ months, height = 120 }) {
  const pts = (months || []).map((m, i) => ({ i, m: m.month, a: m.asking, s: m.sold }));
  const vals = pts.flatMap((p) => [p.a, p.s]).filter(Boolean);
  if (vals.filter(Boolean).length < 2) return null;
  const W = 320, H = height, L = 4, R = 46, T = 10, B = 20;
  const lo = Math.min(...vals) * 0.97, hi = Math.max(...vals) * 1.03;
  const x = (i) => L + (i * (W - L - R)) / Math.max(1, pts.length - 1);
  const y = (v) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const line = (k) => pts.filter((p) => p[k]).map((p, j) => `${j ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(' ');
  const mon = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
  const ticks = [hi / 1.03, (hi / 1.03 + lo / 0.97) / 2, lo / 0.97];
  return (
    <svg className="trend" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Price trend over the last 12 months">
      {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid-l" /><text x={W - R + 6} y={y(t) + 4} className="tick">{shortBirr(t)}</text></g>)}
      {[0, Math.floor((pts.length - 1) / 2), pts.length - 1].map((i) => <text key={i} x={x(i)} y={H - 4} className="tick" textAnchor={i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}>{mon(pts[i].m)}</text>)}
      <path d={line('a')} className="ln ask" />
      <path d={line('s')} className="ln sold" />
      {pts.filter((p) => p.a).map((p) => <circle key={p.i} cx={x(p.i)} cy={y(p.a)} r="2.6" className="dot-a" />)}
    </svg>
  );
}

// True on computer-sized screens (the website on a PC or laptop). Phones and Telegram get false.
const DESKTOP_Q = '(min-width: 1024px)';
const desktopSubscribe = (fn) => { const m = window.matchMedia(DESKTOP_Q); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); };
export const useDesktop = () => useSyncExternalStore(desktopSubscribe, () => window.matchMedia(DESKTOP_Q).matches, () => false);
