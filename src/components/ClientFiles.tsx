// A client's own voice-over and music files. Clients add them after paying; the team downloads them in admin.
import { useCallback, useEffect, useState } from 'react'
import { Download, LoaderCircle, Mic, Music2, Trash2, Upload } from 'lucide-react'
import { errorText, formatDate, signedUrl, supabase } from '../lib'
import { clockLength, videoDuration } from '../videoLength'

export type ClientFile = { id: string; project_id: string; client_id: string; created_at: string; kind: 'voice_over' | 'music' | 'other'; title: string; file_path: string; size_bytes: number | null; duration_seconds: number | null; note: string }

const BUCKET = 'iq-create-client-files'
const KINDS: { id: ClientFile['kind']; label: string }[] = [
  { id: 'voice_over', label: 'Voice-over' },
  { id: 'music', label: 'Music' },
  { id: 'other', label: 'Other' },
]
const kindLabel = (k: ClientFile['kind']) => KINDS.find(x => x.id === k)?.label ?? 'File'
const safeName = (n: string) => n.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-80)
const MAX_MB = 500

function details(f: ClientFile) {
  return [kindLabel(f.kind), f.duration_seconds !== null ? clockLength(Number(f.duration_seconds)) : '', f.size_bytes ? `${(f.size_bytes / 1048576).toFixed(1)} MB` : '', formatDate(f.created_at)].filter(Boolean).join(' · ')
}

function useClientFiles(projectId: string) {
  const [files, setFiles] = useState<ClientFile[] | null>(null)
  const load = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.from('iq_create_client_files').select('*').eq('project_id', projectId).order('created_at')
    setFiles((data ?? []) as ClientFile[])
  }, [projectId])
  useEffect(() => { void load() }, [load])
  return { files, load }
}

async function download(f: ClientFile, onError: (m: string) => void) {
  try { window.open(await signedUrl(BUCKET, f.file_path), '_blank', 'noopener') } catch (e) { onError(errorText(e)) }
}

async function removeFile(f: ClientFile) {
  if (!supabase) return
  await supabase.storage.from(BUCKET).remove([f.file_path])
  const r = await supabase.from('iq_create_client_files').delete().eq('id', f.id)
  if (r.error) throw r.error
}

/** On the client's project page, once the project is paid. */
export function ClientFilesCard({ projectId, locked }: { projectId: string; locked: boolean }) {
  const { files, load } = useClientFiles(projectId)
  const [kind, setKind] = useState<ClientFile['kind']>('voice_over')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  async function upload(file: File) {
    if (!supabase) return
    setErr(''); setOk('')
    if (file.size > MAX_MB * 1048576) { setErr(`This file is over ${MAX_MB} MB. Send a smaller copy, or share a link with us on WhatsApp.`); return }
    setBusy('upload')
    try {
      const duration_seconds = await videoDuration(file)
      const path = `${projectId}/${crypto.randomUUID()}-${safeName(file.name)}`
      const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined })
      if (up.error) throw up.error
      const ins = await supabase.from('iq_create_client_files').insert({ project_id: projectId, kind, title: file.name.slice(0, 200), file_path: path, size_bytes: file.size, duration_seconds, note: note.trim().slice(0, 1000) })
      if (ins.error) { await supabase.storage.from(BUCKET).remove([path]); throw ins.error }
      setNote('')
      setOk(`${kindLabel(kind)} uploaded. Our team can see it now.`)
      await load()
    } catch (e) { setErr(errorText(e)) } finally { setBusy('') }
  }

  async function remove(f: ClientFile) {
    if (!window.confirm(`Remove "${f.title}"?`)) return
    setBusy(f.id); setErr(''); setOk('')
    try { await removeFile(f); await load() } catch (e) { setErr(errorText(e)) } finally { setBusy('') }
  }

  return <div className="card">
    <span className="eyebrow">YOUR VOICE-OVER AND MUSIC</span>
    <p>This is optional. We record the voice-over and choose the music for you. If you'd rather use your own recording or a track you have the rights to, upload it here and tell us how to use it.</p>
    {files && files.length > 0 && <ul className="file-list">{files.map(f => <li key={f.id}>
      <span>{f.title}<small>{details(f)}</small>{f.note && <small>“{f.note}”</small>}</span>
      <span className="file-actions">
        <button type="button" className="button button-outline" onClick={() => void download(f, setErr)}><Download size={15} /> Play</button>
        {!locked && <button type="button" className="icon-button" aria-label={`Remove ${f.title}`} disabled={!!busy} onClick={() => void remove(f)}>{busy === f.id ? <LoaderCircle className="spin" size={15} /> : <Trash2 size={15} />}</button>}
      </span>
    </li>)}</ul>}
    {locked
      ? <p className="muted">Your film is delivered, so new files can't be added here. Ask us on WhatsApp if you want to change the sound.</p>
      : <>
        <div className="f"><span>What are you sending?</span>
          <div className="seg seg-small">{KINDS.map(k => <button key={k.id} type="button" className={kind === k.id ? 'on' : ''} onClick={() => setKind(k.id)}>{k.id === 'voice_over' ? <Mic size={14} /> : k.id === 'music' ? <Music2 size={14} /> : null} {k.label}</button>)}</div>
        </div>
        <label className="f"><span>Notes for our team (optional)</span><input value={note} maxLength={1000} onChange={e => setNote(e.target.value)} placeholder={kind === 'music' ? 'e.g. Use this under the opening and the final scene' : kind === 'voice_over' ? 'e.g. This is the narration for episode 2' : 'e.g. Door slam for scene 4'} /></label>
        <label className="file-drop">{busy === 'upload' ? <><LoaderCircle className="spin" size={18} /> Uploading…</> : <><Upload size={18} /> Choose an audio file: MP3, WAV, M4A or similar, up to {MAX_MB} MB</>}<input type="file" accept="audio/*,video/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.zip" disabled={!!busy} onChange={e => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = '' }} /></label>
      </>}
    {ok && <p className="form-ok">{ok}</p>}
    {err && <p className="form-error">{err}</p>}
  </div>
}

/** In admin, inside a project. */
export function ClientFilesAdmin({ projectId }: { projectId: string }) {
  const { files, load } = useClientFiles(projectId)
  const [err, setErr] = useState('')
  if (!files || files.length === 0) return null
  return <div className="adm-card">
    <h2>Client's voice-over and music</h2>
    <p className="adm-muted">The client uploaded these to use in the film.</p>
    <ul className="adm-files">{files.map(f => <li key={f.id}>
      <span>{f.title} · {details(f)}{f.note ? <><br /><small>“{f.note}”</small></> : null}</span>
      <span>
        <button type="button" aria-label={`Download ${f.title}`} onClick={() => void download(f, setErr)}><Download size={14} /></button>
        <button type="button" aria-label={`Remove ${f.title}`} onClick={() => { if (window.confirm(`Remove "${f.title}"? The client loses it too.`)) void removeFile(f).then(load).catch(e => setErr(errorText(e))) }}><Trash2 size={14} /></button>
      </span>
    </li>)}</ul>
    {err && <div className="adm-msg-error">{err}</div>}
  </div>
}
