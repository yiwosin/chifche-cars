import { useEffect, useState } from 'react';
import { api, qs, errText, toast, openTg, openLink } from '../lib.js';
import { useApp, Icon, Btn, Badge, Loader, Empty, Toggle } from '../ui.jsx';

// Garages listed by the Mekina360 team, especially the few that can repair electric cars.
export default function Garages({ ev: evIn = true }) {
  const { me } = useApp();
  const [q, setQ] = useState('');
  const [ev, setEv] = useState(evIn);
  const [items, setItems] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => api(`garages?${qs({ q, ev: ev ? 1 : '' })}`).then(setItems).catch((e) => { toast(errText(e)); setItems([]); }), 250);
    return () => clearTimeout(t);
  }, [q, ev]);
  return (
    <div className="page">
      <h1 className="page-title"><Icon n="wrench" size={22} /> Garages</h1>
      <p className="muted">Garages that repair electric and hybrid cars, checked by the Mekina360 team. Call ahead: parts for some models take time to arrive.</p>
      <label className="search"><Icon n="search" size={18} /><input type="search" placeholder="Area, make or service, e.g. BYD battery" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <Toggle label="Electric car repairs only" checked={ev} onChange={setEv} />
      {!items ? <Loader /> : items.length === 0 ? (
        <Empty icon="wrench" title="No garages listed yet">
          {me.settings.support_username ? 'Know a good one? Tell us and we’ll add it.' : 'Check back soon.'}
          {me.settings.support_username && <Btn kind="ghost" onClick={() => openTg(`https://t.me/${me.settings.support_username.replace('@', '')}`)}>Suggest a garage</Btn>}
        </Empty>
      ) : (
        <div className="list">
          {items.map((g) => (
            <section key={g.id} className="block garage">
              <h3>{g.name}</h3>
              <span className="muted small">{[g.area, g.city].filter(Boolean).join(', ')}</span>
              <div className="tags">
                {g.ev && <Badge tone="info" icon="bolt">Electric</Badge>}
                {g.hybrid && <Badge tone="info">Hybrid</Badge>}
                {g.makes && <Badge icon="car">{g.makes}</Badge>}
              </div>
              {g.services && <span className="small">{g.services}</span>}
              {g.note && <span className="muted small">{g.note}</span>}
              <div className="btn-row">
                {g.phone && <a className="btn ghost sm" href={`tel:${g.phone.replace(/\s/g, '')}`}><Icon n="phone" size={16} />{g.phone}</a>}
                {g.telegram && <Btn size="sm" kind="ghost" icon="chat" onClick={() => openTg(`https://t.me/${g.telegram}`)}>Telegram</Btn>}
                {g.map_url && <Btn size="sm" kind="ghost" icon="map" onClick={() => openLink(g.map_url)}>Map</Btn>}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
