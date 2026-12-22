// src/dashboard/NewProject.tsx
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, FileText, LoaderCircle, Upload, X } from 'lucide-react'
import { errorText, supabase } from '../lib'
import { approxForeign, calculateQuote, countWords, estimateMinutes, minutesLabel, naira, useConfig } from '../settings'
import { useAuth } from '../auth'

const aspectRatios = [
  { value: '16:9', label: '16:9 · YouTube, TV' },
  { value: '9:16', label: '9:16 · TikTok, Reels, Shorts' },
  { value: '1:1', label: '1:1 · square' },
  { value: '4:5', label: '4:5 · Instagram feed' },
  { value: '2.39:1', label: '2.39:1 · cinema widescreen' },
]
const looks = ['Realistic (live-action look)', 'Cinematic and stylised', '3D animation', '2D animation', 'Not sure, suggest one']
const MAX_FILE = 20 * 1024 * 1024

export default function NewProject() {
  const { config, ready } = useConfig()
  const s = config.settings
  const { session } = useAuth()
  const navigate = useNavigate()

  const [source, setSource] = useState<'client_script' | 'idea'>('client_script')
  const [inputMode, setInputMode] = useState<'paste' | 'upload'>('paste')
  const [orderType, setOrderType] = useState<'one_off' | 'plan'>('one_off')
  const [form, setForm] = useState({
    title: '', script_text: '', idea_summary: '', target_minutes: '', script_pages: '', video_count: '1',
    aspect_ratio: '16:9', visual_style: looks[0], language: 'English', voice_and_music: '', extra_instructions: '',
    plan_months: '3', monthly_minutes: '60',
  })
  const [file, setFile] = useState<File | null>(null)
  const [fileWords, setFileWords] = useState(0)
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof form, v: string) => setForm(f => ({ ...f, [k]: v }))

  const isPlan = orderType === 'plan' && s.plans_enabled
  const target = Number(form.target_minutes) || null
  const pages = Number(form.script_pages) || null
  const scriptText = source === 'client_script' ? (inputMode === 'paste' ? form.script_text : '') : ''
  const words = inputMode === 'paste' ? countWords(scriptText) : fileWords
  const estMinutes = isPlan
    ? Number(form.monthly_minutes) || 0
    : estimateMinutes({ targetMinutes: target, scriptText: inputMode === 'paste' ? scriptText : '', pages: inputMode === 'upload' ? (pages ?? (fileWords ? Math.round(fileWords / s.words_per_minute * s.pages_per_minute) : null)) : null }, s)
  const q = calculateQuote({ minutes: estMinutes, source, plan: isPlan, months: Number(form.plan_months) }, config)
  const lengthSource = isPlan ? 'your monthly minutes'
    : target ? 'the length you asked for'
      : inputMode === 'upload' && pages ? `${pages} pages`
        : words ? `${words.toLocaleString()} words` : ''

  async function pickFile(f: File | null) {
    setError('')
    if (!f) { setFile(null); setFileWords(0); return }
    if (f.size > MAX_FILE) { setError('That file is over 20 MB. Please upload a smaller file or paste the script.'); return }
    setFile(f)
    setFileWords(/\.(txt|fountain|md)$/i.test(f.name) ? countWords(await f.text()) : 0)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !session) { setError('Accounts are not switched on for this site yet.'); return }
    if (source === 'client_script' && inputMode === 'paste' && countWords(form.script_text) < 20) { setError('Please paste your full script, or switch to Upload.'); return }
    if (source === 'client_script' && inputMode === 'upload' && !file) { setError('Please choose your script file.'); return }
    if (source === 'idea' && form.idea_summary.trim().length < 20) { setError('Tell us a bit more about your idea.'); return }
    if (!estMinutes) { setError('How long should the finished video be? Add the number of minutes.'); return }
    if (isPlan && estMinutes < s.block_minutes) { setError(`Monthly plans start at ${s.block_minutes} minutes a month. For less, send a one-off project.`); return }
    if (!accepted) { setError('Please tick the box to confirm you understand how we adapt scripts.'); return }

    setBusy(true); setError('')
    try {
      let script_file_path: string | null = null
      if (source === 'client_script' && inputMode === 'upload' && file) {
        const safe = file.name.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-80)
        script_file_path = `${session.user.id}/${crypto.randomUUID()}-${safe}`
        const up = await supabase.storage.from('iq-create-scripts').upload(script_file_path, file, { contentType: file.type || undefined })
        if (up.error) throw up.error
      }
      const { data, error } = await supabase.from('iq_create_projects').insert({
        title: form.title.trim(),
        order_type: isPlan ? 'plan' : 'one_off',
        script_source: source,
        script_text: scriptText,
        script_file_path,
        script_pages: inputMode === 'upload' ? pages : null,
        idea_summary: source === 'idea' ? form.idea_summary.trim() : '',
        target_minutes: isPlan ? null : target,
        video_count: Math.max(1, Number(form.video_count) || 1),
        aspect_ratio: form.aspect_ratio,
        visual_style: form.visual_style,
        language: form.language.trim() || 'English',
        voice_and_music: form.voice_and_music.trim(),
        extra_instructions: form.extra_instructions.trim(),
        plan_months: isPlan ? Number(form.plan_months) : null,
        monthly_minutes: isPlan ? Number(form.monthly_minutes) : null,
        accepted_adaptation: true,
        estimate_minutes: estMinutes,
        estimate_naira: q.writing === null ? null : q.total,
        estimate_days: q.days,
      }).select('id').single()
      if (error) throw error
      navigate(`/dashboard/projects/${data.id}`, { replace: true, state: { justSent: true } })
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return <section className="dash">
    <div className="container">
      <Link to="/dashboard" className="back-link"><ArrowLeft size={15} /> Your projects</Link>
      <h1 className="dash-title">New project</h1>
      <form className="new-grid" onSubmit={submit}>
        <div className="new-main">
          <fieldset className="card">
            <legend>1. Your story</legend>
            <label className="f"><span>Project name</span><input required minLength={2} maxLength={160} value={form.title} onChange={e => set('title', e.target.value)} placeholder="e.g. The Village Wedding, episode 1" /></label>
            <div className="f"><span>What do you have?</span>
              <div className="seg">
                <button type="button" className={source === 'client_script' ? 'on' : ''} onClick={() => setSource('client_script')}>A finished script</button>
                <button type="button" className={source === 'idea' ? 'on' : ''} onClick={() => setSource('idea')}>An idea for you to write</button>
              </div>
            </div>
            {source === 'client_script' ? <>
              <div className="seg seg-small">
                <button type="button" className={inputMode === 'paste' ? 'on' : ''} onClick={() => setInputMode('paste')}>Paste text</button>
                <button type="button" className={inputMode === 'upload' ? 'on' : ''} onClick={() => setInputMode('upload')}>Upload file</button>
              </div>
              {inputMode === 'paste'
                ? <label className="f"><span>Script</span><textarea rows={12} value={form.script_text} onChange={e => set('script_text', e.target.value)} placeholder="Paste your full script here." /><small>{words ? `${words.toLocaleString()} words` : 'Scene headings, action and dialogue are all fine.'}</small></label>
                : <div className="f">
                  <span>Script file</span>
                  {file
                    ? <div className="file-chip"><FileText size={16} /> {file.name} <button type="button" aria-label="Remove file" onClick={() => void pickFile(null)}><X size={14} /></button></div>
                    : <label className="file-drop"><Upload size={18} /> Choose a PDF, Word, Final Draft or text file<input type="file" accept=".pdf,.doc,.docx,.txt,.fdx,.fountain,.rtf" onChange={e => void pickFile(e.target.files?.[0] ?? null)} /></label>}
                  <label className="f f-inline"><span>Number of pages</span><input type="number" min={1} max={2000} value={form.script_pages} onChange={e => set('script_pages', e.target.value)} placeholder={fileWords ? 'optional' : 'e.g. 12'} /></label>
                </div>}
            </> : <label className="f"><span>Describe your idea</span><textarea rows={8} value={form.idea_summary} onChange={e => set('idea_summary', e.target.value)} placeholder="Who is it about, what happens, and how should it feel? Add any scenes or lines you already have." /></label>}
          </fieldset>

          <fieldset className="card">
            <legend>2. Length</legend>
            {s.plans_enabled && <div className="seg">
              <button type="button" className={orderType === 'one_off' ? 'on' : ''} onClick={() => setOrderType('one_off')}>One project</button>
              <button type="button" className={orderType === 'plan' ? 'on' : ''} onClick={() => setOrderType('plan')}>Every month</button>
            </div>}
            {isPlan ? <div className="f-row">
              <label className="f"><span>Minutes of video each month</span><input type="number" min={s.block_minutes} max={s.max_monthly_minutes} value={form.monthly_minutes} onChange={e => set('monthly_minutes', e.target.value)} /></label>
              <label className="f"><span>Number of months</span><select value={form.plan_months} onChange={e => set('plan_months', e.target.value)}>{[1, 3, 6, 12].map(m => <option key={m} value={m}>{m} {m === 1 ? 'month' : 'months'}, paid upfront</option>)}</select></label>
            </div> : <div className="f-row">
              <label className="f"><span>Total length in minutes</span><input type="number" min={s.min_order_minutes} max={100000} step="0.5" value={form.target_minutes} onChange={e => set('target_minutes', e.target.value)} placeholder={source === 'client_script' ? 'Leave empty to estimate from the script' : 'e.g. 15'} /></label>
              <label className="f"><span>How many separate videos?</span><input type="number" min={1} max={1000} value={form.video_count} onChange={e => set('video_count', e.target.value)} /></label>
            </div>}
            <small className="hint">Add up all the videos. Four 15-minute episodes is 60 minutes.</small>
          </fieldset>

          <fieldset className="card">
            <legend>3. How it should look</legend>
            <div className="f-row">
              <label className="f"><span>Aspect ratio</span><select value={form.aspect_ratio} onChange={e => set('aspect_ratio', e.target.value)}>{aspectRatios.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}</select></label>
              <label className="f"><span>Look</span><select value={form.visual_style} onChange={e => set('visual_style', e.target.value)}>{looks.map(l => <option key={l}>{l}</option>)}</select></label>
            </div>
            <label className="f"><span>Language of the dialogue</span><input value={form.language} onChange={e => set('language', e.target.value)} placeholder="English, Pidgin, Yoruba, Igbo, Hausa…" /></label>
            <label className="f"><span>Voices and music</span><input value={form.voice_and_music} onChange={e => set('voice_and_music', e.target.value)} placeholder="e.g. Nigerian accents, Afrobeats score, no music in dialogue scenes" /></label>
            <label className="f"><span>Anything else we should know</span><textarea rows={4} value={form.extra_instructions} onChange={e => set('extra_instructions', e.target.value)} placeholder="Reference films, characters' looks, where it's set, deadlines, where you'll publish it…" /></label>
          </fieldset>

          <label className="accept">
            <input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} />
            <span><strong>I understand my script may be adapted.</strong> {s.adaptation_notice}</span>
          </label>
          {error && <div className="form-error">{error}</div>}
          <button className="button button-primary button-full button-big" disabled={busy || !ready}>{busy ? <><LoaderCircle className="spin" size={16} /> Sending…</> : 'Send for a quote'}</button>
          <p className="calc-foot">Nothing is charged now. We confirm the price after reading your script.</p>
        </div>

        <aside className="new-side">
          <div className="estimate-box">
            <span className="eyebrow">YOUR ESTIMATE</span>
            {estMinutes ? <>
              <div className="est-line"><span>Length</span><strong>{isPlan ? `${minutesLabel(estMinutes)} a month` : minutesLabel(estMinutes)}</strong></div>
              {lengthSource && <small className="est-from">Based on {lengthSource}</small>}
              <div className="est-line"><span>Production</span><strong>{naira(q.production)}</strong></div>
              {source === 'idea' && <div className="est-line"><span>Script writing</span><strong>{q.writing === null ? 'after review' : naira(q.writing)}</strong></div>}
              {q.discountPercent > 0 && <div className="est-line"><span>Plan discount</span><strong>−{q.discountPercent}%</strong></div>}
              <div className="est-total"><span>{isPlan ? 'Per month' : 'Total'}</span><strong>{naira(isPlan ? q.perMonth ?? 0 : q.total)}</strong><small>{approxForeign(isPlan ? q.perMonth ?? 0 : q.total, s)}</small></div>
              {isPlan && <small className="est-from">{q.months} months: {naira(q.total)}</small>}
              <div className="est-line"><span>Ready in about</span><strong>{q.days} days</strong></div>
            </> : <p className="muted">Paste your script or type a length to see the price and delivery time.</p>}
          </div>
        </aside>
      </form>
    </div>
  </section>
}
