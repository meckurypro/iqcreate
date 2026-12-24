// src/admin/Requests.tsx
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ExternalLink, Image as ImageIcon, LoaderCircle, Trash2, Upload } from 'lucide-react'
import { errorText, formatDate, kindLabel, signedUrl, statusLabel, supabase } from '../lib'
import type { Deliverable, Project, ProjectStatus } from '../lib'
import { analyseScript, canHaveThumbnail, deliveryDays, minutesLabel, naira, quoteOrder, useConfig } from '../settings'
import QuoteExtras from '../components/QuoteExtras'
import type { VideoPlan } from '../settings'
import PlanEditor from '../components/PlanEditor'
import FilmTotal from '../components/FilmTotal'
import { ClientFilesAdmin } from '../components/ClientFiles'
import { ReferencesAdmin } from '../components/References'
import { clockLength, videoDuration } from '../videoLength'

type Profile = { id: string; full_name: string; phone: string; country: string; company: string; email: string }
const filters: (ProjectStatus | 'all')[] = ['all', 'in_review', 'quoted', 'paid', 'in_production', 'delivered', 'cancelled']

export default function Requests({ canQuote = true }: { canQuote?: boolean }) {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [profiles, setProfiles] = useState<Record<string, Profile>>({})
  const [filter, setFilter] = useState<ProjectStatus | 'all'>('in_review')
  const [openId, setOpenId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!supabase) return
    const { data, error } = await supabase.from('iq_create_projects').select('*').order('created_at', { ascending: false }).limit(500)
    if (error) { setError(errorText(error)); return }
    setProjects(data as Project[])
    const ids = [...new Set((data ?? []).map(p => p.client_id))]
    if (ids.length) {
      const pr = await supabase.from('iq_create_profiles').select('*').in('id', ids)
      setProfiles(Object.fromEntries((pr.data ?? []).map(x => [x.id, x as Profile])))
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const open = projects?.find(p => p.id === openId)
  if (open) return <RequestDetail project={open} profile={profiles[open.client_id]} canQuote={canQuote} onBack={() => setOpenId(null)} onChange={load} />

  const shown = (projects ?? []).filter(p => filter === 'all' || p.status === filter)
  const count = (st: ProjectStatus) => (projects ?? []).filter(p => p.status === st).length

  return <div className="adm-stack">
    <div className="adm-chips">{filters.map(f => <button type="button" key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{f === 'all' ? 'All' : `${statusLabel[f]} (${count(f)})`}</button>)}</div>
    {error && <div className="adm-msg-error">{error}</div>}
    {!projects && !error && <div className="adm-empty"><LoaderCircle className="spin" size={18} /> Loading requests…</div>}
    {projects && shown.length === 0 && <div className="adm-empty">Nothing here.</div>}
    {shown.map(p => {
      const who = profiles[p.client_id]
      return <button type="button" key={p.id} className="adm-card adm-req-row" onClick={() => setOpenId(p.id)}>
        <div><strong>{p.title}</strong><small>{who?.full_name || who?.email || 'Client'}{who?.country ? ` · ${who.country}` : ''} · {formatDate(p.created_at)}</small></div>
        <div className="adm-req-right"><span className={`badge badge-${p.status}`}>{statusLabel[p.status]}</span><small>{p.quote_naira !== null ? naira(p.quote_naira) : p.estimate_naira ? `est. ${naira(p.estimate_naira)}` : ''}</small></div>
      </button>
    })}
  </div>
}

function RequestDetail({ project: p, profile, canQuote, onBack, onChange }: { project: Project; profile?: Profile; canQuote: boolean; onBack: () => void; onChange: () => Promise<void> }) {
  const { config } = useConfig()
  const s = config.settings
  const isPlan = p.order_type === 'plan'
  const startMinutes = Number(p.quote_minutes ?? p.estimate_minutes ?? 0) || s.min_order_minutes
  const startPlan: VideoPlan[] = (p.quote_plan ?? p.delivery_plan ?? null)?.map(v => ({ minutes: Number(v.minutes), days: Number(v.days) }))
    ?? [{ minutes: startMinutes, days: deliveryDays(startMinutes, s) }]
  const [plan, setPlan] = useState<VideoPlan[]>(startPlan)
  const found = analyseScript(p.script_text ?? '', startMinutes)
  const [cast, setCast] = useState(String(p.cast_count ?? found.cast))
  const [scenes, setScenes] = useState(String(p.styled_scene_count ?? found.scenes))
  const [locations, setLocations] = useState(String(p.location_count ?? found.locations))
  const thumbOk = canHaveThumbnail(p.project_kind)
  const [thumbs, setThumbs] = useState(Boolean(p.wants_thumbnail))
  const extras = { cast: Number(cast) || 0, scenes: Number(scenes) || 0, locations: Number(locations) || 0, thumbnails: thumbOk && thumbs }
  const suggested = quoteOrder({ videos: plan, source: p.script_source, extras }, config)
  const [price, setPrice] = useState(p.quote_naira !== null ? String(p.quote_naira) : '')
  const [days, setDays] = useState(p.quote_days !== null ? String(p.quote_days) : '')
  const [note, setNote] = useState(p.quote_note)
  const [due, setDue] = useState(p.due_date ?? '')
  const [files, setFiles] = useState<Deliverable[]>([])
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [linkTitle, setLinkTitle] = useState('Final film')
  const [linkUrl, setLinkUrl] = useState('')
  const paid = Boolean(p.paid_at)

  const loadFiles = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.from('iq_create_deliverables').select('*').eq('project_id', p.id).order('created_at')
    const list = (data ?? []) as Deliverable[]
    setFiles(list)
    // Films uploaded before lengths were recorded: read them once and save the length.
    const missing = list.filter(d => d.file_path && d.duration_seconds === null && /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(d.file_path))
    if (!missing.length) return
    let changed = false
    for (const d of missing) {
      const signed = await supabase.storage.from('iq-create-films').createSignedUrl(d.file_path!, 600)
      if (!signed.data?.signedUrl) continue
      const sec = await videoDuration(signed.data.signedUrl)
      if (sec === null) continue
      const up = await supabase.from('iq_create_deliverables').update({ duration_seconds: sec }).eq('id', d.id)
      if (!up.error) { d.duration_seconds = sec; changed = true }
    }
    if (changed) setFiles([...list])
  }, [p.id])
  useEffect(() => { void loadFiles() }, [loadFiles])

  async function run(label: string, fn: () => Promise<void>, ok: string) {
    setBusy(label); setErr(''); setMsg('')
    try { await fn(); setMsg(ok); await onChange() } catch (e) { setErr(errorText(e)) } finally { setBusy('') }
  }

  const update = async (values: Record<string, unknown>) => {
    if (!supabase) return
    const { error } = await supabase.from('iq_create_projects').update(values).eq('id', p.id)
    if (error) throw error
  }

  const sendQuote = () => run('quote', async () => {
    const naira_ = Math.round(Number(price || suggested.total))
    if (!naira_ || naira_ < 100) throw new Error('Enter a price of at least ₦100.')
    await update({
      quote_plan: suggested.videos.map(v => ({ minutes: v.minutes, days: v.days })),
      quote_minutes: suggested.minutes,
      quote_naira: naira_,
      quote_days: Number(days || suggested.days) || null,
      quote_note: note.trim(),
      cast_count: extras.cast,
      styled_scene_count: extras.scenes,
      location_count: extras.locations,
      wants_thumbnail: extras.thumbnails,
      status: 'quoted',
    })
  }, 'Quote sent. The client sees it on their project page.')

  async function uploadFilm(file: File) {
    await run('upload', async () => {
      if (!supabase) return
      const path = `${p.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-80)}`
      const up = await supabase.storage.from('iq-create-films').upload(path, file, { contentType: file.type || undefined })
      if (up.error) throw up.error
      const duration_seconds = await videoDuration(file)
      const ins = await supabase.from('iq_create_deliverables').insert({ project_id: p.id, title: file.name, file_path: path, size_bytes: file.size, duration_seconds })
      if (ins.error) throw ins.error
      await loadFiles()
    }, 'File uploaded.')
  }

  const addLink = () => run('link', async () => {
    if (!supabase) return
    if (!/^https:\/\//.test(linkUrl.trim())) throw new Error('The link must start with https://')
    const ins = await supabase.from('iq_create_deliverables').insert({ project_id: p.id, title: linkTitle.trim() || 'Final film', external_url: linkUrl.trim() })
    if (ins.error) throw ins.error
    setLinkUrl(''); await loadFiles()
  }, 'Link added.')

  async function uploadThumb(d: Deliverable, file: File) {
    await run('thumb', async () => {
      if (!supabase) return
      if (!file.type.startsWith('image/')) throw new Error('Choose an image file (JPG, PNG or WebP).')
      const path = `${p.id}/thumbs/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-80)}`
      const up = await supabase.storage.from('iq-create-films').upload(path, file, { contentType: file.type })
      if (up.error) throw up.error
      const res = await supabase.from('iq_create_deliverables').update({ thumbnail_path: path }).eq('id', d.id)
      if (res.error) { await supabase.storage.from('iq-create-films').remove([path]); throw res.error }
      if (d.thumbnail_path) await supabase.storage.from('iq-create-films').remove([d.thumbnail_path])
      await loadFiles()
    }, 'Thumbnail added. The client can download it with the film.')
  }

  const removeThumb = (d: Deliverable) => run('thumb', async () => {
    if (!supabase || !d.thumbnail_path || !window.confirm('Remove this thumbnail?')) return
    const res = await supabase.from('iq_create_deliverables').update({ thumbnail_path: null }).eq('id', d.id)
    if (res.error) throw res.error
    await supabase.storage.from('iq-create-films').remove([d.thumbnail_path])
    await loadFiles()
  }, 'Thumbnail removed.')

  const viewThumb = async (d: Deliverable) => {
    if (!d.thumbnail_path) return
    try { window.open(await signedUrl('iq-create-films', d.thumbnail_path, false), '_blank', 'noopener') } catch (e) { setErr(errorText(e)) }
  }

  const removeFile = (d: Deliverable) => run('remove', async () => {
    if (!supabase || !window.confirm(`Remove "${d.title}"?`)) return
    const paths = [d.file_path, d.thumbnail_path].filter((x): x is string => Boolean(x))
    if (paths.length) await supabase.storage.from('iq-create-films').remove(paths)
    const del = await supabase.from('iq_create_deliverables').delete().eq('id', d.id)
    if (del.error) throw del.error
    await loadFiles()
  }, 'Removed.')

  const viewScript = async () => {
    if (!p.script_file_path) return
    try { window.open(await signedUrl('iq-create-scripts', p.script_file_path), '_blank', 'noopener') } catch (e) { setErr(errorText(e)) }
  }

  return <div className="adm-stack">
    <button type="button" className="adm-link" onClick={onBack}><ArrowLeft size={13} /> All requests</button>
    <div className="adm-card">
      <div className="adm-inquiry"><header><div><h2>{p.title}</h2><p className="adm-muted">{formatDate(p.created_at)} · {p.script_source === 'idea' ? 'Idea, we write the script' : 'Client script'} · {isPlan ? `Plan: ${p.monthly_minutes} min/month × ${p.plan_months} months` : `${p.video_count} video(s)`}</p></div><span className={`badge badge-${p.status}`}>{statusLabel[p.status]}</span></header></div>
      <div className="adm-meta">
        <span>{profile?.full_name || 'No name'}</span>
        {profile?.email && <a href={`mailto:${profile.email}`}>{profile.email}</a>}
        {profile?.phone && <a href={`https://wa.me/${profile.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">WhatsApp {profile.phone}</a>}
        {profile?.country && <span>{profile.country}</span>}
      </div>
      <div className="adm-meta">
        <span>{kindLabel(p.project_kind)}{thumbOk && p.wants_thumbnail ? ' · thumbnails asked for' : ''}</span>
        <span>Aspect {p.aspect_ratio}</span><span>{p.visual_style}</span><span>{p.language}</span>
        {p.target_minutes && <span>Asked for {minutesLabel(Number(p.target_minutes))}</span>}
        {p.script_pages && <span>{p.script_pages} pages</span>}
        <span>Website estimate: {p.estimate_minutes ? minutesLabel(Number(p.estimate_minutes)) : '—'} · {p.estimate_naira ? naira(p.estimate_naira) : 'writing fee pending'} · {p.estimate_days ?? '—'} days</span>
      </div>
      {p.voice_and_music && <p className="adm-summary"><strong>Voices and music:</strong> {p.voice_and_music}</p>}
      {p.extra_instructions && <p className="adm-summary"><strong>Notes:</strong> {p.extra_instructions}</p>}
      {p.script_file_path && <button type="button" className="adm-btn adm-btn-ghost" onClick={() => void viewScript()}>Open uploaded script <ExternalLink size={13} /></button>}
      {p.script_text && <details><summary className="adm-muted">Script ({p.script_text.trim().split(/\s+/).length.toLocaleString()} words)</summary><pre className="adm-summary">{p.script_text}</pre></details>}
      {p.idea_summary && <details open><summary className="adm-muted">Idea</summary><pre className="adm-summary">{p.idea_summary}</pre></details>}
    </div>

    <div className="adm-card">
      <h2>Quote</h2>
      {paid ? <p className="adm-muted">Paid {formatDate(p.paid_at)}: {naira(p.paid_amount_naira ?? 0)}. The quote can no longer change.</p>
        : !canQuote ? <p className="adm-muted">{p.quote_naira !== null ? `Quoted ${naira(p.quote_naira)}, ${p.quote_days ?? '—'} days.` : 'No quote yet.'} Only an admin can send or change quotes.</p> : <>
        <p className="adm-muted">Suggest the plan: how many videos, how long each is and the day each is ready. The client can change the days and add minutes, and the price follows the formula, keeping any change you make to the price below.</p>
        {p.delivery_plan && <p className="adm-muted">The client asked for: {p.delivery_plan.map((v, i) => `${p.delivery_plan!.length > 1 ? `video ${i + 1} ` : ''}${minutesLabel(Number(v.minutes))} by day ${v.days}`).join(' · ')}</p>}
        {p.client_changed_plan && <p className="adm-msg-ok">The client changed your suggested plan. This is their version.</p>}
        <PlanEditor plan={plan} onChange={setPlan} source={p.script_source} settings={s} />
        <h3 className="adm-h3">Cast and sets</h3>
        <p className="adm-muted">Count what the script really needs: main characters that need a character sheet, scenes where people are styled, and locations to style. {p.script_text ? `The script reading found ${found.cast} main characters, ${found.scenes} scenes and ${found.locations} locations${found.found.scenes ? '' : ' (no scene headings, so scenes and locations are a guess)'}.` : 'There is no pasted script to count from, so check the uploaded script or idea.'}{p.cast_count !== null ? ' The boxes start from what the client sent.' : ''}</p>
        <div className="adm-grid adm-grid-3">
          <label className="adm-field"><span>Main characters</span><input type="number" min={0} value={cast} onChange={e => setCast(e.target.value)} /><small>{s.cast_included} included, then {naira(s.cast_price_naira)} each</small></label>
          <label className="adm-field"><span>Scenes with styled people</span><input type="number" min={0} value={scenes} onChange={e => setScenes(e.target.value)} /><small>{s.styled_scenes_included} included, then {naira(s.styled_scene_price_naira)} each</small></label>
          <label className="adm-field"><span>Locations</span><input type="number" min={0} value={locations} onChange={e => setLocations(e.target.value)} /><small>{s.locations_included} included, then {naira(s.location_price_naira)} each</small></label>
        </div>
        {thumbOk && <label className="adm-check"><input type="checkbox" checked={thumbs} onChange={e => setThumbs(e.target.checked)} /> Thumbnails ({plan.length === 1 ? 'one' : `one per video, ${plan.length}`}){p.wants_thumbnail ? ', the client asked for them' : ''}</label>}
        <div className="adm-breakdown">
          <div><span>Length, {minutesLabel(suggested.minutes)}</span><strong>{naira(suggested.production)}</strong></div>
          {p.script_source === 'idea' && <div><span>Script writing</span><strong>{suggested.writing === null ? 'not set' : naira(suggested.writing)}</strong></div>}
          <QuoteExtras q={{ ...suggested, thumbnails: null }} rowClass="" />
          {suggested.job !== suggested.standard && <div><span>{suggested.job > suggested.standard ? 'Rush' : 'Delivery-date saving'}</span><strong>{suggested.job > suggested.standard ? '+' : '−'}{naira(Math.abs(suggested.job - suggested.standard))}</strong></div>}
          {suggested.thumbnails && <QuoteExtras q={{ ...suggested, effortLines: [] }} rowClass="" />}
          <div className="adm-breakdown-total"><span>Formula total</span><strong>{naira(suggested.total)}</strong></div>
        </div>
        <div className="adm-grid">
          <label className="adm-field"><span>Price (₦)</span><input type="number" min={0} value={price} onChange={e => setPrice(e.target.value)} placeholder={String(suggested.total)} /><small>Formula: {naira(suggested.total)}{suggested.writing === null ? ' + writing fee (not set)' : ''}. Empty uses the formula. If you change the cast, scenes, locations or thumbnails, clear this box so the price follows.</small></label>
          <label className="adm-field"><span>Last delivery (days after payment)</span><input type="number" min={0} value={days} onChange={e => setDays(e.target.value)} placeholder={String(suggested.days)} /></label>
        </div>
        <label className="adm-field"><span>Note to the client (what we will change in the script, what's included)</span><textarea rows={3} value={note} onChange={e => setNote(e.target.value)} /></label>
        <div className="adm-actions">
          <button type="button" className="adm-btn" disabled={!!busy || p.status === 'cancelled'} onClick={() => void sendQuote()}>{busy === 'quote' ? <LoaderCircle className="spin" size={14} /> : null}{p.status === 'quoted' ? 'Update quote' : 'Send quote'}</button>
          <span className="adm-muted">Empty fields use the formula.</span>
        </div>
      </>}
    </div>

    {paid && <div className="adm-card">
      <h2>Production</h2>
      <div className="adm-grid">
        <label className="adm-field"><span>Target delivery date (shown to client)</span><input type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
      </div>
      <div className="adm-actions">
        <button type="button" className="adm-btn adm-btn-ghost" disabled={!!busy} onClick={() => void run('due', () => update({ due_date: due || null }), 'Date saved.')}>Save date</button>
        {p.status === 'paid' && <button type="button" className="adm-btn" disabled={!!busy} onClick={() => void run('start', () => update({ status: 'in_production' }), 'Marked as in production.')}>Start production</button>}
        {(p.status === 'paid' || p.status === 'in_production') && <button type="button" className="adm-btn" disabled={!!busy || files.length === 0} title={files.length === 0 ? 'Add the finished film first' : ''} onClick={() => void run('deliver', () => update({ status: 'delivered' }), 'Marked as delivered. The client can download it now.')}>Mark delivered</button>}
        {p.status === 'delivered' && <button type="button" className="adm-btn adm-btn-ghost" disabled={!!busy} onClick={() => void run('reopen', () => update({ status: 'in_production' }), 'Moved back to in production.')}>Move back to in production</button>}
      </div>
    </div>}

    <ReferencesAdmin projectId={p.id} />
    <ClientFilesAdmin projectId={p.id} />

    <div className="adm-card">
      <h2>Finished film</h2>
      {!paid && <p className="adm-muted">You can add files now; the client sees them only after paying.</p>}
      {thumbOk && p.wants_thumbnail && <p className="adm-msg-ok">This client asked for thumbnails. Add one to each film below.</p>}
      {files.length > 0 && <ul className="adm-files">{files.map(d => <li key={d.id}><span>{d.title}{d.duration_seconds !== null ? ` · ${clockLength(Number(d.duration_seconds))}` : ''}{d.size_bytes ? ` · ${(d.size_bytes / 1048576).toFixed(1)} MB` : ''}{d.external_url ? ' · link' : ''}</span>
        <span className="adm-file-actions">
          {thumbOk && (d.thumbnail_path
            ? <><button type="button" className="adm-link" onClick={() => void viewThumb(d)}><ImageIcon size={13} /> Thumbnail</button><button type="button" aria-label="Remove thumbnail" onClick={() => void removeThumb(d)}><Trash2 size={13} /></button></>
            : <label className="adm-link adm-upload-mini"><ImageIcon size={13} /> {busy === 'thumb' ? 'Uploading…' : 'Add thumbnail'}<input type="file" accept="image/*" disabled={!!busy} onChange={e => { const f = e.target.files?.[0]; if (f) void uploadThumb(d, f); e.target.value = '' }} /></label>)}
          <button type="button" aria-label="Remove" onClick={() => void removeFile(d)}><Trash2 size={14} /></button>
        </span></li>)}</ul>}
      {files.length > 0 && <FilmTotal files={files} quoted={p.quote_minutes ?? p.estimate_minutes} />}
      <label className="adm-btn adm-btn-ghost adm-upload"><Upload size={14} /> {busy === 'upload' ? 'Uploading…' : 'Upload a file'}<input type="file" accept="video/*,.zip,.srt,.pdf" disabled={!!busy} onChange={e => { const f = e.target.files?.[0]; if (f) void uploadFilm(f); e.target.value = '' }} /></label>
      <p className="adm-muted">Large films upload more reliably as a link (Google Drive, Cloudflare R2, Dropbox).</p>
      <div className="adm-grid">
        <label className="adm-field"><span>Title</span><input value={linkTitle} onChange={e => setLinkTitle(e.target.value)} /></label>
        <label className="adm-field"><span>Download link</span><input value={linkUrl} onChange={e => setLinkUrl(e.target.value)} placeholder="https://…" /></label>
      </div>
      <button type="button" className="adm-btn adm-btn-ghost" disabled={!!busy || !linkUrl} onClick={() => void addLink()}>Add link</button>
    </div>
    {msg && <div className="adm-msg-ok">{msg}</div>}
    {err && <div className="adm-msg-error">{err}</div>}
  </div>
}
