// src/pages/Admin.tsx
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, LoaderCircle, LogOut } from 'lucide-react'
import '../admin/admin.css'
import PasswordInput from '../components/PasswordInput'
import { useAdmin } from '../admin/useAdmin'
import Requests from '../admin/Requests'
import SettingsEditor from '../admin/SettingsEditor'
import SamplesEditor from '../admin/SamplesEditor'
import Team from '../admin/Team'

export default function Admin() {
  const admin = useAdmin()
  const [tab, setTab] = useState<'requests' | 'settings' | 'samples' | 'team'>('requests')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'IQ Create Admin'
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex,nofollow'
    document.head.appendChild(meta)
    return () => { document.title = previousTitle; meta.remove() }
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setError('')
    setError(await admin.signIn(email, password))
    setBusy(false)
  }

  const header = <header className="adm-header">
    <Link to="/" className="brand" aria-label="IQ Create home"><span className="brand-mark">IQ<span>.</span></span><span className="brand-name">ADMIN</span></Link>
    <div className="adm-header-right">
      <Link to="/" className="adm-link">View site <ArrowUpRight size={13}/></Link>
      {(admin.status === 'admin' || admin.status === 'denied') && <button type="button" className="adm-link" onClick={() => void admin.signOut()}><LogOut size={13}/> Sign out</button>}
    </div>
  </header>

  if (admin.status === 'loading') return <div className="adm-page">{header}<div className="adm-empty"><LoaderCircle className="spin" size={18}/> Checking access…</div></div>

  if (admin.status === 'unconfigured') return <div className="adm-page">{header}<div className="adm-narrow adm-card"><h1>Admin unavailable</h1><p className="adm-muted">Supabase is not configured for this deployment (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).</p></div></div>

  if (admin.status === 'signed_out') return <div className="adm-page">{header}
    <form className="adm-narrow adm-card" onSubmit={submit}>
      <h1>Admin sign in</h1>
      <p className="adm-muted">For the IQ Create team only.</p>
      <label className="adm-field"><span>Email</span><input type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)}/></label>
      <label className="adm-field"><span>Password</span><PasswordInput required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)}/></label>
      {error && <div className="adm-msg-error">{error}</div>}
      <button className="adm-btn" type="submit" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={15}/> Signing in…</> : 'Sign in'}</button>
      <button className="adm-btn adm-btn-ghost" type="button" onClick={async () => setError(await admin.signInWithGoogle())}>Continue with Google</button>
    </form></div>

  if (admin.status === 'denied') return <div className="adm-page">{header}<div className="adm-narrow adm-card"><h1>No admin access</h1><p className="adm-muted">{admin.email} is signed in, but it is not on the IQ Create team list.</p></div></div>

  const role = admin.role ?? 'staff'
  const isAdmin = role === 'superadmin' || role === 'admin'
  const tabs: { id: typeof tab; label: string; show: boolean }[] = [
    { id: 'requests', label: 'Requests', show: true },
    { id: 'samples', label: 'Samples', show: isAdmin },
    { id: 'settings', label: 'Prices', show: isAdmin },
    { id: 'team', label: 'Team', show: role === 'superadmin' },
  ]
  const current = tabs.find(t => t.id === tab && t.show) ? tab : 'requests'

  return <div className="adm-page">{header}
    <main className="adm-main">
      <div className="adm-title"><h1>IQ Create admin</h1><span className={`adm-role adm-role-${role}`}>{role}</span></div>
      <nav className="adm-tabs" aria-label="Admin sections">
        {tabs.filter(t => t.show).map(t => <button key={t.id} type="button" className={current === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </nav>
      {current === 'requests' && <Requests canQuote={isAdmin} />}
      {current === 'samples' && <SamplesEditor />}
      {current === 'settings' && <SettingsEditor />}
      {current === 'team' && <Team />}
    </main>
  </div>
}
