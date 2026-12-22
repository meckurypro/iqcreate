// src/dashboard/ResetPassword.tsx
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { errorText, supabase } from '../lib'
import { useAuth } from '../auth'
import PasswordInput from '../components/PasswordInput'

export default function ResetPassword() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    const { error } = await supabase.auth.updateUser({ password })
    if (error) setError(errorText(error)); else navigate('/dashboard', { replace: true })
  }
  return <section className="auth-section"><div className="auth-card">
    <h1>Choose a new password</h1>
    {!loading && !session ? <p className="muted">This reset link has expired. Go to Sign in and tap Forgot password again.</p>
      : <form className="form-stack" onSubmit={submit}>
        <label className="f"><span>New password</span><PasswordInput minLength={8} required value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" /></label>
        {error && <div className="form-error">{error}</div>}
        <button className="button button-primary button-full">Save password</button>
      </form>}
  </div></section>
}
