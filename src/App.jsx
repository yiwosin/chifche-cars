import { t, getLang, setLang, langChosen } from './i18n.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppCtx, Icon, Loader, Btn, BrandMark, Avatar, useDesktop } from './ui.jsx';
import { api, tg, openTg, haptic, userCan } from './lib.js';
import { LoginSheet, LoginCard, InstallApp } from './screens/Login.jsx';
import Market from './screens/Market.jsx';
import Listing from './screens/Listing.jsx';
import Sell from './screens/Sell.jsx';
import Offers from './screens/Offers.jsx';
import Me from './screens/Me.jsx';
import Profile from './screens/Profile.jsx';
import Saved from './screens/Saved.jsx';
import PriceGuide from './screens/PriceGuide.jsx';
import Value from './screens/Value.jsx';
import Garages from './screens/Garages.jsx';
import Calc from './screens/Calc.jsx';
import Admin from './admin/Admin.jsx';
import { Chargers, Requests, RequestDetail, RequestForm, Delalas, Pro, ListScreen, MyPayments } from './screens/Features.jsx';

const TABS = [
  ['market', 'Buy', 'store'],
  ['rent', 'Rent', 'key'],
  ['sell', 'Sell', 'plus'],
  ['saved', 'Saved', 'heart'],
  ['me', 'Me', 'user'],
];
const SCREENS = { listing: Listing, sell: Sell, profile: Profile, saved: Saved, guide: PriceGuide, offers: Offers, admin: Admin, value: Value, garages: Garages, calc: Calc, chargers: Chargers, requests: Requests, request: RequestDetail, reqform: RequestForm, delalas: Delalas, pro: Pro, list: ListScreen, payments: MyPayments };

const darkQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
function applyTheme() {
  const dark = tg ? tg.colorScheme === 'dark' : !!darkQuery?.matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const bg = dark ? '#0a0f1c' : '#f4f6fb';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  try { tg?.setHeaderColor?.(bg); tg?.setBackgroundColor?.(bg); tg?.setBottomBarColor?.(dark ? '#121a2b' : '#ffffff'); } catch { /* older clients */ }
}

