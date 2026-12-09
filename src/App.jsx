import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppCtx, Icon, Loader, Btn } from './ui.jsx';
import { api, tg, openTg, haptic } from './lib.js';
import Market from './screens/Market.jsx';
import Listing from './screens/Listing.jsx';
import Sell from './screens/Sell.jsx';
import Wanted from './screens/Wanted.jsx';
import Offers from './screens/Offers.jsx';
import Me from './screens/Me.jsx';
import Profile from './screens/Profile.jsx';
import Saved from './screens/Saved.jsx';
import PriceGuide from './screens/PriceGuide.jsx';
import Forum, { ForumPost, NewPost } from './screens/Forum.jsx';
import Admin from './admin/Admin.jsx';

const TABS = [
  ['market', 'Market', 'store'],
  ['wanted', 'Wanted', 'bell'],
  ['sell', 'Sell', 'plus'],
  ['forum', 'Forum', 'forum'],
  ['me', 'Me', 'user'],
];
const SCREENS = { listing: Listing, sell: Sell, profile: Profile, saved: Saved, guide: PriceGuide, wanted: Wanted, offers: Offers, admin: Admin, post: ForumPost, newpost: NewPost };

function applyTheme() {
  const dark = tg?.colorScheme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const bg = dark ? '#0f1216' : '#f4f3f1';
  try { tg?.setHeaderColor?.(bg); tg?.setBackgroundColor?.(bg); tg?.setBottomBarColor?.(dark ? '#181c22' : '#ffffff'); } catch { /* older clients */ }
}

export default function App() {
  const [me, setMe] = useState(null);
  const [err, setErr] = useState(null);
  const [tab, setTab] = useState('market');
  const [stack, setStack] = useState([]);
  const [tabKey, setTabKey] = useState(0);
  const [join, setJoin] = useState(null);
  const [needPhone, setNeedPhone] = useState(null);

  const loadMe = useCallback(() => api('me').then((m) => { setMe(m); setErr(null); setJoin(null); setNeedPhone(null); }).catch((e) => setErr(e)), []);

  const nav = useMemo(() => ({
    push: (screen) => setStack((s) => [...s, screen]),
    pop: () => setStack((s) => s.slice(0, -1)),
    replace: (screen) => setStack((s) => [...s.slice(0, -1), screen]),
    tab: (t) => { setStack([]); setTab(t); },
    refresh: () => setTabKey((k) => k + 1),
  }), []);

  useEffect(() => {
    tg?.ready();
    tg?.expand();
    try { tg?.disableVerticalSwipes?.(); } catch { /* older clients */ }
    applyTheme();
    tg?.onEvent?.('themeChanged', applyTheme);
    loadMe();
    const start = tg?.initDataUnsafe?.start_param || new URLSearchParams(window.location.search).get('open') || '';
    const m = /^([LPAOWSMEF])(\d*)$/.exec(start);
    if (m) {
      if (m[1] === 'L' && m[2]) nav.push({ s: 'listing', id: m[2] });
      if (m[1] === 'P' && m[2]) nav.push({ s: 'profile', id: m[2] });
      if (m[1] === 'A') nav.push({ s: 'admin' });
      if (m[1] === 'O') nav.push({ s: 'offers' });
      if (m[1] === 'W') setTab('wanted');
      if (m[1] === 'S') setTab('sell');
      if (m[1] === 'M') setTab('market');
      if (m[1] === 'E') setTab('me');
      if (m[1] === 'F') { setTab('forum'); if (m[2]) nav.push({ s: 'post', id: m[2] }); }
    }
    const vis = () => document.visibilityState === 'visible' && loadMe();
    const onJoin = (e) => setJoin(e.detail);
    const onPhone = (e) => setNeedPhone(e.detail);
    window.addEventListener('chifche:phone', onPhone);
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('chifche:join', onJoin);
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('chifche:join', onJoin); window.removeEventListener('chifche:phone', onPhone); };
  }, [loadMe, nav]);

  useEffect(() => {
    if (!tg?.BackButton) return undefined;
    const back = () => nav.pop();
    if (stack.length) tg.BackButton.show(); else tg.BackButton.hide();
    tg.BackButton.onClick(back);
    return () => tg.BackButton.offClick(back);
  }, [stack.length, nav]);

  useEffect(() => { window.scrollTo(0, 0); }, [stack.length, tab]);

  if (needPhone) return <PhoneGate info={needPhone} onDone={loadMe} />;
  if (join) return <JoinGate info={join} onJoined={(m) => { setMe(m); setErr(null); setJoin(null); }} />;
  if (err && !me) {
    const outside = !tg?.initData;
    const bot = import.meta.env.VITE_BOT_USERNAME;
    return (
      <div className="gate">
        <Wordmark />
        <p>{outside ? 'Chifche Cars runs inside Telegram. Open it from the bot to buy and sell cars.' : err.code === 'banned' ? 'This account has been blocked.' : 'Could not connect. Check your internet and try again.'}</p>
        {outside && bot && <a className="btn pri" href={`https://t.me/${bot}`}>Open in Telegram</a>}
        {!outside && err.code !== 'banned' && <Btn onClick={loadMe}>Try again</Btn>}
      </div>
    );
  }
  if (!me) return <div className="gate"><Wordmark /><Loader /></div>;

  const top = stack[stack.length - 1];
  const Screen = top && SCREENS[top.s];
  const ctx = { me, reloadMe: loadMe, nav };

  return (
    <AppCtx.Provider value={ctx}>
      <div className={`app ${top ? 'covered' : ''}`} aria-hidden={top ? 'true' : undefined}>
        <header className="topbar">
          <Wordmark />
          <div className="topbar-actions">
            <button className="icon-btn" onClick={() => nav.push({ s: 'offers' })} aria-label={`Offers${me.offers_waiting ? `, ${me.offers_waiting} waiting` : ''}`}>
              <Icon n="tag" />
              {me.offers_waiting > 0 && <span className="dot">{me.offers_waiting}</span>}
            </button>
            {me.user.is_admin && (
              <button className="icon-btn" onClick={() => nav.push({ s: 'admin' })} aria-label="Admin dashboard"><Icon n="chart" /></button>
            )}
          </div>
        </header>
        <main key={`${tab}-${tabKey}`} className="tab-page">
          {tab === 'market' && <Market />}
          {tab === 'sell' && <Sell onDone={(id) => { nav.tab('me'); if (id) nav.push({ s: 'listing', id }); }} />}
          {tab === 'forum' && <Forum />}
          {tab === 'wanted' && <Wanted />}
          {tab === 'me' && <Me />}
        </main>
        <nav className="tabbar">
          {TABS.map(([k, label, ic]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => { if (tab === k) nav.refresh(); nav.tab(k); }} aria-current={tab === k ? 'page' : undefined}>
              <span className="tab-ic">
                <Icon n={ic} size={22} />
              </span>
              {label}
            </button>
          ))}
        </nav>
      </div>
      {Screen && (
        <div className={`overlay ${top.s === 'admin' ? 'admin-overlay' : ''}`} key={stack.length}>
          {!tg?.BackButton && (
            <button className="back-link" onClick={nav.pop}><Icon n="back" size={18} />Back</button>
          )}
          <Screen {...top} />
        </div>
      )}
    </AppCtx.Provider>
  );
}

