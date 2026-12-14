import { useEffect, useState } from 'react';
import { api, qs, birr, birrRange, shortBirr, errText, toast } from '../lib.js';
import { useApp, Icon, Chips, Loader, Empty, Row } from '../ui.jsx';

const years = (e) => (e.year_from && e.year_to ? `${e.year_from}–${e.year_to}` : e.year_from ? `${e.year_from} and newer` : e.year_to ? `Up to ${e.year_to}` : 'Any year');

export default function PriceGuide() {
  const { me } = useApp();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [data, setData] = useState(null);
  const [open, setOpen] = useState('');
  useEffect(() => {
    const t = setTimeout(() => api(`price-guide?${qs({ q, cat })}`).then(setData).catch((e) => { toast(errText(e)); setData({ entries: [], sales: [] }); }), 300);
    return () => clearTimeout(t);
  }, [q, cat]);
  return (
    <div className="page">
      <h1 className="page-title">Price guide</h1>
      <p className="muted">Typical prices for cars in Ethiopia by make, model and year: real sales on Mekina360, asking prices across Ethiopian listings (updated weekly) and dealer prices. Tap a sale group to see prices by mileage.</p>
      <label className="search"><Icon n="search" size={18} /><input type="search" placeholder="Make, model or year, e.g. vitz 2014" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <Chips value={cat} onChange={setCat} options={me.settings.categories} />
      {!data ? <Loader /> : data.entries.length + data.sales.length + (data.market?.length || 0) === 0 ? (
        <Empty icon="book" title="No prices yet for this search">The guide grows as cars sell on Mekina360.</Empty>
      ) : (
        <>
          {data.sales.length > 0 && (
            <>
              <h2>From sales on Mekina360</h2>
              <div className="list">
                {data.sales.map((s) => {
                  const key = `${s.brand}|${s.model}|${s.year_band}`;
                  return (
                    <Row key={key} title={`${s.brand} ${s.model} · ${s.years}`} sub={`${s.count} sales · median ${birr(s.median)}`} onClick={() => setOpen(open === key ? '' : key)}
                      right={<span className="range">{birrRange(s.low, s.high)}</span>}>
                      {open === key && s.bands?.length > 0 && (
                        <div className="band-list">
                          {s.bands.map((b) => <div key={b.label} className="band"><span>{b.label}</span><span className="muted small">{b.count} sold</span><strong>{shortBirr(b.median)}</strong></div>)}
                        </div>
                      )}
                    </Row>
                  );
                })}
              </div>
            </>
          )}
          {data.market?.some((g) => g.dealer) && (
            <>
              <h2>New from dealers</h2>
              <div className="list">
                {data.market.filter((g) => g.dealer).map((g) => <Row key={`d${g.brand}${g.model}`} title={`${g.brand} ${g.model}`} sub="Dealer price list" right={<span className="range">{birr(g.median)}</span>} />)}
              </div>
            </>
          )}
          {data.market?.some((g) => !g.dealer) && (
            <>
              <h2>Asking prices across Ethiopian listings</h2>
              <p className="muted small">From public listings on the web in the last 60 days, updated every week. Asking prices, not sale prices.</p>
              <div className="list">
                {data.market.filter((g) => !g.dealer).slice(0, 60).map((g) => (
                  <Row key={`m${g.brand}${g.model}${g.years}`} title={`${g.brand} ${g.model} · ${g.years}`} sub={`${g.count} cars · typical ${birr(g.median)}${g.change != null ? ` · ${g.change > 0 ? '+' : ''}${g.change}% this month` : ''}`}
                    right={<span className="range">{birrRange(g.low, g.high)}</span>} />
                ))}
              </div>
            </>
          )}
          {data.entries.length > 0 && (
            <>
              <h2>Mekina360 guide prices</h2>
              <div className="list">
                {data.entries.map((e) => (
                  <Row key={e.id} title={`${e.brand} ${e.model}`.trim()} sub={[years(e), e.category, e.note].filter(Boolean).join(' · ')}
                    right={<span className="range">{birrRange(e.low, e.high)}</span>} />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
