// src/admin/SamplesEditor.tsx
// Admins add sample films (uploaded or linked) that clients can watch on the site.
import { useCallback, useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, LoaderCircle, Play, Trash2, Upload } from 'lucide-react'
import { errorText, supabase } from '../lib'
import { clearConfigCache, fetchConfig } from '../settings'
import type { Sample } from '../settings'
import { SamplePlayer, embedUrl } from '../components/Samples'
import { clockLength, videoDuration } from '../videoLength'
import TrimPanel from './TrimPanel'
import type { Trim } from './TrimPanel'

const BUCKET = 'iq-create-samples'
const ratios = ['16:9', '9:16', '1:1', '4:5', '4:3', '2.39:1']

/** Picks the closest common ratio for a video's width and height. */
function nearestRatio(w: number, h: number) {
  const r = w / h
  let best = '16:9', diff = Infinity
  for (const x of ratios) { const [a, b] = x.split(':').map(Number); const d = Math.abs(a / b - r); if (d < diff) { diff = d; best = x } }
  return diff < 0.04 ? best : `${w}:${h}`
}

/** Reads a video file's size and grabs a frame to use as its thumbnail. */
function inspectVideo(file: File): Promise<{ ratio: string; poster: Blob | null; seconds: number | null }> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    v.preload = 'metadata'; v.muted = true; v.playsInline = true; v.src = url
    const done = (ratio: string, poster: Blob | null) => { URL.revokeObjectURL(url); resolve({ ratio, poster, seconds: Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration * 100) / 100 : null }) }
    v.onloadedmetadata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 2) }
    v.onseeked = () => {
      const ratio = v.videoWidth && v.videoHeight ? nearestRatio(v.videoWidth, v.videoHeight) : '16:9'
      try {
        const c = document.createElement('canvas')
        const scale = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight))
        c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale)
        c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
        c.toBlob(b => done(ratio, b), 'image/jpeg', 0.82)
      } catch { done(ratio, null) }
    }
    v.onerror = () => done('16:9', null)
  })
}

const safeName = (n: string) => n.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-80)

