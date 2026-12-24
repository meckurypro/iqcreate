// src/dashboard/NewProject.tsx
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, FileText, LoaderCircle, Upload, X } from 'lucide-react'
import { errorText, projectKinds, supabase } from '../lib'
import { analyseScript, approxForeign, canHaveThumbnail, countWords, dayDate, dayOptions, deliveryDays, estimateMinutes, fastestDays, minutesLabel, naira, planVideos, quoteOrder, timingLabel, useConfig } from '../settings'
import QuoteExtras from '../components/QuoteExtras'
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
  const [count, setCount] = useState(1)
  const [when, setWhen] = useState<{ spread: boolean; last: number | null }>({ spread: false, last: null })
  const [overrides, setOverrides] = useState<Record<number, { minutes?: number; days?: number }>>({})
  const [form, setForm] = useState({
    title: '', script_text: '', idea_summary: '', target_minutes: '', script_pages: '', video_count: '1',
    aspect_ratio: '16:9', visual_style: looks[0], language: 'English', voice_and_music: '', extra_instructions: '',
  })
  const [file, setFile] = useState<File | null>(null)
  const [fileWords, setFileWords] = useState(0)
  const [kind, setKind] = useState('film')
  const [wantsThumb, setWantsThumb] = useState(false)
  const [counts, setCounts] = useState<{ cast?: number; scenes?: number; locations?: number }>({})
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof form, v: string) => setForm(f => ({ ...f, [k]: v }))

  const target = Number(form.target_minutes) || null
  const pages = Number(form.script_pages) || null
  const scriptText = source === 'client_script' ? (inputMode === 'paste' ? form.script_text : '') : ''
  const words = inputMode === 'paste' ? countWords(scriptText) : fileWords
  const estMinutes = estimateMinutes({ targetMinutes: target, scriptText: inputMode === 'paste' ? scriptText : '', pages: inputMode === 'upload' ? (pages ?? (fileWords ? Math.round(fileWords / s.words_per_minute * s.pages_per_minute) : null)) : null }, s)
  const videoCount = Math.max(1, Math.min(count, Math.floor((estMinutes || s.min_order_minutes) / s.min_order_minutes)))
  const basePlan = planVideos(estMinutes || s.min_order_minutes, videoCount, when.last, when.spread && videoCount > 1, s)
  const videos = basePlan.map((v, i) => ({ minutes: overrides[i]?.minutes ?? v.minutes, days: overrides[i]?.days ?? v.days }))
  const detected = analyseScript(scriptText, estMinutes)
  const cast = counts.cast ?? detected.cast
  const scenes = counts.scenes ?? detected.scenes
  const locations = counts.locations ?? detected.locations
  const thumbOk = canHaveThumbnail(kind)
  const extras = { cast, scenes, locations, thumbnails: thumbOk && wantsThumb }
  const q = quoteOrder({ videos, source, extras }, config)
  const setCount_ = (k: 'cast' | 'scenes' | 'locations', v: string) => setCounts(c => ({ ...c, [k]: v === '' ? undefined : Math.max(0, Math.min(999, Math.round(Number(v) || 0))) }))
  const readFromScript = source === 'client_script' && inputMode === 'paste' && (detected.found.cast || detected.found.scenes)
  const lastOptions = dayOptions(estMinutes || s.min_order_minutes, s)
  const reshape = (fn: () => void) => { fn(); setOverrides({}) }
  const editVideo = (i: number, k: 'minutes' | 'days', v: number) => setOverrides(o => ({ ...o, [i]: { ...o[i], [k]: v } }))
  const lengthSource = target ? 'the length you asked for'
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
        order_type: 'one_off',
        script_source: source,
        script_text: scriptText,
        script_file_path,
        script_pages: inputMode === 'upload' ? pages : null,
        idea_summary: source === 'idea' ? form.idea_summary.trim() : '',
        target_minutes: target,
        video_count: videoCount,
        delivery_plan: q.videos.map(v => ({ minutes: v.minutes, days: v.days })),
        aspect_ratio: form.aspect_ratio,
        visual_style: form.visual_style,
        language: form.language.trim() || 'English',
        voice_and_music: form.voice_and_music.trim(),
        extra_instructions: form.extra_instructions.trim(),
        accepted_adaptation: true,
        estimate_minutes: q.minutes,
        estimate_naira: q.writing === null ? null : q.total,
        estimate_days: q.days,
        project_kind: kind,
        wants_thumbnail: extras.thumbnails,
        cast_count: cast,
        styled_scene_count: scenes,
        location_count: locations,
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
            <label className="f"><span>What are we making?</span><select value={kind} onChange={e => setKind(e.target.value)}>{projectKinds.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}</select></label>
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
            <legend>2. Length and delivery</legend>
            <div className="f-row">
              <label className="f"><span>Total length in minutes</span><input type="number" min={s.min_order_minutes} max={100000} step="0.5" value={form.target_minutes} onChange={e => reshape(() => set('target_minutes', e.target.value))} placeholder={source === 'client_script' ? 'Leave empty to estimate from the script' : 'e.g. 15'} /></label>
              <div className="f"><span>How many separate videos?</span>
                <div className="stepper">
                  <button type="button" aria-label="Fewer videos" onClick={() => reshape(() => setCount(c => Math.max(1, c - 1)))}>−</button>
                  <strong>{videoCount}</strong>
                  <button type="button" aria-label="More videos" onClick={() => reshape(() => setCount(c => Math.min(50, c + 1)))}>+</button>
                </div>
              </div>
            </div>
            <small className="hint">Add up all the videos. Four 15-minute episodes is 60 minutes.</small>
            <div className="f-row">
              {videoCount > 1 && <div className="f"><span>Delivery</span>
                <div className="seg">
                  <button type="button" className={!when.spread ? 'on' : ''} onClick={() => reshape(() => setWhen(w => ({ ...w, spread: false })))}>All together</button>
                  <button type="button" className={when.spread ? 'on' : ''} onClick={() => reshape(() => setWhen(w => ({ ...w, spread: true })))}>Spread out</button>
                </div>
              </div>}
              <label className="f"><span>{when.spread && videoCount > 1 ? 'Last video ready in' : 'Ready in'}</span>
                <select value={when.last ?? deliveryDays(estMinutes || s.min_order_minutes, s)} onChange={e => reshape(() => setWhen(w => ({ ...w, last: Number(e.target.value) })))}>
                  {lastOptions.map(d => <option key={d} value={d}>{d} {d === 1 ? 'day' : 'days'}{d === deliveryDays(estMinutes || s.min_order_minutes, s) ? ' (standard)' : ''}</option>)}
                </select>
              </label>
            </div>
            <small className="hint">Sooner than standard costs more. The more notice you give, the less you pay, down to half price at about 3 months.</small>
            {estMinutes > 0 && <div className="video-plan">
              {q.videos.map((v, i) => <div className="video-row" key={i}>
                <strong>Video {i + 1}</strong>
                <label><input type="number" min={s.min_order_minutes} step="0.5" value={v.minutes} onChange={e => editVideo(i, 'minutes', Math.max(s.min_order_minutes, Number(e.target.value) || s.min_order_minutes))} /> min</label>
                <label>day <input type="number" min={fastestDays(v.minutes, s)} max={s.max_lead_days} value={v.days} onChange={e => editVideo(i, 'days', Math.max(1, Number(e.target.value) || 1))} /></label>
                <small>{dayDate(v.days)} · <span className={v.percent > 0.5 ? 'tag tag-rush' : v.percent < -0.5 ? 'tag tag-save' : 'tag'}>{timingLabel(v.percent)}</span></small>
              </div>)}
              <small className="hint">Days count from the day you pay. You can change each video's length and day.</small>
            </div>}
          </fieldset>

          <fieldset className="card">
            <legend>3. Cast and sets</legend>
            <p className="hint">Length sets most of the price. We also design every main character, style the people in each scene and dress each location, so these add a little. {readFromScript ? 'We counted these from your script.' : 'These are our first guess.'} You can correct them, and we check them before your quote.</p>
            <div className="f-row f-row-3">
              <label className="f"><span>Main characters</span><input type="number" min={0} max={999} value={cast} onChange={e => setCount_('cast', e.target.value)} /><small>{s.cast_included} included, then {naira(s.cast_price_naira)} each</small></label>
              <label className="f"><span>Scenes with styled people</span><input type="number" min={0} max={999} value={scenes} onChange={e => setCount_('scenes', e.target.value)} /><small>{s.styled_scenes_included} included, then {naira(s.styled_scene_price_naira)} each</small></label>
              <label className="f"><span>Locations</span><input type="number" min={0} max={999} value={locations} onChange={e => setCount_('locations', e.target.value)} /><small>{s.locations_included} included, then {naira(s.location_price_naira)} each</small></label>
            </div>
            {thumbOk && <label className="accept accept-quiet">
              <input type="checkbox" checked={wantsThumb} onChange={e => setWantsThumb(e.target.checked)} />
              <span><strong>Add a thumbnail for {videoCount > 1 ? 'each video' : 'my film'}.</strong> You get one free for every {naira(s.free_thumbnail_every_naira)} of your order. Any others are {naira(s.thumbnail_price_naira)} each.{q.thumbnails ? ` For this order: ${q.thumbnails.free === q.thumbnails.count ? (q.thumbnails.count === 1 ? 'free' : 'all free') : q.thumbnails.free > 0 ? `${q.thumbnails.free} free, ${naira(q.thumbnails.price)} for the rest` : naira(q.thumbnails.price)}.` : ''}</span>
            </label>}
          </fieldset>

          <fieldset className="card">
            <legend>4. How it should look</legend>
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
              <div className="est-line"><span>Length</span><strong>{minutesLabel(q.minutes)}{q.videos.length > 1 ? `, ${q.videos.length} videos` : ''}</strong></div>
              {lengthSource && <small className="est-from">Based on {lengthSource}</small>}
              <div className="est-line"><span>Production</span><strong>{naira(q.production)}</strong></div>
              {source === 'idea' && <div className="est-line"><span>Script writing</span><strong>{q.writing === null ? 'after review' : naira(q.writing)}</strong></div>}
              <QuoteExtras q={{ ...q, thumbnails: null }} />
              {q.job !== q.standard && <div className="est-line"><span>{q.job > q.standard ? 'Rush' : 'Delivery-date saving'}</span><strong>{q.job > q.standard ? '+' : '−'}{naira(Math.abs(q.job - q.standard))}</strong></div>}
              {q.thumbnails && <QuoteExtras q={{ ...q, effortLines: [] }} />}
              <div className="est-total"><span>Total</span><strong>{naira(q.total)}</strong><small>{approxForeign(q.total, s)}</small></div>
              <div className="est-line"><span>{q.videos.length > 1 ? 'Last video' : 'Ready'}</span><strong>day {q.days}</strong></div>
            </> : <p className="muted">Paste your script or type a length to see the price and delivery time.</p>}
          </div>
        </aside>
      </form>
    </div>
  </section>
}
