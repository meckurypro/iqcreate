// src/admin/Team.tsx
// Superadmin only: give people admin or staff access. The database checks the role on every call.
import { useCallback, useEffect, useState } from 'react'
import { LoaderCircle, Trash2, UserPlus } from 'lucide-react'
import { errorText, supabase } from '../lib'

type Member = { email: string; role: 'superadmin' | 'admin' | 'staff'; full_name: string; signed_up: boolean; created_at: string }

const roleHelp = {
  admin: 'Everything except the team list: quotes, prices, samples, requests and films.',
  staff: 'Requests, client details and scripts, uploading films and moving paid projects through production.',
}

export default function Team() {
  const [members, setMembers] = useState<Member[] | null>(null)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'admin' | 'staff'>('staff')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    if (!supabase) return
    const { data, error } = await supabase.rpc('iq_create_list_team')
    if (error) setErr(errorText(error)); else setMembers(data as Member[])
  }, [])
  useEffect(() => { void load() }, [load])

  async function setMemberRole(target: string, next: 'admin' | 'staff' | null, label: string) {
    if (!supabase) return
    if (next === null && !window.confirm(`Remove ${target} from the team?`)) return
    setBusy(target); setErr(''); setMsg('')
    const { error } = await supabase.rpc('iq_create_set_role', { p_email: target, p_role: next })
    if (error) setErr(errorText(error)); else { setMsg(label); if (target === email.trim().toLowerCase()) setEmail(''); await load() }
    setBusy('')
  }

  return <div className="adm-stack">
    <div className="adm-card">
      <h2>Add someone to the team</h2>
      <p className="adm-muted">They get access as soon as they sign in with this email. If they haven't created an account yet, the role waits for them.</p>
      <div className="adm-team-add">
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" aria-label="Email" />
        <select value={role} onChange={e => setRole(e.target.value as 'admin' | 'staff')} aria-label="Role"><option value="staff">Staff</option><option value="admin">Admin</option></select>
        <button type="button" className="adm-btn" disabled={!email.includes('@') || !!busy} onClick={() => void setMemberRole(email.trim().toLowerCase(), role, `${email.trim()} is now ${role}.`)}><UserPlus size={14} /> Add</button>
      </div>
      <p className="adm-muted" style={{ marginTop: 10 }}><strong>Admin:</strong> {roleHelp.admin}<br /><strong>Staff:</strong> {roleHelp.staff}</p>
    </div>
    <div className="adm-card">
      <h2>Team</h2>
      {!members && !err && <div className="adm-empty"><LoaderCircle className="spin" size={18} /> Loading…</div>}
      <ul className="adm-team">
        {members?.map(m => <li key={m.email}>
          <div><strong>{m.full_name || m.email}</strong><small>{m.full_name ? `${m.email} · ` : ''}{m.signed_up ? 'signed up' : 'has not signed up yet'}</small></div>
          {m.role === 'superadmin'
            ? <span className="adm-role adm-role-superadmin">superadmin</span>
            : <div className="adm-team-actions">
              <select value={m.role} disabled={busy === m.email} onChange={e => void setMemberRole(m.email, e.target.value as 'admin' | 'staff', `${m.email} is now ${e.target.value}.`)} aria-label={`Role for ${m.email}`}><option value="staff">Staff</option><option value="admin">Admin</option></select>
              <button type="button" aria-label={`Remove ${m.email}`} disabled={busy === m.email} onClick={() => void setMemberRole(m.email, null, `${m.email} was removed.`)}><Trash2 size={14} /></button>
            </div>}
        </li>)}
      </ul>
      {msg && <div className="adm-msg-ok">{msg}</div>}
      {err && <div className="adm-msg-error">{err}</div>}
    </div>
  </div>
}
