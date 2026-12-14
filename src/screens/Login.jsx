import { t } from '../i18n.js';
import { useEffect, useRef, useState } from 'react';
import { api, errText, haptic, setSession } from '../lib.js';
import { Sheet, Btn, Icon, Loader } from '../ui.jsx';
import { installMode, onInstallChange, promptInstall } from '../pwa.js';

// "Log in with Telegram": the site gets a one-time link, the person taps Start in the Mekina360 bot,
// and this sheet picks up the confirmed login by itself.
export function LoginSheet({ open, why, onClose, onDone }) {
  const [link, setLink] = useState(null);
  const [code, setCode] = useState('');
  const [state, setState] = useState('idle'); // idle | waiting | expired | error
  const token = useRef(null);

  const start = async () => {
    setState('idle'); setLink(null); token.current = null;
    try {
      const r = await api('login/start', { method: 'POST', body: {} });
      token.current = r.token; setCode(r.code); setLink(r.link);
    } catch (e) { setState('error'); setLink(errText(e)); }
  };

  useEffect(() => { if (open) start(); else token.current = null; }, [open]);

  useEffect(() => {
    if (!open || state !== 'waiting') return undefined;
    let stop = false;
    const tick = async () => {
      if (stop || !token.current) return;
      try {
        const r = await api(`login/check?token=${encodeURIComponent(token.current)}`);
        if (r.session) { setSession(r.session); haptic(); onDone(); return; }
      } catch (e) { if (e.code === 'login_expired') { setState('expired'); return; } }
      if (!stop) setTimeout(tick, document.visibilityState === 'visible' ? 2000 : 4000);
    };
    tick();
    return () => { stop = true; };
  }, [open, state, onDone]);

  return (
    <Sheet open={open} onClose={onClose} title="Log in">
      <div className="login">
        <span className="empty-ic"><Icon n="user" size={26} /></span>
        <h2>{t('Log in with Telegram')}</h2>
        <p className="muted">{why || 'Save cars, make offers, book rentals and sell your car.'} Your Mekina360 account is your Telegram account, so everything you do in the Telegram app shows up here too.</p>
        {state === 'error' && <div className="notice warn small">{link}</div>}
        {state === 'expired' && <div className="notice warn small">That login link expired. Get a new one below.</div>}
        {state === 'error' || state === 'expired' ? (
          <Btn className="wide" onClick={start}>{t('Try again')}</Btn>
        ) : !link ? <Loader /> : (
          <>
            <a className="btn pri wide tg-login" href={link} target="_blank" rel="noopener noreferrer" onClick={() => setState('waiting')}>
              <Icon n="send" size={18} />Log in with Telegram
            </a>
            <div className="login-code"><span className="small muted">{t('Your code')}</span><b>{code}</b></div>
            {state === 'waiting' ? (
              <div className="login-wait"><Loader /><p className="small">In the Mekina360 bot, tap <b>Start</b>, check the code matches, then tap <b>{t('Yes, log me in')}</b>. This page continues by itself.</p></div>
            ) : (
              <ol className="login-steps small">
                <li>Telegram opens the Mekina360 bot. Tap <b>Start</b>.</li>
                <li>Check the bot shows the same code, then tap <b>{t('Yes, log me in')}</b>.</li>
                <li>Come back here: you’re logged in.</li>
              </ol>
            )}
            <p className="muted small">No Telegram on this device? Open this page on your phone, or install Telegram first.</p>
          </>
        )}
      </div>
    </Sheet>
  );
}

// A small card shown on screens that need an account.
export function LoginCard({ icon = 'user', title, children, onLogin }) {
  return (
    <div className="page">
      <div className="empty login-card">
        <span className="empty-ic"><Icon n={icon} size={26} /></span>
        <h3>{title}</h3>
        <p>{children}</p>
        <Btn icon="send" onClick={onLogin}>{t('Log in with Telegram')}</Btn>
      </div>
    </div>
  );
}

// "Install the app" row and instructions, shown on the website only.
export function InstallApp({ compact }) {
  const [mode, setMode] = useState(installMode());
  const [help, setHelp] = useState(false);
  useEffect(() => onInstallChange(() => setMode(installMode())), []);
  if (!mode) return null;
  const go = async () => { if (mode === 'prompt') { if (await promptInstall()) setMode(null); } else setHelp(true); };
  return (
    <>
      {compact ? (
        <button className="icon-btn" onClick={go} aria-label={t('Install the app')}><Icon n="download" /></button>
      ) : (
        <div className="install-card">
          <img src="/icons/icon-192.png" alt="" width={44} height={44} />
          <div className="grow">
            <b>{t('Get the Mekina360 app')}</b>
            <span className="small muted">Free. Opens full screen from your home screen, like any app.</span>
          </div>
          <Btn size="sm" onClick={go}>{t('Install')}</Btn>
        </div>
      )}
      <Sheet open={help} onClose={() => setHelp(false)} title="Install the app">
        {mode === 'ios' ? (
          <ol className="login-steps">
            <li>Open this page in <b>Safari</b>.</li>
            <li>Tap the <b>{t('Share')}</b> button <Icon n="share" size={16} /> at the bottom.</li>
            <li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li>
          </ol>
        ) : (
          <ol className="login-steps">
            <li>Open this page in <b>Chrome</b> (Android or computer).</li>
            <li>Tap the menu <b>⋮</b>.</li>
            <li>Choose <b>{t('Install app')}</b> or <b>Add to Home screen</b>.</li>
          </ol>
        )}
        <p className="muted small">Mekina360 then opens from your home screen in its own window. You stay logged in.</p>
      </Sheet>
    </>
  );
}
