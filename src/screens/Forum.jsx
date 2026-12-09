import { useCallback, useEffect, useRef, useState } from 'react';
import { api, qs, ago, birr, errText, toast, haptic, confirmBox, openTg, shrink } from '../lib.js';
import { useApp, Icon, Btn, Badge, Chips, Loader, Empty, Field, Avatar, Row, Seg } from '../ui.jsx';
import { Msg, Composer, report } from './Comments.jsx';

// ---------- the Forum tab ----------
export default function Forum() {
  const { me, nav } = useApp();
  const topics = me.settings.forum_topics || [];
  const [topic, setTopic] = useState('');
  const [view, setView] = useState('latest');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState(null);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);

  useEffect(() => { const t = setTimeout(() => { setPage(0); setQuery(q.trim()); }, 400); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    let off = false;
    api(`forum?${qs({ topic, q: query, page, sort: view === 'top' ? 'top' : '', mine: view === 'mine' ? 1 : '' })}`)
      .then((r) => { if (off) return; setItems((old) => (page ? [...(old || []), ...r.items] : r.items)); setMore(r.more); })
      .catch((e) => { if (!off) { toast(errText(e)); setItems([]); } });
    return () => { off = true; };
  }, [topic, query, page, view]);
  const reset = (fn) => (v) => { setPage(0); setItems(null); fn(v); };

  if (me.settings.forum_enabled === false) {
    return <div className="page"><Empty icon="forum" title="The forum is closed for now">Check back soon.</Empty></div>;
  }
  return (
    <div className="page">
      <div className="forum-head">
        <div>
          <h1 className="page-title">Community</h1>
          <p className="muted small">Ask about buying, prices, papers and repairs with Ethiopian drivers and mechanics.</p>
        </div>
        <Btn size="sm" icon="plus" onClick={() => nav.push({ s: 'newpost' })}>New post</Btn>
      </div>
      <label className="search">
        <Icon n="search" size={18} />
        <input type="search" placeholder="Search posts" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
      </label>
      <Seg value={view} onChange={reset(setView)} options={[['latest', 'Latest'], ['top', 'Top'], ['mine', 'My posts']]} />
      <Chips value={topic} onChange={reset(setTopic)} options={topics} />
      {items === null ? <Loader /> : items.length === 0 ? (
        <Empty icon="forum" title={view === 'mine' ? 'You haven’t posted yet' : 'No posts here yet'}>
          Start the conversation: ask for advice, share a setup, or recommend a teacher.
          <Btn icon="plus" onClick={() => nav.push({ s: 'newpost', topic })}>New post</Btn>
        </Empty>
      ) : (
        <div className="post-list">
          {items.map((p) => <PostCard key={p.id} p={p} onOpen={() => nav.push({ s: 'post', id: p.id })} />)}
          {more && <Btn kind="ghost" className="wide" onClick={() => setPage(page + 1)}>Load more</Btn>}
        </div>
      )}
    </div>
  );
}

function PostCard({ p, onOpen }) {
  return (
    <button className="post-card" onClick={onOpen}>
      <div className="post-card-main">
        <div className="post-meta-top">
          {p.pinned && <Badge tone="brass" icon="pin">Pinned</Badge>}
          <Badge>{p.topic}</Badge>
          {p.locked && <Icon n="lock" size={13} />}
          {p.hidden && <Badge tone="bad">Hidden</Badge>}
        </div>
        <div className="post-title">{p.title}</div>
        {p.body && <div className="post-snippet">{p.body}</div>}
        <div className="post-foot">
          <Avatar name={p.user?.name || '?'} size={20} />
          <span>{p.user?.name || 'Member'}</span>
          <span>· {ago(p.created_at)}</span>
          <span className="grow" />
          <span className={p.liked ? 'liked' : ''}><Icon n="heart" size={14} /> {p.like_count}</span>
          <span><Icon n="chat" size={14} /> {p.reply_count}</span>
        </div>
      </div>
      {p.photos?.[0] && <img className="post-thumb" src={p.photos[0]} alt="" loading="lazy" />}
    </button>
  );
}