export const Wordmark = () => (
  <span className="wordmark">
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M3 15.5v-3l2.2-4.6A2 2 0 0 1 7 6.8h10a2 2 0 0 1 1.8 1.1l2.2 4.6v3a1 1 0 0 1-1 1h-1M5 16.5H4a1 1 0 0 1-1-1M9.5 16.5h5M3.5 12.5h17" /><circle cx="7.3" cy="16.5" r="1.9" /><circle cx="16.7" cy="16.5" r="1.9" /></svg>
    Chifche Cars
  </span>
);

function JoinGate({ info, onJoined }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const check = async () => {
    setBusy(true); setMsg('');
    try { const m = await api('me?recheck=1'); haptic(); onJoined(m); }
    catch (e) { haptic('error'); setMsg(e.code === 'join_channel' ? 'We can’t see you in the channel yet. Join it, then tap again. It can take a few seconds.' : 'Could not check. Try again.'); }
    setBusy(false);
  };
  return (
    <div className="gate join-gate">
      <Wordmark />
      <div className="join-card">
        <span className="empty-ic"><Icon n="megaphone" size={26} /></span>
        <h1>Join the channel to continue</h1>
        <p>{info.text}</p>
        {info.join_url && <Btn icon="megaphone" className="wide" onClick={() => openTg(info.join_url)}>Join the Chifche Cars channel</Btn>}
        <Btn kind="ghost" className="wide" disabled={busy} onClick={check}>{busy ? 'Checking…' : 'I’ve joined'}</Btn>
        {msg && <div className="notice warn small">{msg}</div>}
      </div>
    </div>
  );
}

function PhoneGate({ info, onDone }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const canAsk = !!tg?.requestContact && (!tg.isVersionAtLeast || tg.isVersionAtLeast('6.9'));
  const finish = async (response) => {
    try {
      const r = await api('me/contact', { method: 'POST', body: response ? { response } : {} });
      if (r.has_phone) { haptic(); onDone(); return; }
      setMsg('We haven’t received your number yet. Tap again, or use the bot.');
    } catch (e) { setMsg(e.code === 'not_own_number' ? 'Please share your own Telegram phone number.' : 'Could not save your number. Try again.'); }
    setBusy(false);
  };
  const share = () => {
    setBusy(true); setMsg('');
    if (!canAsk) { openTg(`https://t.me/${info.bot}?start=phone`); setBusy(false); return; }
    tg.requestContact((ok, res) => {
      if (!ok) { setBusy(false); setMsg('You need to share your number to use Chifche Cars.'); return; }
      // Give the bot a moment to receive the contact if the signed reply isn't available.
      if (res?.response) finish(res.response); else setTimeout(() => finish(null), 1500);
    });
  };
  return (
    <div className="gate join-gate">
      <Wordmark />
      <div className="join-card">
        <span className="empty-ic"><Icon n="phone" size={26} /></span>
        <h1>Register with your phone number</h1>
        <p>Chifche Cars keeps trading safe by linking every account to a real Telegram phone number. Buyers only see your number if you have no Telegram username.</p>
        <Btn icon="phone" className="wide" disabled={busy} onClick={share}>{busy ? 'Waiting for Telegram…' : 'Share my phone number'}</Btn>
        <Btn kind="ghost" className="wide" onClick={() => { setBusy(true); finish(null); }}>I’ve shared it</Btn>
        {!canAsk && <p className="muted small">Your Telegram app will open the bot: tap “Share my number” there, then come back.</p>}
        {msg && <div className="notice warn small">{msg}</div>}
      </div>
    </div>
  );
}
