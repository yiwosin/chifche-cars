import { useEffect, useMemo, useRef, useState } from 'react';
import { api, errText, toast, haptic, shrink, tg, confirmBox } from '../lib.js';
import { Btn, Field, Sheet, Toggle } from '../ui.jsx';
import { TEMPLATES, defaultsFor, render, loadFonts } from './postTemplates.js';

const GROUPS = [...new Set(TEMPLATES.map((t) => t.group))];
const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

export default function PostMaker() {
  const [tid, setTid] = useState(TEMPLATES[0].id);
  const [saved, setSaved] = useState(null); // admin-saved default text per template
  const [values, setValues] = useState({}); // { templateId: { key: text } }
  const [photos, setPhotos] = useState({}); // { templateId: { key: { src, img } } }
  const [fontsOk, setFontsOk] = useState(false);
  const [fit, setFit] = useState({ fits: true, scale: 1 });
  const [busy, setBusy] = useState('');
  const [send, setSend] = useState(null);
  const canvasRef = useRef();
  const fileRef = useRef();
  const pickKey = useRef(null);

  const t = useMemo(() => TEMPLATES.find((x) => x.id === tid), [tid]);
  const v = values[tid] || (saved ? defaultsFor(t, saved[tid]) : defaultsFor(t));
  const imgs = Object.fromEntries(Object.entries(photos[tid] || {}).map(([k, p]) => [k, p.img]));

  useEffect(() => { loadFonts().then(() => setFontsOk(true)); }, []);
  useEffect(() => { api('admin/settings').then((s) => setSaved(s.post_templates || {})).catch(() => setSaved({})); }, []);
  useEffect(() => { // redraw on every change
    if (!canvasRef.current) return;
    const r = render(canvasRef.current, t, v, imgs, { preview: true });
    setFit((p) => (p.fits === r.fits && p.scale === r.scale ? p : r));
  });

  const set = (key, val) => setValues((all) => ({ ...all, [tid]: { ...v, [key]: val } }));
  const addPhoto = async (file) => {
    const key = pickKey.current;
    if (!file || !key) return;
    try {
      const src = await shrink(file, 1600);
      const img = await loadImage(src);
      setPhotos((all) => ({ ...all, [tid]: { ...(all[tid] || {}), [key]: { src, img } } }));
    } catch { toast('Could not read that photo.'); }
  };
  const removePhoto = (key) => setPhotos((all) => { const p = { ...(all[tid] || {}) }; delete p[key]; return { ...all, [tid]: p }; });

  // Draw the final image (no placeholder labels) and upload it.
  const exportImage = async () => {
    const c = document.createElement('canvas');
    render(c, t, v, imgs, { preview: false });
    const r = await api('admin/post-image', { method: 'POST', body: { data: c.toDataURL('image/jpeg', 0.92) } });
    return r.url;
  };
  const run = async (label, fn) => {
    setBusy(label);
    try { await fn(); haptic(); } catch (e) { haptic('error'); toast(errText(e)); }
    setBusy('');
  };
  const download = () => run('Preparing…', async () => {
    const url = await exportImage();
    const name = `chifche-${t.id}-${new Date().toISOString().slice(0, 10)}.jpg`;
    if (tg?.downloadFile && (!tg.isVersionAtLeast || tg.isVersionAtLeast('8.0'))) tg.downloadFile({ url, file_name: name });
    else { const a = document.createElement('a'); a.href = url; a.download = name; a.target = '_blank'; a.rel = 'noreferrer'; a.click(); }
  });
  const sendToMe = () => run('Sending…', async () => {
    const url = await exportImage();
    await api('admin/post-send', { method: 'POST', body: { url, target: 'me', template: t.id } });
    toast('Sent to your chat with the bot.');
  });
  const postToChannel = () => run('Posting…', async () => {
    const url = await exportImage();
    await api('admin/post-send', { method: 'POST', body: { url, target: 'channel', caption: send.caption, button: send.button, template: t.id } });
    setSend(null);
    toast('Posted to the channel.');
  });
  const saveDefaults = () => run('Saving…', async () => {
    const next = { ...(saved || {}), [tid]: v };
    await api('admin/settings', { method: 'POST', body: { post_templates: next } });
    setSaved(next);
    toast(`Saved. ${t.name} now starts with this text.`);
  });
  const reset = async () => {
    if (!(await confirmBox(`Reset ${t.name} to the original template text? Photos stay.`))) return;
    const next = { ...(saved || {}) };
    delete next[tid];
    setValues((all) => { const a = { ...all }; delete a[tid]; return a; });
    if (saved?.[tid]) { await api('admin/settings', { method: 'POST', body: { post_templates: next } }).catch((e) => toast(errText(e))); setSaved(next); }
  };

  return (
    <div className="post-maker">
      <div className="pm-templates">
        {GROUPS.map((g) => (
          <div key={g} className="pm-group">
            <span className="field-label">{g}</span>
            <div className="chips wrap">
              {TEMPLATES.filter((x) => x.group === g).map((x) => (
                <button key={x.id} className={`chip ${x.id === tid ? 'on' : ''}`} onClick={() => setTid(x.id)}>{x.name}</button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="pm-body">
        <div className="pm-fields form">
          {t.fields.map((fd) => (fd.type === 'photo' ? (
            <Field key={fd.key} label={fd.label}>
              {photos[tid]?.[fd.key] ? (
                <div className="pm-photo">
                  <img src={photos[tid][fd.key].src} alt="" />
                  <Btn size="sm" kind="ghost" onClick={() => { pickKey.current = fd.key; fileRef.current.click(); }}>Change</Btn>
                  <Btn size="sm" kind="ghost" icon="x" onClick={() => removePhoto(fd.key)}>Remove</Btn>
                </div>
              ) : (
                <Btn kind="ghost" icon="camera" onClick={() => { pickKey.current = fd.key; fileRef.current.click(); }}>Add photo</Btn>
              )}
            </Field>
          ) : (
            <Field key={fd.key} label={fd.label}>
              {fd.type === 'textarea'
                ? <textarea rows={3} value={v[fd.key] ?? ''} onChange={(e) => set(fd.key, e.target.value)} />
                : <input value={v[fd.key] ?? ''} onChange={(e) => set(fd.key, e.target.value)} />}
            </Field>
          )))}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { addPhoto(e.target.files[0]); e.target.value = ''; }} />
          <div className="pm-links">
            <button onClick={saveDefaults} disabled={!!busy}>Save this text as the template’s default</button>
            <button onClick={reset}>Reset to original text</button>
          </div>
        </div>

        <div className="pm-preview">
          <canvas ref={canvasRef} width="1080" height="1080" aria-label={`${t.name} preview`} />
          {!fontsOk && <p className="muted small">Loading fonts…</p>}
          {fit.scale < 1 && fit.fits && <p className="muted small">Text was made {Math.round((1 - fit.scale) * 100)}% smaller to fit. Shorten it for bigger text.</p>}
          {!fit.fits && <div className="notice warn small">There’s too much text to fit. Shorten the longest fields.</div>}
          <p className="muted small">Placeholder labels on empty photo boxes don’t appear in the final image. Lines with a “Bold part: rest” label show the words before the colon in bold.</p>
          <div className="pm-actions">
            <Btn icon="megaphone" disabled={!!busy || !fit.fits} onClick={() => setSend({ caption: '', button: true })}>Post to channel</Btn>
            <Btn kind="ghost" icon="chat" disabled={!!busy || !fit.fits} onClick={sendToMe}>{busy === 'Sending…' ? busy : 'Send to me'}</Btn>
            <Btn kind="ghost" icon="share" disabled={!!busy || !fit.fits} onClick={download}>{busy === 'Preparing…' ? busy : 'Download'}</Btn>
          </div>
        </div>
      </div>

      <Sheet open={!!send} onClose={() => setSend(null)} title="Post to the channel">
        {send && (
          <>
            <p className="muted">The image goes to the channel with this caption. Copy the matching caption from the Content templates tab of your copy doc.</p>
            <Field label={`Caption (${send.caption.length} / 1,024)`}><textarea rows={6} maxLength={1024} value={send.caption} onChange={(e) => setSend({ ...send, caption: e.target.value })} placeholder="🎓 Gear school: …" /></Field>
            <Toggle label="Add an “Open Chifche Cars” button" checked={send.button} onChange={(b) => setSend({ ...send, button: b })} />
            <Btn className="wide" icon="megaphone" disabled={!!busy} onClick={postToChannel}>{busy === 'Posting…' ? busy : 'Post now'}</Btn>
          </>
        )}
      </Sheet>
    </div>
  );
}