export default function App() {
  const [me, setMe] = useState(null);
  const [err, setErr] = useState(null);
  const [tab, setTab] = useState('market');
  const [stack, setStack] = useState([]);
  const [tabKey, setTabKey] = useState(0);
  const [join, setJoin] = useState(null);
  const [needPhone, setNeedPhone] = useState(null);
  const [login, setLogin] = useState(null);
  const [lang, setLangState] = useState(getLang());
  const [langOpen, setLangOpen] = useState(false);

  const loadMe = useCallback(() => api('me').then((m) => { if (!m?.user) throw Object.assign(new Error('offline'), { code: 'offline' }); setMe(m); setErr(null); setJoin(null); setNeedPhone(null); }).catch((e) => setErr(e)), []);

  // On the website and installed app, screens also go into browser history so the phone's Back button works.
  const nav = useMemo(() => ({
    push: (screen) => { if (!tg) window.history.pushState({ mekina360: true }, ''); setStack((s) => [...s, screen]); },
    pop: () => { if (!tg && window.history.state?.mekina360) window.history.back(); else setStack((s) => s.slice(0, -1)); },
    replace: (screen) => setStack((s) => [...s.slice(0, -1), screen]),
    tab: (t) => { setStack([]); setTab(t); },
    refresh: () => setTabKey((k) => k + 1),
  }), []);
  const navRef = useRef(null);
  navRef.current = stack.length ? nav : null;
  const desktop = useDesktop();

  useEffect(() => {
    tg?.ready();
    tg?.expand();
    try { tg?.disableVerticalSwipes?.(); } catch { /* older clients */ }
    applyTheme();
    tg?.onEvent?.('themeChanged', applyTheme);
    loadMe();
    // Web addresses: /cars/123-… opens that car, /cars… the Buy tab, /rent… the Rent tab.
    const pathStart = (() => {
      if (tg) return '';
      const p = window.location.pathname;
      const car = /^\/cars\/(\d+)(-|$)/.exec(p);
      if (car) return `L${car[1]}`;
      if (/^\/rent(\/|$)/.test(p)) return 'R';
      if (/^\/cars(\/|$)/.test(p)) return 'M';
      return '';
    })();
    const start = tg?.initDataUnsafe?.start_param || new URLSearchParams(window.location.search).get('open') || pathStart;
    const ref = new URLSearchParams(window.location.search).get('ref') || '';
    const m = /^([LPAOSMEGVWRCQ])(\d*)(?:r(\d+))?$/.exec(start);
    if (m) {
      if (m[1] === 'L' && m[2]) nav.push({ s: 'listing', id: m[2], share: m[3] || ref });
      if (m[1] === 'Q') nav.push({ s: 'requests' });
      if (m[1] === 'P' && m[2]) nav.push({ s: 'profile', id: m[2] });
      if (m[1] === 'A') nav.push({ s: 'admin' });
      if (m[1] === 'O') nav.push({ s: 'offers' });
      if (m[1] === 'S') setTab('sell');
      if (m[1] === 'M') setTab('market');
      if (m[1] === 'E') setTab('me');
      if (m[1] === 'G') nav.push({ s: 'guide' });
      if (m[1] === 'V') setTab('saved');
      if (m[1] === 'R') setTab('rent');
      if (m[1] === 'W') nav.push({ s: 'value' });
      if (m[1] === 'C') nav.push({ s: 'calc' });
    }
    const vis = () => document.visibilityState === 'visible' && loadMe();
    const onLogin = (e) => setLogin(e.detail || {});
    const onLogout = () => { loadMe(); };
    const onPop = () => setStack((s) => s.slice(0, -1));
    // Computer keyboards: Esc goes back when no window is open on top.
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.sheet-bg')) navRef.current?.pop(); };
    if (!tg) window.addEventListener('keydown', onKey);
    window.addEventListener('mekina360:login', onLogin);
    window.addEventListener('mekina360:logout', onLogout);
    if (!tg) window.addEventListener('popstate', onPop);
    darkQuery?.addEventListener?.('change', applyTheme);
    const onLang = () => setLangOpen(true);
    window.addEventListener('mekina360:lang', onLang);
    const onJoin = (e) => setJoin(e.detail);
    const onPhone = (e) => setNeedPhone(e.detail);
    window.addEventListener('mekina360:phone', onPhone);
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('mekina360:join', onJoin);
    return () => { window.removeEventListener('mekina360:login', onLogin); window.removeEventListener('mekina360:logout', onLogout); window.removeEventListener('popstate', onPop); window.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', vis); window.removeEventListener('mekina360:join', onJoin); window.removeEventListener('mekina360:phone', onPhone); };
  }, [loadMe, nav]);

  useEffect(() => {
    if (!tg?.BackButton) return undefined;
    const back = () => nav.pop();
    if (stack.length) tg.BackButton.show(); else tg.BackButton.hide();
    tg.BackButton.onClick(back);
    return () => tg.BackButton.offClick(back);
  }, [stack.length, nav]);

  useEffect(() => { window.scrollTo(0, 0); }, [stack.length, tab]);

  // Language: chosen once (saved on this device and on the account, shared with the bot).
  const chooseLang = (l) => {
    setLang(l); setLangState(l); setLangOpen(false);
    if (me && !me.user.guest) api('me/lang', { method: 'POST', body: { lang: l } }).catch(() => {});
  };
  // The account's language (chosen in the bot) is used on a new device.
  if (me && !me.user.guest && me.user.lang && !langChosen()) { setLang(me.user.lang); if (lang !== me.user.lang) setLangState(me.user.lang); }
  const askLang = me && !langChosen() && !me.user.lang;
  if (askLang || langOpen) return <LangGate current={langChosen() ? lang : ''} onChoose={chooseLang} onClose={langOpen && langChosen() ? () => setLangOpen(false) : null} />;

  if (needPhone) return <PhoneGate info={needPhone} onDone={loadMe} />;
  if (join) return <JoinGate info={join} onJoined={(m) => { setMe(m); setErr(null); setJoin(null); }} />;
  if (err && !me) {
    return (
      <div className="gate">
        <Wordmark />
        <p>{err.code === 'banned' ? 'This account has been blocked.' : t('Could not connect. Check your internet and try again.')}</p>
        {err.code !== 'banned' && <Btn onClick={loadMe}>{t('Try again')}</Btn>}
      </div>
    );
  }
  if (!me) return <div className="gate"><Wordmark /><Loader /></div>;

  const top = stack[stack.length - 1];
  const Screen = top && SCREENS[top.s];
  const guest = !!me.user.guest;
  const askLogin = (why) => setLogin({ why });
  const ctx = { me, reloadMe: loadMe, nav, guest, askLogin };
  const loginSheet = (
    <LoginSheet open={!!login} why={login?.why} onClose={() => setLogin(null)} onDone={() => { setLogin(null); loadMe(); }} />
  );
  const waiting = (me.offers_waiting || 0) + (me.bookings_waiting || 0);

  return (
    <AppCtx.Provider value={ctx}>
      <div className={`app ${top ? 'covered' : ''}`} key={lang}>
        <header className="topbar">
          <button className="wordmark-btn" onClick={() => nav.tab('market')} aria-label="Mekina360 home"><Wordmark /></button>
          {desktop && (
            <nav className="topnav" aria-label="Main">
              {[['market', 'Buy a car'], ['rent', 'Rent a car'], ['guide', 'Price guide'], ['value', 'Car valuation']].map(([k, label]) => {
                const on = k === tab && !top || top?.s === k;
                return <button key={k} className={on ? 'on' : ''} onClick={() => (['guide', 'value'].includes(k) ? nav.push({ s: k }) : nav.tab(k))}>{t(label)}</button>;
              })}
            </nav>
          )}
          <div className="topbar-actions">
            <button className="lang-btn" onClick={() => setLangOpen(true)} aria-label="Language · ቋንቋ"><Icon n="globe" size={16} />{lang === 'am' ? 'አማ' : 'EN'}</button>
            {!tg && <InstallApp compact />}
            {desktop && !guest && <button className={`icon-btn ${tab === 'saved' && !top ? 'on' : ''}`} onClick={() => nav.tab('saved')} aria-label="Saved cars"><Icon n="heart" /></button>}
            {guest ? <Btn size="sm" onClick={() => askLogin()}>{t('Log in')}</Btn> : (
            <button className="icon-btn" onClick={() => nav.push({ s: 'offers' })} aria-label={`Offers and bookings${waiting ? `, ${waiting} waiting` : ''}`}>
              <Icon n="tag" />
              {waiting > 0 && <span className="dot">{waiting}</span>}
            </button>
            )}
            {userCan(me.user, 'any') && (
              <button className="icon-btn" onClick={() => nav.push({ s: 'admin' })} aria-label="Admin dashboard"><Icon n="chart" /></button>
            )}
            {desktop && !guest && <button className={`avatar-btn ${tab === 'me' && !top ? 'on' : ''}`} onClick={() => nav.tab('me')} aria-label="My account"><Avatar name={me.user.name} size={34} /></button>}
            {desktop && <Btn size="sm" icon="plus" onClick={() => nav.tab('sell')}>{t('Sell your car')}</Btn>}
          </div>
        </header>
        <main key={`${tab}-${tabKey}`} className={`tab-page tab-${tab}`} aria-hidden={top ? 'true' : undefined}>
          {tab === 'market' && <Market kind="sale" />}
          {tab === 'rent' && <Market kind="rent" />}
          {tab === 'sell' && guest && <LoginCard icon="plus" title="Sell or rent out your car" onLogin={() => askLogin('Log in to list your car.')}>Listing is free. Log in with your Telegram account to post a car for sale or for rent.</LoginCard>}
          {tab === 'saved' && guest && <LoginCard icon="heart" title="Your saved cars" onLogin={() => askLogin('Log in to save cars.')}>Log in to save cars and get a message when the price drops.</LoginCard>}
          {tab === 'sell' && !guest && <Sell key="sell-tab" onDone={(id) => { nav.tab('me'); if (id) nav.push({ s: 'listing', id }); }} />}
          {tab === 'saved' && !guest && <Saved />}
          {tab === 'me' && <Me />}
        </main>
        {desktop && !top && <SiteFooter nav={nav} me={me} />}
        <nav className="tabbar">
          {TABS.map(([k, label, ic]) => (
            <button key={k} className={`${tab === k ? 'on' : ''} ${k === 'sell' ? 'tab-sell' : ''}`} onClick={() => { if (tab === k) nav.refresh(); nav.tab(k); }} aria-current={tab === k ? 'page' : undefined}>
              <span className="tab-ic">
                <Icon n={ic} size={22} />
              </span>
              {t(label)}
            </button>
          ))}
        </nav>
      </div>
      {Screen && (
        <div className={`overlay s-${top.s} ${top.s === 'admin' ? 'admin-overlay' : ''}`} key={`${stack.length}-${lang}`}>
          {!tg?.BackButton && (
            <button className="back-link" onClick={nav.pop}><Icon n="back" size={18} />{t('Back')}</button>
          )}
          <Screen {...top} />
          {desktop && <SiteFooter nav={nav} me={me} />}
        </div>
      )}
      {loginSheet}
    </AppCtx.Provider>
  );
}

export const Wordmark = () => (
  <span className="wordmark">
    <BrandMark width={34} />
    <span>Mekina<b>360</b></span>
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
        <h1>{t('Join the channel to continue')}</h1>
        <p>{info.text}</p>
        {info.join_url && <Btn icon="megaphone" className="wide" onClick={() => openTg(info.join_url)}>{t('Join the Mekina360 channel')}</Btn>}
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
      if (!ok) { setBusy(false); setMsg('You need to share your number to use Mekina360.'); return; }
      // Give the bot a moment to receive the contact if the signed reply isn't available.
      if (res?.response) finish(res.response); else setTimeout(() => finish(null), 1500);
    });
  };
  return (
    <div className="gate join-gate">
      <Wordmark />
      <div className="join-card">
        <span className="empty-ic"><Icon n="phone" size={26} /></span>
        <h1>{t('Register with your phone number')}</h1>
        <p>Mekina360 keeps trading safe by linking every account to a real Telegram phone number. Buyers only see your number if you have no Telegram username.</p>
        <Btn icon="phone" className="wide" disabled={busy} onClick={share}>{busy ? 'Waiting for Telegram…' : 'Share my phone number'}</Btn>
        <Btn kind="ghost" className="wide" onClick={() => { setBusy(true); finish(null); }}>{t('I’ve shared it')}</Btn>
        {!canAsk && <p className="muted small">Your Telegram app will open the bot: tap “Share my number” there, then come back.</p>}
        {msg && <div className="notice warn small">{msg}</div>}
      </div>
    </div>
  );
}

