// src/dashboard/RequireAuth.tsx
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { ensureProfile, useAuth } from '../auth'

export default function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  const location = useLocation()
  useEffect(() => { if (session) void ensureProfile(session) }, [session])
  if (loading) return <div className="dash-loading"><LoaderCircle className="spin" size={18} /> Loading…</div>
  if (!session) return <Navigate to="/signin" replace state={{ next: location.pathname + location.search }} />
  return <>{children}</>
}
