// src/dashboard/Dashboard.tsx
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, LoaderCircle, LogOut, Plus } from 'lucide-react'
import { errorText, formatDate, supabase } from '../lib'
import type { Project } from '../lib'
import { naira, minutesLabel } from '../settings'
import { signOut, useAuth } from '../auth'
import StatusBadge from './StatusBadge'

const nextStep: Record<Project['status'], string> = {
  in_review: 'We are reading your script and will send a quote.',
  quoted: 'Your quote is ready. Approve and pay to start.',
  paid: 'Paid. Production starts shortly.',
  in_production: 'We are making your film.',
  delivered: 'Your film is ready to download.',
  cancelled: 'Cancelled.',
}

export default function Dashboard() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [error, setError] = useState('')

  const userId = session?.user.id
  useEffect(() => {
    if (!supabase || !userId) return
    // Team accounts can read every project, so the client page must ask for the signed-in person's own.
    supabase.from('iq_create_projects').select('*').eq('client_id', userId).order('created_at', { ascending: false })
      .then(({ data, error }) => { if (error) setError(errorText(error)); else setProjects(data as Project[]) })
  }, [userId])

  const name = String(session?.user.user_metadata?.full_name ?? '').split(' ')[0]

  return <section className="dash">
    <div className="container">
      <div className="dash-head">
        <div><h1>{name ? `Hi ${name}` : 'Your projects'}</h1><p className="muted">Signed in as {session?.user.email}</p></div>
        <div className="dash-actions">
          <button type="button" className="button button-outline" onClick={() => void signOut().then(() => navigate('/', { replace: true }))}><LogOut size={16} /> Sign out</button>
          <Link to="/dashboard/new" className="button button-primary"><Plus size={16} /> New project</Link>
        </div>
      </div>
      {error && <div className="form-error">{error}</div>}
      {!projects && !error && <div className="dash-loading"><LoaderCircle className="spin" size={18} /> Loading your projects…</div>}
      {projects && projects.length === 0 && <div className="empty">
        <h2>No projects yet</h2>
        <p>Send your first script and you'll get an estimate straight away.</p>
        <Link to="/dashboard/new" className="button button-primary">Start a project <ArrowRight size={16} /></Link>
      </div>}
      {projects && projects.length > 0 && <div className="project-list">
        {projects.map(p => {
          const price = p.quote_naira ?? p.estimate_naira
          const minutes = p.quote_minutes ?? p.estimate_minutes
          return <Link key={p.id} to={`/dashboard/projects/${p.id}`} className="project-row">
            <div><strong>{p.title}</strong><small>{formatDate(p.created_at)}{minutes ? ` · ${minutesLabel(Number(minutes))}` : ''}{p.order_type === 'plan' ? ' · monthly plan' : ''}</small><p>{nextStep[p.status]}</p></div>
            <div className="project-row-right"><StatusBadge status={p.status} />{price ? <span className="muted">{p.quote_naira ? naira(price) : `about ${naira(price)}`}</span> : null}</div>
          </Link>
        })}
      </div>}
    </div>
  </section>
}
