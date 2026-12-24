// src/dashboard/ProjectPage.tsx
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Download, ExternalLink, Image as ImageIcon, LoaderCircle } from 'lucide-react'
import { errorText, formatDate, kindLabel, paystack, projectExtras, signedUrl, statusLabel, supabase, whatsappLink } from '../lib'
import type { Deliverable, Project, ProjectStatus } from '../lib'
import { approxForeign, dayDate, minutesLabel, naira, quoteOrder, timingLabel, useConfig } from '../settings'
import type { VideoPlan } from '../settings'
import PlanEditor from '../components/PlanEditor'
import StatusBadge from './StatusBadge'
import { useAuth } from '../auth'
import FilmTotal from '../components/FilmTotal'
import { ClientFilesCard } from '../components/ClientFiles'
import { ReferencesCard } from '../components/References'
import { clockLength } from '../videoLength'
import { countsText, thumbnailText } from '../components/QuoteExtras'

const flow: ProjectStatus[] = ['in_review', 'quoted', 'paid', 'in_production', 'delivered']

export default function ProjectPage() {
  const { id } = useParams()
  const { session } = useAuth()
  const userId = session?.user.id
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const { config } = useConfig()
  const s = config.settings
  const [project, setProject] = useState<Project | null>(null)
  const [files, setFiles] = useState<Deliverable[]>([])
  const [error, setError] = useState('')
  const [payBusy, setPayBusy] = useState(false)
  const [payMsg, setPayMsg] = useState('')
  const verifying = useRef(false)
  const [draft, setDraft] = useState<VideoPlan[] | null>(null)
  const [planBusy, setPlanBusy] = useState(false)
  const [planMsg, setPlanMsg] = useState('')
  const justSent = Boolean((location.state as { justSent?: boolean } | null)?.justSent)

  const load = useCallback(async () => {
    if (!supabase || !id || !userId) return
    // Only the signed-in person's own project. Team accounts open other clients' projects in admin.
    const { data, error } = await supabase.from('iq_create_projects').select('*').eq('id', id).eq('client_id', userId).maybeSingle()
    if (error) { setError(errorText(error)); return }
    if (!data) { setError('We could not find this project in your account. If you are on the IQ Create team, open it from the admin page.'); return }
    setProject(data as Project)
    if (data.paid_at) {
      const d = await supabase.from('iq_create_deliverables').select('*').eq('project_id', id).order('created_at')
      setFiles((d.data ?? []) as Deliverable[])
    }
  }, [id, userId])

  useEffect(() => { void load() }, [load])

  // Back from Paystack: confirm the payment on the server.
  useEffect(() => {
    const reference = params.get('reference') || params.get('trxref')
    if (!reference || !id || verifying.current) return
    verifying.current = true
    setPayMsg('Checking your payment…')
    paystack('verify', { reference })
      .then(r => setPayMsg(r.status === 'success' ? 'Payment received. Thank you, production will start shortly.' : `Payment not completed (${r.status}). You can try again.`))
      .catch(err => setPayMsg(errorText(err)))
      .finally(() => { setParams({}, { replace: true }); void load() })
  }, [params, id, load, setParams])

  async function pay() {
    if (!project) return
    setPayBusy(true); setPayMsg('')
    try {
      const r = await paystack('init', { project_id: project.id, return_url: `${window.location.origin}/dashboard/projects/${project.id}` })
      window.location.assign(r.authorization_url)
    } catch (err) {
      setPayMsg(errorText(err)); setPayBusy(false)
    }
  }

  async function savePlan() {
    if (!supabase || !project || !draft) return
    setPlanBusy(true); setPlanMsg(''); setError('')
    try {
      const { data, error } = await supabase.rpc('iq_create_change_plan', { p_project: project.id, p_plan: draft })
      if (error) throw error
      setDraft(null); setPlanMsg(`Plan updated. Your new price is ${naira(Number(data))}.`)
      await load()
    } catch (err) { setError(errorText(err)) } finally { setPlanBusy(false) }
  }

  async function cancel() {
    if (!supabase || !project || !window.confirm('Cancel this project? You can start a new one any time.')) return
    const { error } = await supabase.from('iq_create_projects').update({ status: 'cancelled' }).eq('id', project.id)
    if (error) setError(errorText(error)); else void load()
  }

  async function openFile(d: Deliverable) {
    try {
      const url = d.file_path ? await signedUrl('iq-create-films', d.file_path) : d.external_url
      if (url) window.open(url, '_blank', 'noopener')
    } catch (err) { setError(errorText(err)) }
  }

  async function openThumb(d: Deliverable) {
    if (!d.thumbnail_path) return
    try { window.open(await signedUrl('iq-create-films', d.thumbnail_path), '_blank', 'noopener') } catch (err) { setError(errorText(err)) }
  }

  async function openScript() {
    if (!project?.script_file_path) return
    try { window.open(await signedUrl('iq-create-scripts', project.script_file_path), '_blank', 'noopener') } catch (err) { setError(errorText(err)) }
  }

  if (error && !project) return <section className="dash"><div className="container"><Link to="/dashboard" className="back-link"><ArrowLeft size={15} /> Your projects</Link><div className="form-error">{error}</div></div></section>
  if (!project) return <div className="dash-loading"><LoaderCircle className="spin" size={18} /> Loading…</div>

  const p = project
  const stepIndex = flow.indexOf(p.status)
  const amount = p.quote_naira ?? 0
  const plan: VideoPlan[] = (p.quote_plan ?? []).map(v => ({ minutes: Number(v.minutes), days: Number(v.days) }))
  const canEdit = p.status === 'quoted' && !p.paid_at && plan.length > 0 && p.team_plan !== null && p.team_quote_naira !== null
  const cfg = { settings: s }
  const extras = projectExtras(p)
  const planQuote = plan.length ? quoteOrder({ videos: plan, source: p.script_source, extras }, cfg) : null
  const teamQuote = p.team_plan?.length ? quoteOrder({ videos: p.team_plan.map(v => ({ minutes: Number(v.minutes), days: Number(v.days) })), source: p.script_source, extras }, cfg) : null
  const teamMinutes = teamQuote?.minutes ?? 0
  // Same as the server: the formula price for the new plan, scaled by any change the team made to the formula price.
  const factor = teamQuote && teamQuote.total > 0 && p.team_quote_naira ? p.team_quote_naira / teamQuote.total : 1
  const draftQuote = draft ? quoteOrder({ videos: draft, source: p.script_source, extras }, cfg) : null
  const hasCounts = p.cast_count !== null || p.styled_scene_count !== null || p.location_count !== null
  const draftPrice = draftQuote ? Math.round(draftQuote.total * factor / 100) * 100 : amount
  const draftTooShort = Boolean(draftQuote && draftQuote.minutes < teamMinutes - 0.01)

  return <section className="dash">
    <div className="container">
      <Link to="/dashboard" className="back-link"><ArrowLeft size={15} /> Your projects</Link>
      <div className="dash-head">
        <div><h1>{p.title}</h1><p className="muted">Sent {formatDate(p.created_at)}{p.order_type === 'plan' ? ' · monthly plan' : ''}</p></div>
        <StatusBadge status={p.status} />
      </div>

      {justSent && p.status === 'in_review' && <div className="form-ok"><CheckCircle2 size={16} /> Your script is in. We'll read it and post your confirmed quote on this page.</div>}
      {payMsg && <div className={payMsg.startsWith('Payment received') ? 'form-ok' : 'form-info'}>{payMsg}</div>}
      {error && <div className="form-error">{error}</div>}

      {p.status !== 'cancelled' && <ol className="progress">
        {flow.map((st, i) => <li key={st} className={i < stepIndex ? 'done' : i === stepIndex ? 'now' : ''}>{statusLabel[st]}</li>)}
      </ol>}

      <div className="project-grid">
        <div className="project-main">
          {p.status === 'quoted' && p.quote_naira !== null && <div className="card quote-card">
            <span className="eyebrow">YOUR QUOTE</span>
            <div className="quote-figures">
              <div><span>Length</span><strong>{p.quote_minutes ? minutesLabel(Number(p.quote_minutes)) : '—'}{plan.length > 1 ? `, ${plan.length} videos` : ''}</strong></div>
              <div><span>{plan.length > 1 ? 'Last video' : 'Ready in'}</span><strong>{p.quote_days ?? '—'} days after payment</strong></div>
              <div><span>Price</span><strong>{naira(amount)}</strong><small>{approxForeign(amount, s)}</small></div>
            </div>
            {(hasCounts || planQuote?.thumbnails) && planQuote && <div className="quote-breakdown">
              {hasCounts && <div><span>Priced for {countsText(planQuote)}</span></div>}
              {planQuote.thumbnails && <div><span>{thumbnailText(planQuote.thumbnails)}{planQuote.thumbnails.price ? ' (included in the price)' : ''}</span><strong>{planQuote.thumbnails.price ? `+${naira(planQuote.thumbnails.price)}` : 'Free'}</strong></div>}
            </div>}
            {p.quote_note && <p className="quote-note">{p.quote_note}</p>}
            {canEdit && !draft && <div className="plan-summary">
              <span className="plan-summary-head">{p.client_changed_plan ? 'Your plan' : 'Our suggested plan'}</span>
              {(p.quote_plan ?? []).map((v, i) => { const qv = planQuote?.videos[i]; return <div key={i} className="plan-line"><span>{plan.length > 1 ? `Video ${i + 1}` : 'Your film'}: {minutesLabel(Number(v.minutes))}</span><span>day {v.days} · {dayDate(Number(v.days))}{qv ? <> · <span className={qv.percent > 0.5 ? 'tag tag-rush' : qv.percent < -0.5 ? 'tag tag-save' : 'tag'}>{timingLabel(qv.percent)}</span></> : null}</span></div> })}
              <button type="button" className="quiet-link" onClick={() => { setDraft(plan); setPlanMsg('') }}>Change the dates or lengths</button>
            </div>}
            {canEdit && draft && <div className="plan-summary">
              <span className="plan-summary-head">Change your plan</span>
              <PlanEditor plan={draft} onChange={setDraft} source={p.script_source} settings={s} minTotal={teamMinutes} />
              <div className="plan-new-price"><span>New price</span><strong>{naira(draftPrice)}</strong><small>{draftPrice !== amount ? `${draftPrice > amount ? '+' : '−'}${naira(Math.abs(draftPrice - amount))} from now` : 'Same as now'}</small></div>
              {draftTooShort && <div className="form-error">Your script needs at least {minutesLabel(teamMinutes)} in total.</div>}
              <div className="plan-actions">
                <button type="button" className="button button-dark" disabled={planBusy || draftTooShort} onClick={() => void savePlan()}>{planBusy ? <><LoaderCircle className="spin" size={16} /> Saving…</> : 'Use this plan'}</button>
                <button type="button" className="button button-ghost" onClick={() => setDraft(null)}>Keep the current plan</button>
              </div>
            </div>}
            {planMsg && <div className="form-ok">{planMsg}</div>}
            <button type="button" className="button button-primary button-big" onClick={pay} disabled={payBusy || Boolean(draft)}>{payBusy ? <><LoaderCircle className="spin" size={16} /> Opening Paystack…</> : `Approve and pay ${naira(amount)}`}</button>
            <p className="calc-foot">{draft ? 'Save or drop your changes first. ' : ''}Secure payment by Paystack. Cards from any country are charged in naira; your bank converts it. Paying means you accept our <Link to="/terms" className="quiet-inline">terms</Link> and <Link to="/refunds" className="quiet-inline">refund policy</Link>.</p>
          </div>}

          {(p.status === 'paid' || p.status === 'in_production') && <div className="card">
            <span className="eyebrow">IN PRODUCTION</span>
            <p>Paid {formatDate(p.paid_at)}{p.paid_amount_naira ? ` · ${naira(p.paid_amount_naira)}` : ''}. {p.due_date ? `We aim to deliver by ${formatDate(p.due_date)}.` : p.quote_days ? `We aim to deliver within ${p.quote_days} days of payment.` : ''}</p>
            <p className="muted">We'll upload the finished film to this page. Check back here, or ask us on WhatsApp for an update.</p>
          </div>}

          {p.paid_at && files.length > 0 && <div className="card">
            <span className="eyebrow">YOUR FILES</span>
            <ul className="file-list">{files.map(d => <li key={d.id}><span>{d.title}<small>{d.duration_seconds !== null ? `${clockLength(Number(d.duration_seconds))} · ` : ''}{formatDate(d.created_at)}</small></span><div className="file-actions">{d.thumbnail_path && <button type="button" className="button button-outline" onClick={() => void openThumb(d)}><ImageIcon size={15} /> Thumbnail</button>}<button type="button" className="button button-outline" onClick={() => void openFile(d)}>{d.file_path ? <><Download size={15} /> Download</> : <><ExternalLink size={15} /> Open</>}</button></div></li>)}</ul>
            <FilmTotal files={files} quoted={p.quote_minutes ?? p.estimate_minutes} />
            {p.status === 'delivered' && <p className="muted">Want changes? {s.revisions_included > 0 ? `${s.revisions_included === 1 ? 'One round is' : `${s.revisions_included} rounds are`} included. ` : ''}<a className="inline-link" href={whatsappLink(`Hello IQ Create. I'd like changes to my project "${p.title}".`)} target="_blank" rel="noreferrer">Tell us on WhatsApp</a>.</p>}
          </div>}

          {p.paid_at && <ClientFilesCard projectId={p.id} locked={p.status === 'delivered'} />}

          {p.status === 'in_review' && <div className="card">
            <span className="eyebrow">YOUR ESTIMATE</span>
            <p>{p.estimate_minutes ? `${minutesLabel(Number(p.estimate_minutes))}${p.order_type === 'plan' ? ' a month' : ''}` : ''}{p.estimate_naira ? ` · about ${naira(p.estimate_naira)} (${approxForeign(p.estimate_naira, s)})` : ''}{p.estimate_days ? ` · about ${p.estimate_days} days` : ''}</p>
            <p className="muted">We'll confirm the final figures after reading your script. You don't pay anything until you approve the quote.</p>
          </div>}

          {['in_review', 'quoted', 'paid', 'in_production', 'delivered'].includes(p.status) && <ReferencesCard projectId={p.id} locked={p.status === 'delivered'} />}

          <div className="card brief">
            <span className="eyebrow">YOUR BRIEF</span>
            <dl>
              <div><dt>Project</dt><dd>{kindLabel(p.project_kind)}{extras.thumbnails ? ', with thumbnails' : ''}</dd></div>
              <div><dt>Source</dt><dd>{p.script_source === 'idea' ? 'Idea for us to write' : 'Your script'}</dd></div>
              {p.order_type === 'plan' ? <div><dt>Plan</dt><dd>{p.monthly_minutes} min a month for {p.plan_months} months</dd></div> : <div><dt>Videos</dt><dd>{p.video_count}{p.target_minutes ? `, ${minutesLabel(Number(p.target_minutes))} in total` : ''}</dd></div>}
              {p.delivery_plan && p.delivery_plan.length > 0 && <div><dt>Delivery you asked for</dt><dd>{p.delivery_plan.map((v, i) => `${p.delivery_plan!.length > 1 ? `Video ${i + 1}: ` : ''}${minutesLabel(Number(v.minutes))} by day ${v.days} after payment`).join(' · ')}</dd></div>}
              <div><dt>Aspect ratio</dt><dd>{p.aspect_ratio}</dd></div>
              <div><dt>Look</dt><dd>{p.visual_style}</dd></div>
              <div><dt>Language</dt><dd>{p.language}</dd></div>
              {p.voice_and_music && <div><dt>Voices and music</dt><dd>{p.voice_and_music}</dd></div>}
              {p.extra_instructions && <div><dt>Notes</dt><dd>{p.extra_instructions}</dd></div>}
            </dl>
            {p.script_file_path && <button type="button" className="link-btn" onClick={() => void openScript()}>Open the script you uploaded</button>}
            {p.script_text && <details><summary>Show the script you sent</summary><pre className="script-pre">{p.script_text}</pre></details>}
            {p.idea_summary && <details open><summary>Your idea</summary><pre className="script-pre">{p.idea_summary}</pre></details>}
          </div>
        </div>
        <aside className="project-side">
          <div className="card side-help">
            <strong>Questions about this project?</strong>
            <a className="inline-link" href={whatsappLink(`Hello IQ Create. A question about my project "${p.title}".`)} target="_blank" rel="noreferrer">Message us on WhatsApp</a>
            {(p.status === 'in_review' || p.status === 'quoted') && <button type="button" className="link-btn danger" onClick={() => void cancel()}>Cancel this project</button>}
          </div>
        </aside>
      </div>
    </div>
  </section>
}
