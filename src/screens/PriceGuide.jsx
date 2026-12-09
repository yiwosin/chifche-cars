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
      <p className="muted">Typical prices for used cars in Ethiopia by make, model and year, set by Chifche Cars and updated from real sales on the app. Tap a sale group to see prices by mileage.</p>
      <label className="search"><Icon n="search" size={18} /><input type="search" placeholder="Make, model or year, e.g. vitz 2014" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <Chips value={cat} onChange={setCat} options={me.settings.categories} />
      {!data ? <Loader /> : data.entries.length + data.sales.length === 0 ? (
        <Empty icon="book" title="No prices yet for this search">The guide grows as cars sell on Chifche Cars.</Empty>
      ) : (
        <>
          {data.sales.length > 0 && (
            <>
              <h2>From sales on Chifche Cars</h2>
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
          {data.entries.length > 0 && (
            <>
              <h2>Chifche guide prices</h2>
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