// ---------- one post with its replies ----------
export function ForumPost({ id }) {
  const { me, nav } = useApp();
  const [p, setP] = useState(null);
  const [err, setErr] = useState(null);
  const load = useCallback(() => api(`forum/${id}`).then(setP).catch(setErr), [id]);
  useEffect(() => { load(); }, [load]);
  if (err) return <Empty icon="x" title="Post not available">{errText(err)}</Empty>;
  if (!p) return <Loader />;

  const like = async () => {
    haptic();
    setP({ ...p, liked: !p.liked, like_count: p.like_count + (p.liked ? -1 : 1) });
    try { const r = await api(`forum/${p.id}/like`, { method: 'POST' }); setP((x) => ({ ...x, ...r })); } catch (e) { toast(errText(e)); load(); }
  };
  const del = async () => {
    if (!(await confirmBox('Delete this post and all its replies?'))) return;
    try { await api(`forum/${p.id}`, { method: 'DELETE' }); toast('Post deleted.'); nav.pop(); } catch (e) { toast(errText(e)); }
  };
  const admin = async (action, msg) => {
    try { await api(`admin/community/post/${p.id}`, { method: 'POST', body: { action } }); toast(msg); load(); } catch (e) { toast(errText(e)); }
  };
  const reply = async (body) => {
    try { await api(`forum/${p.id}/replies`, { method: 'POST', body: { body } }); haptic(); await load(); return true; }
    catch (e) { haptic('error'); toast(errText(e)); return false; }
  };
  const delReply = async (r) => {
    if (!(await confirmBox('Delete this reply?'))) return;
    try { await api(`forum/replies/${r.id}`, { method: 'DELETE' }); load(); } catch (e) { toast(errText(e)); }
  };
  const share = () => openTg(`https://t.me/share/url?url=${encodeURIComponent(p.share_url)}&text=${encodeURIComponent(`${p.title} · Chifche Cars community`)}`);
  const canReply = !p.locked || me.user.is_admin;

  return (
    <div className="page forum-post">
      <div className="post-meta-top">
        {p.pinned && <Badge tone="brass" icon="pin">Pinned</Badge>}
        <Badge>{p.topic}</Badge>
        {p.locked && <Badge icon="lock">Locked</Badge>}
        {p.hidden && <Badge tone="bad">Hidden</Badge>}
      </div>
      <h1 className="post-h1">{p.title}</h1>
      <button className="post-author" onClick={() => nav.push({ s: 'profile', id: p.user.id })}>
        <Avatar name={p.user?.name || '?'} size={36} />
        <span>
          <strong>{p.user?.name || 'Member'}</strong> {p.user?.is_admin && <Badge tone="info">Admin</Badge>} {p.user?.verified && <Icon n="shield" size={13} className="ok-ic" />}
          <span className="muted small block">{ago(p.created_at)}</span>
        </span>
      </button>
      {p.body && <p className="pre post-body">{p.body}</p>}
      {p.photos?.length > 0 && <div className="post-photos">{p.photos.map((u) => <img key={u} src={u} alt="" />)}</div>}
      {p.listing && (
        <div className="block tight">
          <Row img={p.listing.photos?.[0] || ''} title={p.listing.title} sub={`${birr(p.listing.price)}${p.listing.status === 'sold' ? ' · Sold' : ''}`}
            right={<Icon n="chevron" size={18} />} onClick={() => nav.push({ s: 'listing', id: p.listing.id })} />
        </div>
      )}
      <div className="post-actions">
        <button className={p.liked ? 'on' : ''} onClick={like}><Icon n="heart" size={18} />{p.like_count || ''} Helpful</button>
        <button onClick={share}><Icon n="share" size={18} />Share</button>
        {!p.mine && <button onClick={() => report('post', p.id)}><Icon n="flag" size={18} />Report</button>}
        {p.can_delete && <button onClick={del}><Icon n="trash" size={18} />Delete</button>}
      </div>
      {me.user.is_admin && (
        <div className="admin-mini">
          <Btn size="sm" kind="ghost" icon="pin" onClick={() => admin('pin', p.pinned ? 'Unpinned.' : 'Pinned to the top.')}>{p.pinned ? 'Unpin' : 'Pin'}</Btn>
          <Btn size="sm" kind="ghost" icon="lock" onClick={() => admin('lock', p.locked ? 'Unlocked.' : 'Locked.')}>{p.locked ? 'Unlock' : 'Lock'}</Btn>
          <Btn size="sm" kind="ghost" icon="eye" onClick={() => admin(p.hidden ? 'unhide' : 'hide', p.hidden ? 'Visible again.' : 'Hidden from everyone.')}>{p.hidden ? 'Unhide' : 'Hide'}</Btn>
        </div>
      )}

      <h2 className="replies-h">{p.replies.length ? `${p.replies.length} ${p.replies.length === 1 ? 'reply' : 'replies'}` : 'No replies yet'}</h2>
      <div className="thread-list">
        {p.replies.map((r) => (
          <Msg key={r.id} m={r} role={r.is_op ? 'Author' : null} onDelete={() => delReply(r)} onReport={() => report('reply', r.id)} />
        ))}
      </div>
      {canReply ? (
        <div className="sticky-composer">
          <Composer placeholder={p.replies.length ? 'Add a reply…' : 'Be the first to reply…'} onSend={reply} maxLength={2000} />
        </div>
      ) : <div className="notice"><Icon n="lock" size={16} /> This post is locked. No new replies.</div>}
    </div>
  );
}

