// src/pages/AuthPage.tsx
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { errorText, supabase } from '../lib'
import { useAuth } from '../auth'
import PasswordInput from '../components/PasswordInput'

export default function AuthPage({ mode }: { mode: 'signin' | 'signup' }) {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const next = (location.state as { next?: string } | null)?.next ?? (mode === 'signup' ? '/dashboard/new' : '/dashboard')
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', country: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const set = (k: keyof typeof form, v: string) => setForm(f => ({ ...f, [k]: v }))

  if (!loading && session) return <Navigate to={next} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase) { setError('Accounts are not switched on for this site yet.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: form.email.trim(),
          password: form.password,
          options: {
            data: { full_name: form.full_name.trim(), phone: form.phone.trim(), country: form.country.trim() },
            emailRedirectTo: `${window.location.origin}/dashboard/new`,
          },
        })
        if (error) throw error
        if (data.session) navigate(next, { replace: true })
        else navigate('/check-email', { replace: true, state: { email: form.email.trim() } })
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password })
        if (error) throw error
        navigate(next, { replace: true })
      }
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  async function google() {
    if (!supabase) return
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}${next}` } })
    if (error) setError(error.message)
  }

  async function reset() {
    if (!supabase || !form.email.trim()) { setError('Type your email first, then tap Forgot password.'); return }
    const { error } = await supabase.auth.resetPasswordForEmail(form.email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
    if (error) setError(error.message)
    else setNotice(`If ${form.email.trim()} has an account, a reset link is on its way.`)
  }

  return <section className="auth-section">
    <div className="auth-card">
      <h1>{mode === 'signup' ? 'Create your account' : 'Sign in'}</h1>
      <p className="muted">{mode === 'signup' ? 'Create a free account to send your idea or script, see your quote and download your films.' : 'Welcome back. Your projects are waiting.'}</p>
      <form onSubmit={submit} className="form-stack">
        {mode === 'signup' && <>
          <label className="f"><span>Full name</span><input required value={form.full_name} onChange={e => set('full_name', e.target.value)} autoComplete="name" /></label>
          <div className="f-row">
            <label className="f"><span>WhatsApp number</span><input value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+44 7…" autoComplete="tel" /></label>
            <label className="f"><span>Country you live in</span><input value={form.country} onChange={e => set('country', e.target.value)} placeholder="United Kingdom" autoComplete="country-name" /></label>
          </div>
        </>}
        <label className="f"><span>Email</span><input type="email" required value={form.email} onChange={e => set('email', e.target.value)} autoComplete="email" /></label>
        <label className="f"><span>Password</span><PasswordInput required minLength={8} value={form.password} onChange={e => set('password', e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />{mode === 'signup' && <small>At least 8 characters.</small>}</label>
        {error && <div className="form-error">{error}</div>}
        {notice && <div className="form-ok">{notice}</div>}
        <button className="button button-primary button-full" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16} /> : mode === 'signup' ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="button button-ghost button-full" onClick={google}>Continue with Google</button>
      </form>
      <p className="auth-switch">
        {mode === 'signup'
          ? <>Already have an account? <Link to="/signin" state={location.state}>Sign in</Link></>
          : <>New here? <Link to="/signup" state={location.state}>Create an account</Link> · <button type="button" className="link-btn" onClick={reset}>Forgot password</button></>}
      </p>
      {mode === 'signup' && <p className="auth-small">By creating an account you agree to our <Link to="/terms">terms</Link> and <Link to="/privacy">privacy policy</Link>.</p>}
    </div>
  </section>
}
