// src/admin/useAdmin.ts
import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib'

export type TeamRole = 'superadmin' | 'admin' | 'staff'
export type AdminState = {
  status: 'loading' | 'unconfigured' | 'signed_out' | 'denied' | 'admin'
  email: string
  role: TeamRole | null
}

/** Signs in and reads the account's team role (superadmin, admin or staff). The database enforces what each role can do. */
export function useAdmin() {
  const [state, setState] = useState<AdminState>({ status: supabase ? 'loading' : 'unconfigured', email: '', role: null })

  const check = useCallback(async (session: Session | null) => {
    if (!supabase) return
    if (!session) { setState({ status: 'signed_out', email: '', role: null }); return }
    const email = session.user.email ?? ''
    let role: TeamRole | null = null
    const r = await supabase.rpc('iq_create_my_role')
    if (!r.error) role = (r.data as TeamRole | null) ?? null
    else {
      // Older database without team roles.
      const a = await supabase.rpc('iq_create_is_admin')
      if (!a.error && a.data === true) role = 'admin'
    }
    setState({ status: role ? 'admin' : 'denied', email, role })
  }, [])

  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => check(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer: awaiting Supabase calls inside this callback can deadlock the auth client.
      setTimeout(() => { void check(session) }, 0)
    })
    return () => data.subscription.unsubscribe()
  }, [check])

  const signIn = async (email: string, password: string) => {
    if (!supabase) return 'Supabase is not configured.'
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    return error ? error.message : ''
  }

  const signInWithGoogle = async () => {
    if (!supabase) return 'Supabase is not configured.'
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/admin` } })
    return error ? error.message : ''
  }

  const signOut = async () => { if (supabase) await supabase.auth.signOut() }

  return { ...state, signIn, signInWithGoogle, signOut }
}