// ---------- new post ----------
export function NewPost({ topic: initialTopic, listing }) {
  const { me, nav } = useApp();
  const topics = me.settings.forum_topics || [];
  const [f, setF] = useState({ topic: initialTopic || (listing ? topics[0] : ''), title: listing ? `What do you think of this ${listing.title}?` : '', body: '' });
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState('');
  const fileRef = useRef();

  const add = async (files) => {
    const list = [...files].slice(0, 4 - photos.length);
    try { const out = await Promise.all(list.map((x) => shrink(x))); setPhotos((p) => [...p, ...out]); } catch { toast('Could not read one of those photos.'); }
  };
  const submit = async () => {
    if (!f.topic) return toast('Choose a topic.');
    if (f.title.trim().length < 5) return toast('Give your post a title of at least 5 characters.');
    try {
      const urls = [];
      for (let i = 0; i < photos.length; i++) { setBusy(`Uploading photo ${i + 1} of ${photos.length}…`); urls.push((await api('upload', { method: 'POST', body: { data: photos[i] } })).url); }
      setBusy('Posting…');
      const r = await api('forum', { method: 'POST', body: { ...f, photos: urls, listing_id: listing?.id } });
      haptic(); toast('Posted.');
      nav.replace({ s: 'post', id: r.id });
    } catch (e) { haptic('error'); toast(errText(e)); }
    setBusy('');
  };

  return (
    <div className="page form">
      <h1 className="page-title">New post</h1>
      <Field label="Topic">
        <select value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })}>
          <option value="">Choose a topic</option>
          {topics.map((t) => <option key={t}>{t}</option>)}
        </select>
      </Field>
      <Field label="Title"><input maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Is a 2012 Vitz with 180,000 km still a good buy?" /></Field>
      <Field label="Details" hint="Give enough detail for people to help: your budget, your setup, what you’ve tried.">
        <textarea rows={7} maxLength={4000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
      </Field>
      {listing && (
        <Field label="About this car">
          <div className="block tight"><Row img={listing.photos?.[0] || ''} title={listing.title} sub={birr(listing.price)} /></div>
        </Field>
      )}
      <Field label="Photos (optional)" hint="Up to 4.">
        <div className="photo-grid">
          {photos.map((u, i) => (
            <div key={u.slice(-40) + i} className="photo">
              <img src={u} alt="" />
              <div className="photo-tools"><button onClick={() => setPhotos(photos.filter((_, j) => j !== i))} aria-label="Remove photo"><Icon n="x" size={14} /></button></div>
            </div>
          ))}
          {photos.length < 4 && <button className="photo add" onClick={() => fileRef.current.click()}><Icon n="camera" size={24} /><span>Add</span></button>}
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      </Field>
      <div className="notice"><Icon n="shield" size={16} /> Be respectful. No selling in the forum: list your car in Sell so buyers can make offers.</div>
      <Btn className="wide" disabled={!!busy} onClick={submit}>{busy || 'Post'}</Btn>
    </div>
  );
}
