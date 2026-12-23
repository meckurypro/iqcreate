// Reference links (up to 3) and reference images (up to 8) a client adds to a project,
// to show the look, camera style or concept they want. Images only, no video.
import { useCallback, useEffect, useState } from 'react'
import { ExternalLink, ImagePlus, Link2, LoaderCircle, Trash2 } from 'lucide-react'
import { errorText, supabase } from '../lib'

type Ref = { id: string; project_id: string; client_id: string; created_at: string; kind: 'link' | 'image'; url: string | null; file_path: string | null; title: string; note: string }

const BUCKET = 'iq-create-client-files'
const MAX_LINKS = 3
const MAX_IMAGES = 8
const MAX_MB = 15
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i
const safeName = (n: string) => n.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-80)
const missingTable = (e: { code?: string; message?: string } | null) => Boolean(e && (e.code === 'PGRST205' || e.code === '42P01' || /iq_create_references/.test(e.message ?? '')))

/** Plain host and path for showing a link, so the full address isn't a wall of text. */
function shortLink(url: string) {
  try { const u = new URL(url); return (u.host.replace(/^www\./, '') + u.pathname).replace(/\/$/, '').slice(0, 60) } catch { return url.slice(0, 60) }
}

function useRefs(projectId: string) {
  const [refs, setRefs] = useState<Ref[] | null>(null)
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [off, setOff] = useState(false)
  const load = useCallback(async () => {
    if (!supabase) return
    const { data, error } = await supabase.from('iq_create_references').select('*').eq('project_id', projectId).order('created_at')
    if (missingTable(error)) { setOff(true); return }
    const list = (data ?? []) as Ref[]
    setRefs(list)
    const paths = list.filter(r => r.file_path).map(r => r.file_path!)
    if (paths.length) {
      const signed = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)
      const map: Record<string, string> = {}
      for (const s of signed.data ?? []) if (s.path && s.signedUrl) map[s.path] = s.signedUrl
      setThumbs(map)
    }
  }, [projectId])
  useEffect(() => { void load() }, [load])
  return { refs, thumbs, off, load }
}

async function removeRef(r: Ref) {
  if (!supabase) return
  if (r.file_path) await supabase.storage.from(BUCKET).remove([r.file_path])
  const d = await supabase.from('iq_create_references').delete().eq('id', r.id)
  if (d.error) throw d.error
}

