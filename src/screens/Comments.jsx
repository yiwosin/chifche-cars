import { useCallback, useEffect, useState } from 'react';
import { api, ago, errText, toast, haptic, confirmBox } from '../lib.js';
import { useApp, Icon, Badge, Loader, Avatar } from '../ui.jsx';

// One message in a comment thread or a forum reply list.
export function Msg({ m, role, small, onReply, onDelete, onReport }) {
  const { nav } = useApp();
  const u = m.user || {};
  return (
    <div className={`msg ${small ? 'sm' : ''}`}>
      <button className="msg-av" onClick={() => u.id && nav.push({ s: 'profile', id: u.id })} aria-label={u.name}>
        <Avatar name={u.name || '?'} size={small ? 28 : 34} />
      </button>
      <div className="msg-main">
        <div className="msg-head">
          <strong>{u.name || 'Member'}</strong>
          {role && <Badge tone="brass">{role}</Badge>}
          {u.is_admin && <Badge tone="info">Admin</Badge>}
          {u.verified && <Icon n="shield" size={13} className="ok-ic" />}
          <span className="muted small">{ago(m.created_at)}</span>
          {m.hidden && <Badge tone="bad">Hidden</Badge>}
        </div>
        <p className="msg-body pre">{m.body}</p>
        <div className="msg-actions">
          {onReply && <button onClick={onReply}>Reply</button>}
          {m.can_delete && onDelete && <button onClick={onDelete}>Delete</button>}
          {!m.mine && onReport && <button onClick={onReport}>Report</button>}
        </div>
      </div>
    </div>
  );
}

export function Composer({ placeholder, replyTo, onCancelReply, onSend, maxLength = 1000 }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (text.trim().length < 2 || busy) return;
    setBusy(true);
    if (await onSend(text.trim())) setText('');
    setBusy(false);
  };
  return (
    <div className="composer">
      {replyTo && (
        <div className="replying">Replying to <b>{replyTo}</b><button onClick={onCancelReply} aria-label="Cancel reply"><Icon n="x" size={14} /></button></div>
      )}
      <div className="composer-row">
        <textarea rows={text.length > 80 ? 4 : 2} maxLength={maxLength} value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} />
        <button className="send-btn" disabled={busy || text.trim().length < 2} onClick={send} aria-label="Send"><Icon n="send" size={20} /></button>
      </div>
    </div>
  );
}

export async function report(kind, id) {
  if (!(await confirmBox('Report this to the Chifche Cars admins? They will review it.'))) return;
  try { await api(`flag/${kind}/${id}`, { method: 'POST', body: {} }); haptic(); toast('Thanks. The admins will take a look.'); }
  catch (e) { toast(errText(e)); }
}

// Public questions and answers under a listing.
export default function Comments({ l }) {
  const { me } = useApp();
  const [items, setItems] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const load = useCallback(() => api(`listings/${l.id}/comments`).then(setItems).catch(() => setItems([])), [l.id]);
  useEffect(() => { load(); }, [load]);

  const enabled = me.settings.comments_enabled !== false;
  if (!enabled && !items?.length) return null;
  const canPost = enabled && l.status === 'approved';
  const top = (items || []).filter((c) => !c.parent_id);
  const kids = (id) => items.filter((c) => c.parent_id === id);

  const send = async (body) => {
    try {
      await api(`listings/${l.id}/comments`, { method: 'POST', body: { body, parent_id: replyTo?.id } });
      haptic();
      toast(l.own ? 'Posted.' : replyTo ? 'Reply posted.' : 'Posted. The seller has been notified.');
      setReplyTo(null);
      await load();
      return true;
    } catch (e) { haptic('error'); toast(errText(e)); return false; }
  };
  const del = async (c) => {
    if (!(await confirmBox('Delete this comment?'))) return;
    try { await api(`comments/${c.id}`, { method: 'DELETE' }); await load(); } catch (e) { toast(errText(e)); }
  };
  const one = (c, small) => (
    <Msg key={c.id} m={c} small={small} role={c.is_seller ? 'Seller' : null}
      onReply={canPost ? () => setReplyTo({ id: c.parent_id || c.id, name: c.user?.name || 'Member' }) : null}
      onDelete={() => del(c)} onReport={() => report('comment', c.id)} />
  );

  return (
    <section className="block comments" id="comments">
      <h2><Icon n="chat" size={16} /> Questions &amp; comments{items?.length ? <span className="muted"> · {items.length}</span> : null}</h2>
      {items === null ? <Loader /> : top.length === 0 ? (
        <p className="muted small">{l.own ? 'No questions yet. Buyers can ask here, and everyone sees your answers.' : 'No questions yet. Ask the seller anything. Everyone sees the answer.'}</p>
      ) : (
        <div className="thread-list">
          {top.map((c) => (
            <div key={c.id} className="thread">
              {one(c)}
              {kids(c.id).length > 0 && <div className="replies">{kids(c.id).map((k) => one(k, true))}</div>}
            </div>
          ))}
        </div>
      )}
      {canPost && (
        <Composer placeholder={l.own ? 'Add details or answer a question…' : 'Ask about service history, papers, a test drive…'}
          replyTo={replyTo?.name} onCancelReply={() => setReplyTo(null)} onSend={send} />
      )}
      {!canPost && enabled && l.status === 'sold' && <p className="muted small">This car is sold, so comments are closed.</p>}
    </section>
  );
}

