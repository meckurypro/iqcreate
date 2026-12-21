// src/auth.tsx
import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib'

type AuthState = { session: Session | null; loading: boolean }
const AuthContext = createContext<AuthState>({ session: null, loading: true })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: Boolean(supabase) })
  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => setState({ session: data.session, loading: false }))
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setState({ session, loading: false }))
    return () => data.subscription.unsubscribe()
  }, [])
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)

export async function signOut() { if (supabase) await supabase.auth.signOut() }

/** Makes sure the client's profile row exists, using what they typed at sign-up. */
export async function ensureProfile(session: Session) {
  if (!supabase) return
  const meta = session.user.user_metadata ?? {}
  const { data } = await supabase.from('iq_create_profiles').select('id').eq('id', session.user.id).maybeSingle()
  if (data) return
  await supabase.from('iq_create_profiles').insert({
    id: session.user.id,
    full_name: String(meta.full_name ?? meta.name ?? '').slice(0, 160),
    phone: String(meta.phone ?? '').slice(0, 40),
    country: String(meta.country ?? '').slice(0, 80),
    email: String(session.user.email ?? '').slice(0, 320),
  })
}
