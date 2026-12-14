import { t } from '../i18n.js';
import { useEffect, useState } from 'react';
import { api, errText, toast } from '../lib.js';
import { useApp, ListingCard, Loader, Empty } from '../ui.jsx';

export default function Saved() {
  const { nav } = useApp();
  const [items, setItems] = useState(null);
  useEffect(() => { api('listings?saved=1').then((r) => setItems(r.items)).catch((e) => { toast(errText(e)); setItems([]); }); }, []);
  return (
    <div className="page">
      <h1 className="page-title">{t('Saved')}</h1>
      <p className="muted">{t('We message you when the price of a saved car drops.')}</p>
      {items === null ? <Loader /> : items.length === 0 ? (
        <Empty icon="heart" title="Nothing saved yet">{t('Tap Save on any listing to keep it here.')}</Empty>
      ) : (
        <div className="grid">{items.map((l) => <ListingCard key={l.id} l={l} onOpen={(id) => nav.push({ s: 'listing', id })} />)}</div>
      )}
    </div>
  );
}
