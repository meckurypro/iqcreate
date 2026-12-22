// src/pages/CheckEmail.tsx
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { MailCheck } from 'lucide-react'
import { errorText, supabase } from '../lib'

export default function CheckEmail() {
  const location = useLocation()
  const email = (location.state as { email?: string } | null)?.email ?? ''
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function resend() {
    if (!supabase || !email) return
    setBusy(true); setMsg('')
    const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${window.location.origin}/dashboard/new` } })
    setMsg(error ? errorText(error) : `We sent a new link to ${email}.`)
    setBusy(false)
  }

  return <section className="auth-section">
    <div className="auth-card check-card">
      <span className="check-icon"><MailCheck size={30} /></span>
      <h1>Your account has been created</h1>
      <p className="muted">{email ? <>We sent a confirmation link to <strong>{email}</strong>.</> : 'We sent a confirmation link to your email.'} Open it to finish setting up, then you can send your first project.</p>
      <ul className="check-tips">
        <li>The email comes from IQ Create and can take a few minutes.</li>
        <li>If you can't see it, check your spam or promotions folder.</li>
      </ul>
      {msg && <div className={msg.startsWith('We sent') ? 'form-ok' : 'form-error'}>{msg}</div>}
      <div className="check-actions">
        {email && <button type="button" className="button button-ghost" onClick={() => void resend()} disabled={busy}>Send the link again</button>}
        <Link to="/signin" className="button button-primary">Go to sign in</Link>
      </div>
    </div>
  </section>
}