/** On the client's project page. */
export function ReferencesCard({ projectId, locked }: { projectId: string; locked: boolean }) {
  const { refs, thumbs, off, load } = useRefs(projectId)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  if (off || !refs) return null
  const links = refs.filter(r => r.kind === 'link')
  const images = refs.filter(r => r.kind === 'image')
  if (locked && refs.length === 0) return null

  async function addLink() {
    if (!supabase) return
    setErr('')
    let clean = url.trim()
    if (clean && !/^https?:\/\//i.test(clean)) clean = `https://${clean}`
    try { const u = new URL(clean); if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw new Error() } catch { setErr('That doesn’t look like a web link. Paste the full address, for example https://youtu.be/…'); return }
    setBusy('link')
    try {
      const ins = await supabase.from('iq_create_references').insert({ project_id: projectId, kind: 'link', url: clean.slice(0, 600) })
      if (ins.error) throw ins.error
      setUrl(''); await load()
    } catch (e) { setErr(errorText(e)) } finally { setBusy('') }
  }

  async function addImages(list: FileList) {
    if (!supabase) return
    setErr('')
    const room = MAX_IMAGES - images.length
    const files = [...list]
    const bad = files.find(f => !f.type.startsWith('image/') && !IMAGE_EXT.test(f.name))
    if (bad) { setErr(`"${bad.name}" isn’t an image. You can add pictures here, but not videos. Share a video as a link instead.`); return }
    const big = files.find(f => f.size > MAX_MB * 1048576)
    if (big) { setErr(`"${big.name}" is over ${MAX_MB} MB. Send a smaller copy.`); return }
    if (files.length > room) { setErr(room ? `You can add ${room} more ${room === 1 ? 'image' : 'images'}.` : `You've added the ${MAX_IMAGES} images allowed.`); return }
    setBusy('image')
    try {
      for (const f of files) {
        const ext = (f.name.match(IMAGE_EXT)?.[0] ?? (f.type === 'image/png' ? '.png' : '.jpg')).toLowerCase()
        const path = `${projectId}/refs/${crypto.randomUUID()}-${safeName(f.name.replace(/\.[^.]+$/, ''))}${ext}`
        const up = await supabase.storage.from(BUCKET).upload(path, f, { contentType: f.type || undefined })
        if (up.error) throw up.error
        const ins = await supabase.from('iq_create_references').insert({ project_id: projectId, kind: 'image', file_path: path, title: f.name.slice(0, 200) })
        if (ins.error) { await supabase.storage.from(BUCKET).remove([path]); throw ins.error }
      }
      await load()
    } catch (e) { setErr(errorText(e)); await load() } finally { setBusy('') }
  }

  async function remove(r: Ref) {
    setBusy(r.id); setErr('')
    try { await removeRef(r); await load() } catch (e) { setErr(errorText(e)) } finally { setBusy('') }
  }

  return <div className="card refs-card">
    <span className="eyebrow">REFERENCES (OPTIONAL)</span>
    <p>Show us the look you want, such as the camera style, lighting, mood or concept. Add up to {MAX_LINKS} links to films, videos or posts, and up to {MAX_IMAGES} images. Videos can only be shared as links.</p>

    {links.length > 0 && <ul className="refs-links">{links.map(r => <li key={r.id}>
      <Link2 size={15} /><a href={r.url!} target="_blank" rel="noopener noreferrer nofollow">{shortLink(r.url!)}</a>
      {!locked && <button type="button" className="icon-button" aria-label="Remove link" disabled={!!busy} onClick={() => void remove(r)}>{busy === r.id ? <LoaderCircle className="spin" size={14} /> : <Trash2 size={14} />}</button>}
    </li>)}</ul>}
    {!locked && links.length < MAX_LINKS && <div className="refs-add">
      <input type="url" inputMode="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://youtube.com/…" aria-label="Reference link" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void addLink() } }} />
      <button type="button" className="button button-outline" disabled={!url.trim() || !!busy} onClick={() => void addLink()}>{busy === 'link' ? <LoaderCircle className="spin" size={15} /> : 'Add link'}</button>
    </div>}

    {images.length > 0 && <div className="refs-images">{images.map(r => <figure key={r.id}>
      {thumbs[r.file_path!] ? <img src={thumbs[r.file_path!]} alt={r.title || 'Reference image'} loading="lazy" /> : <div className="refs-blank" />}
      {!locked && <button type="button" aria-label="Remove image" disabled={!!busy} onClick={() => void remove(r)}>{busy === r.id ? <LoaderCircle className="spin" size={13} /> : <Trash2 size={13} />}</button>}
    </figure>)}</div>}
    {!locked && images.length < MAX_IMAGES && <label className="file-drop refs-drop">{busy === 'image' ? <><LoaderCircle className="spin" size={18} /> Uploading…</> : <><ImagePlus size={18} /> Add images: JPG, PNG or WebP, up to {MAX_MB} MB each</>}<input type="file" accept="image/*" multiple disabled={!!busy} onChange={e => { if (e.target.files?.length) void addImages(e.target.files); e.target.value = '' }} /></label>}
    {err && <p className="form-error">{err}</p>}
  </div>
}

/** In admin, inside a project. */
export function ReferencesAdmin({ projectId }: { projectId: string }) {
  const { refs, thumbs, off } = useRefs(projectId)
  if (off || !refs || refs.length === 0) return null
  const links = refs.filter(r => r.kind === 'link')
  const images = refs.filter(r => r.kind === 'image')
  return <div className="adm-card">
    <h2>Client's references</h2>
    <p className="adm-muted">Links and images the client added to show the look they want. Links open on the client's chosen site.</p>
    {links.length > 0 && <ul className="adm-files">{links.map(r => <li key={r.id}><span>{shortLink(r.url!)}</span><a className="adm-link" href={r.url!} target="_blank" rel="noopener noreferrer nofollow">Open <ExternalLink size={12} /></a></li>)}</ul>}
    {images.length > 0 && <div className="refs-images">{images.map(r => <figure key={r.id}>{thumbs[r.file_path!] ? <a href={thumbs[r.file_path!]} target="_blank" rel="noopener noreferrer"><img src={thumbs[r.file_path!]} alt={r.title || 'Reference image'} loading="lazy" /></a> : <div className="refs-blank" />}</figure>)}</div>}
  </div>
}