// Bottom of every page on computers.
function SiteFooter({ nav, me }) {
  const channel = 'mekina360';
  const links = [
    ['Buy', [['Cars for sale', () => nav.tab('market')], ['Price guide', () => nav.push({ s: 'guide' })], ['Loan calculator', () => nav.push({ s: 'calc' })], ['Electric car garages', () => nav.push({ s: 'garages' })]]],
    ['Sell & rent out', [['Sell your car', () => nav.tab('sell')], ['Rent out your car', () => nav.push({ s: 'sell', kind: 'rent' })], ['What’s my car worth?', () => nav.push({ s: 'value' })]]],
    ['Rent', [['Cars for rent', () => nav.tab('rent')], ['Wedding & event cars', () => nav.tab('rent')]]],
    ['Mekina360', [
      ['Telegram channel', () => openTg(`https://t.me/${channel}`)],
      ...(me.bot ? [['Telegram bot', () => openTg(`https://t.me/${me.bot}`)]] : []),
      ...(me.settings.support_username ? [['Contact support', () => openTg(`https://t.me/${me.settings.support_username.replace('@', '')}`)]] : []),
    ]],
  ];
  return (
    <footer className="site-footer">
      <div className="site-footer-in">
        <div className="footer-brand">
          <Wordmark />
          <p>Buy, sell and rent cars in Ethiopia. Every listing is reviewed before it goes live.</p>
          <InstallApp />
        </div>
        {links.map(([h, items]) => (
          <div key={h} className="footer-col">
            <h4>{h}</h4>
            {items.map(([label, fn]) => <button key={label} onClick={fn}>{label}</button>)}
          </div>
        ))}
      </div>
      <div className="site-footer-base">© {new Date().getFullYear()} Mekina360 · Addis Ababa, Ethiopia</div>
    </footer>
  );
}

// Language choice: shown on first open, and from the header 🌐 button or Me › Language.
function LangGate({ current, onChoose, onClose }) {
  return (
    <div className="gate join-gate lang-gate">
      <Wordmark />
      <div className="join-card">
        <span className="empty-ic"><Icon n="globe" size={26} /></span>
        <h1>ቋንቋ ይምረጡ<br /><span className="muted">Choose language</span></h1>
        <button className={`lang-choice ${current === 'am' ? 'on' : ''}`} onClick={() => onChoose('am')}>
          <b>አማርኛ</b><span>ከEnglish ጋር የተቀላቀለ · Amharic with English</span>
        </button>
        <button className={`lang-choice ${current === 'en' ? 'on' : ''}`} onClick={() => onChoose('en')}>
          <b>English</b><span>All in English</span>
        </button>
        <p className="muted small">በማንኛውም ጊዜ ከላይ ባለው 🌐 ቁልፍ መቀየር ይችላሉ። · You can change it any time with the 🌐 button at the top.</p>
        {onClose && <Btn kind="ghost" className="wide" onClick={onClose}>{t('Back')}</Btn>}
      </div>
    </div>
  );
}
