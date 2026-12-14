// Staff: give people access to parts of the dashboard (full admins only).
import { useEffect, useState } from 'react';
import { api, qs, ago, errText, toast, haptic, confirmBox, openTg } from '../lib.js';
import { Icon, Btn, Badge, Loader, Empty, Sheet, Field, Avatar } from '../ui.jsx';
import { PERMS, ROLES, roleLabel, rolePerms } from '../../lib/staff.js';

const permLabel = (k) => (PERMS.find((p) => p[0] === k) || [k, k])[1];

export default function StaffAdmin() {
  const [d, setD] = useState(null);
  const [edit, setEdit] = useState(null); // { user, role, perms }
  const [find, setFind] = useState(false);
  const load = () => api('admin/staff').then(setD).catch((e) => { toast(errText(e)); setD({ staff: [], admins: [] }); });
  useEffect(() => { load(); }, []);
  const save = async () => {
    try {
      await api(`admin/staff/${edit.user.id}`, { method: 'POST', body: { role: edit.role, perms: edit.perms } });
      haptic(); toast(`${edit.user.name} can now use the dashboard. They got a message on Telegram.`); setEdit(null); load();
    } catch (e) { toast(errText(e)); }
  };
  const remove = async (u) => {
    if (!(await confirmBox(`Remove ${u.name}’s staff access?`))) return;
    try { await api(`admin/staff/${u.id}`, { method: 'POST', body: { remove: true } }); haptic(); load(); } catch (e) { toast(errText(e)); }
  };
  if (!d) return <Loader />;
  return (
    <div className="staff-admin">
      <section className="block">
        <div className="row-between">
          <div><h2><Icon n="shield" size={16} /> Staff</h2>
            <p className="muted small">People who help run Mekina360. Each one only sees the parts of this dashboard you allow, and only gets the alerts for that work. Settings, Features switches and Staff stay with full admins.</p></div>
          <Btn icon="plus" onClick={() => setFind(true)}>Add staff</Btn>
        </div>
        {d.staff.length === 0 ? <Empty icon="shield" title="No staff yet">Add someone for support, reviewing listings, marketing or checking payments.</Empty> : (
          <div className="list">{d.staff.map((u) => (
            <div key={u.id} className="block req staff-row">
              <Avatar name={u.name} size={40} />
              <div className="grow">
                <b>{u.name}</b> {u.username && <span className="muted small">@{u.username}</span>} <Badge tone="info">{u.staff_role === 'custom' ? 'Custom' : roleLabel(u.staff_role)}</Badge>
                <div className="perm-chips">{(u.staff_perms || []).map((k) => <span key={k} className="perm-chip">{permLabel(k)}</span>)}</div>
                <div className="muted small">Last seen {ago(u.last_seen)}{u.banned ? ' · blocked' : ''}</div>
              </div>
              <div className="btn-row">
                {u.username && <Btn size="sm" kind="ghost" icon="chat" onClick={() => openTg(`https://t.me/${u.username}`)} aria-label="Message" />}
                <Btn size="sm" kind="ghost" icon="edit" onClick={() => setEdit({ user: u, role: u.staff_role, perms: u.staff_perms || [] })}>Change</Btn>
                <Btn size="sm" kind="ghost" icon="trash" onClick={() => remove(u)} aria-label="Remove" />
              </div>
            </div>
          ))}</div>
        )}
      </section>

      <section className="block">
        <h2><Icon n="gear" size={16} /> Full admins</h2>
        <p className="muted small">Full access to everything. Change this in Users.</p>
        <div className="perm-chips">{d.admins.map((a) => <span key={a.id} className="perm-chip strong">{a.name}{a.username ? ` @${a.username}` : ''}</span>)}</div>
      </section>

      <section className="block">
        <h2>What each role can do</h2>
        <div className="role-grid">
          {ROLES.map(([k, l, desc, perms]) => (
            <div key={k} className="role-card"><b>{l}</b><p className="muted small">{desc}</p>
              <div className="perm-chips">{perms.map((p) => <span key={p} className="perm-chip">{permLabel(p)}</span>)}</div></div>
          ))}
        </div>
      </section>

      <FindUser open={find} onClose={() => setFind(false)} onPick={(u) => { setFind(false); setEdit({ user: u, role: 'support', perms: rolePerms('support') }); }} />
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit ? `${edit.user.name}: access` : ''}>
        {edit && (
          <>
            <Field label="Role">
              <div className="role-pick">
                {ROLES.map(([k, l, desc]) => (
                  <button key={k} className={`role-opt ${edit.role === k ? 'on' : ''}`} onClick={() => setEdit({ ...edit, role: k, perms: rolePerms(k) })}>
                    <b>{l}</b><span>{desc}</span>
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Permissions" hint="A role fills these in. Tick or untick to fine-tune; the role then shows as Custom.">
              <div className="perm-list">
                {PERMS.map(([k, l, desc]) => (
                  <label key={k} className="perm-row">
                    <input type="checkbox" checked={edit.perms.includes(k)} onChange={(e) => {
                      const perms = e.target.checked ? [...edit.perms, k] : edit.perms.filter((x) => x !== k);
                      const match = ROLES.find(([, , , ps]) => ps.length === perms.length && ps.every((p) => perms.includes(p)));
                      setEdit({ ...edit, perms, role: match ? match[0] : 'custom' });
                    }} />
                    <span><b>{l}</b><span className="muted small">{desc}</span></span>
                  </label>
                ))}
              </div>
            </Field>
            <Btn className="wide" icon="check" disabled={!edit.perms.length} onClick={save}>{edit.user.staff_role ? 'Save changes' : 'Give access'}</Btn>
          </>
        )}
      </Sheet>
    </div>
  );
}

function FindUser({ open, onClose, onPick }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState(null);
  useEffect(() => {
    if (!open || q.trim().length < 2) { setRows(null); return undefined; }
    const t = setTimeout(() => api(`admin/users?${qs({ q })}`).then((r) => setRows(r.items || [])).catch(() => setRows([])), 300);
    return () => clearTimeout(t);
  }, [q, open]);
  return (
    <Sheet open={open} onClose={onClose} title="Add staff">
      <p className="muted small">They need to have opened the bot or the app once. Search by name, @username or phone.</p>
      <Field label="Find a person"><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. @hana or 0911…" /></Field>
      {rows === null ? null : rows.length === 0 ? <Empty icon="search" title="No one found" /> : (
        <div className="menu">{rows.map((u) => (
          <button key={u.id} disabled={u.is_admin || u.banned} onClick={() => onPick(u)}>
            <Avatar name={u.name} size={32} />
            <span className="grow"><b>{u.name}</b> <span className="muted small">{u.username ? `@${u.username}` : ''} {u.phone || ''}</span></span>
            {u.is_admin ? <Badge>Admin</Badge> : u.staff_role ? <Badge tone="info">{roleLabel(u.staff_role)}</Badge> : <Icon n="plus" size={16} />}
          </button>
        ))}</div>
      )}
    </Sheet>
  );
}