export default function SamplesEditor() {
  const [samples, setSamples] = useState<Sample[] | null>(null)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [watch, setWatch] = useState<Sample | null>(null)
  const [form, setForm] = useState({ title: '', category: '', description: '', link: '', aspect: '16:9' })
  const [file, setFile] = useState<File | null>(null)
  const [poster, setPoster] = useState<File | null>(null)
  const [fileLength, setFileLength] = useState(0)
  const [trim, setTrim] = useState<Trim>(null)
  const [cutting, setCutting] = useState('')
  const set = (k: keyof typeof form, v: string) => setForm(f => ({ ...f, [k]: v }))

  const load = useCallback(async () => {
    clearConfigCache()
    try {
      const list = (await fetchConfig()).samples
      setSamples(list)
      // Uploaded samples added before lengths were recorded: read and save them once.
      let changed = false
      for (const sm of list) {
        if (!supabase || !sm.id || !sm.video_path || sm.duration_seconds != null) continue
        const sec = await videoDuration(sm.video_url)
        if (sec === null) continue
        const r = await supabase.from('iq_create_samples').update({ duration_seconds: sec }).eq('id', sm.id)
        if (!r.error) { sm.duration_seconds = sec; changed = true }
      }
      if (changed) setSamples([...list])
    } catch (e) { setErr(errorText(e)) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function pickFile(f: File | null) {
    setFile(f); setErr(''); setTrim(null); setFileLength(0)
    if (!f) return
    if (f.size > 50 * 1024 * 1024) setMsg('This file is over 50 MB. If the upload fails, raise the upload limit in Supabase Storage settings or use a YouTube or Drive link.')
    const info = await inspectVideo(f)
    set('aspect', info.ratio)
    setFileLength(info.seconds ?? (await videoDuration(f)) ?? 0)
  }

  async function add() {
    if (!supabase) return
    setBusy('add'); setErr(''); setMsg('')
    try {
      if (!form.title.trim()) throw new Error('Give the sample a title.')
      let video_url = form.link.trim()
      let video_path: string | null = null
      let poster_url: string | null = null
      let poster_path: string | null = null
      let duration_seconds: number | null = null
      const folder = crypto.randomUUID()
      if (file) {
        let upload = file
        if (trim) {
          setCutting('Loading the trimmer…')
          const { trimVideo } = await import('./trimVideo')
          setCutting('Trimming…')
          upload = await trimVideo(file, trim.start, trim.length, part => setCutting(`Trimming… ${Math.round(part * 100)}%`))
          setCutting('')
        }
        video_path = `${folder}/${safeName(upload.name)}`
        const up = await supabase.storage.from(BUCKET).upload(video_path, upload, { contentType: upload.type || 'video/mp4' })
        if (up.error) throw up.error
        video_url = supabase.storage.from(BUCKET).getPublicUrl(video_path).data.publicUrl
        const info = await inspectVideo(upload)
        duration_seconds = info.seconds ?? await videoDuration(upload)
        const posterBlob = poster ?? info.poster
        if (posterBlob) {
          poster_path = `${folder}/poster.jpg`
          const pu = await supabase.storage.from(BUCKET).upload(poster_path, posterBlob, { contentType: poster?.type || 'image/jpeg' })
          if (!pu.error) poster_url = supabase.storage.from(BUCKET).getPublicUrl(poster_path).data.publicUrl
          else poster_path = null
        }
      } else {
        if (!/^https:\/\//.test(video_url)) throw new Error('Upload a video file, or paste a link that starts with https://')
        if (poster) {
          poster_path = `${folder}/${safeName(poster.name)}`
          const pu = await supabase.storage.from(BUCKET).upload(poster_path, poster, { contentType: poster.type || undefined })
          if (pu.error) throw pu.error
          poster_url = supabase.storage.from(BUCKET).getPublicUrl(poster_path).data.publicUrl
        }
      }
      const order = ((samples ?? []).reduce((m, x) => Math.max(m, x.sort_order), 0)) + 10
      const ins = await supabase.from('iq_create_samples').insert({
        title: form.title.trim(), category: form.category.trim(), description: form.description.trim(),
        video_url, video_path, poster_url, poster_path, aspect_ratio: form.aspect, sort_order: order, is_active: true, duration_seconds,
      })
      if (ins.error) throw ins.error
      setForm({ title: '', category: '', description: '', link: '', aspect: '16:9' }); setFile(null); setPoster(null); setTrim(null); setFileLength(0)
      setMsg('Sample added. It shows on the home page and the Samples page now.')
      await load()
    } catch (e) { setErr(errorText(e)) } finally { setBusy(''); setCutting('') }
  }

  async function update(sm: Sample, values: Partial<Sample>) {
    if (!supabase || !sm.id) return
    setErr('')
    const r = await supabase.from('iq_create_samples').update(values).eq('id', sm.id)
    if (r.error) setErr(errorText(r.error)); else await load()
  }

  async function move(i: number, dir: -1 | 1) {
    if (!supabase || !samples) return
    const a = samples[i], b = samples[i + dir]
    if (!a?.id || !b?.id) return
    await supabase.from('iq_create_samples').update({ sort_order: b.sort_order }).eq('id', a.id)
    await supabase.from('iq_create_samples').update({ sort_order: a.sort_order }).eq('id', b.id)
    await load()
  }

  async function remove(sm: Sample) {
    if (!supabase || !sm.id || !window.confirm(`Delete "${sm.title}"? This also deletes its uploaded file.`)) return
    const paths = [sm.video_path, sm.poster_path].filter(Boolean) as string[]
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths)
    const r = await supabase.from('iq_create_samples').delete().eq('id', sm.id)
    if (r.error) setErr(errorText(r.error)); else { setMsg('Sample deleted.'); await load() }
  }

  return <div className="adm-stack">
    <div className="adm-card">
      <h2>Add a sample film</h2>
      <p className="adm-muted">Upload a video file, or paste a YouTube, Vimeo or Google Drive link. The player fits any shape, wide, tall or square.</p>
      <div className="adm-grid" style={{ marginTop: 14 }}>
        <label className="adm-field"><span>Title</span><input value={form.title} onChange={e => set('title', e.target.value)} placeholder="e.g. The Village Wedding" /></label>
        <label className="adm-field"><span>Type</span><input value={form.category} onChange={e => set('category', e.target.value)} placeholder="e.g. Short film, Music video" /></label>
        <label className="adm-field"><span>Shape (aspect ratio)</span>
          <select value={ratios.includes(form.aspect) ? form.aspect : 'custom'} onChange={e => set('aspect', e.target.value === 'custom' ? form.aspect : e.target.value)}>
            {ratios.map(r => <option key={r} value={r}>{r}{r === '9:16' ? ' · tall' : r === '16:9' ? ' · wide' : r === '1:1' ? ' · square' : ''}</option>)}
            {!ratios.includes(form.aspect) && <option value="custom">{form.aspect}</option>}
          </select>
          <small>Set automatically when you choose a video file.</small>
        </label>
      </div>
      <label className="adm-field"><span>Short description (optional)</span><input value={form.description} onChange={e => set('description', e.target.value)} maxLength={600} placeholder="One line about the film" /></label>
      <div className="adm-grid" style={{ marginTop: 12 }}>
        <div className="adm-field"><span>Video file</span>
          <label className="adm-btn adm-btn-ghost adm-upload"><Upload size={14} /> {file ? file.name : 'Choose a video'}<input type="file" accept="video/*" onChange={e => void pickFile(e.target.files?.[0] ?? null)} /></label>
        </div>
        <label className="adm-field"><span>Or a link</span><input value={form.link} disabled={!!file} onChange={e => set('link', e.target.value)} placeholder="https://youtube.com/…" /></label>
        <div className="adm-field"><span>Thumbnail (optional)</span>
          <label className="adm-btn adm-btn-ghost adm-upload"><Upload size={14} /> {poster ? poster.name : 'Choose an image'}<input type="file" accept="image/*" onChange={e => setPoster(e.target.files?.[0] ?? null)} /></label>
          <small>Uploaded videos get one taken from the film if you skip this.</small>
        </div>
      </div>
      {file && fileLength > 0 && <TrimPanel file={file} duration={fileLength} trim={trim} onChange={setTrim} />}
      {form.link && !file && !embedUrl(form.link) && <p className="adm-muted">This link will play as a direct video file. Use a YouTube, Vimeo or Drive link, or a link that ends in .mp4.</p>}
      <div className="adm-actions"><button type="button" className="adm-btn" disabled={!!busy} onClick={() => void add()}>{busy === 'add' ? <><LoaderCircle className="spin" size={14} /> {cutting || 'Uploading…'}</> : 'Add sample'}</button></div>
      {msg && <div className="adm-msg-ok" style={{ marginTop: 10 }}>{msg}</div>}
      {err && <div className="adm-msg-error" style={{ marginTop: 10 }}>{err}</div>}
    </div>

    <div className="adm-card">
      <h2>Samples on the site</h2>
      {!samples && <div className="adm-empty"><LoaderCircle className="spin" size={18} /> Loading…</div>}
      {samples?.length === 0 && <p className="adm-muted">No samples yet. The Samples section stays hidden on the home page until you add one.</p>}
      <div className="adm-samples">
        {samples?.map((sm, i) => <div key={sm.id} className={sm.is_active ? 'adm-sample' : 'adm-sample off'}>
          <button type="button" className="adm-sample-thumb" onClick={() => setWatch(sm)} aria-label={`Watch ${sm.title}`} style={sm.poster_url ? { backgroundImage: `url(${sm.poster_url})` } : undefined}><Play size={16} />{sm.duration_seconds != null && <span className="adm-sample-len">{clockLength(Number(sm.duration_seconds))}</span>}</button>
          <div className="adm-sample-fields">
            <input defaultValue={sm.title} onBlur={e => e.target.value.trim() && e.target.value !== sm.title && void update(sm, { title: e.target.value.trim() })} aria-label="Title" />
            <input defaultValue={sm.category} onBlur={e => e.target.value !== sm.category && void update(sm, { category: e.target.value.trim() })} placeholder="Type" aria-label="Type" />
            <select value={sm.aspect_ratio} onChange={e => void update(sm, { aspect_ratio: e.target.value })} aria-label="Shape">
              {[...new Set([...ratios, sm.aspect_ratio])].map(r => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div className="adm-row-actions">
            <label className="adm-toggle"><input type="checkbox" checked={sm.is_active} onChange={e => void update(sm, { is_active: e.target.checked })} /> Show</label>
            <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => void move(i, -1)}><ArrowUp size={14} /></button>
            <button type="button" aria-label="Move down" disabled={i === samples.length - 1} onClick={() => void move(i, 1)}><ArrowDown size={14} /></button>
            <button type="button" aria-label="Delete" onClick={() => void remove(sm)}><Trash2 size={14} /></button>
          </div>
        </div>)}
      </div>
    </div>
    {watch && <SamplePlayer sample={watch} onClose={() => setWatch(null)} />}
  </div>
}
