// Choose a shorter part of a video before it is uploaded as a sample.
import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { clockLength } from '../videoLength'

export type Trim = { start: number; length: number } | null

const PRESETS = [10, 15, 20, 30, 45, 60]

export default function TrimPanel({ file, duration, trim, onChange }: { file: File; duration: number; trim: Trim; onChange: (t: Trim) => void }) {
  const [url, setUrl] = useState('')
  const [playing, setPlaying] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u) }, [file])

  const full = Math.floor(duration * 10) / 10
  const start = trim?.start ?? 0
  const length = trim?.length ?? full
  const end = Math.min(full, start + length)
  const set = (s: number, l: number) => {
    const len = Math.max(1, Math.min(full, Math.round(l)))
    const st = Math.max(0, Math.min(full - len, Math.round(s * 10) / 10))
    onChange(len >= full - 0.05 ? null : { start: st, length: len })
  }

  // Keep the preview inside the chosen part.
  useEffect(() => {
    const v = video.current
    if (!v) return
    const tick = () => { if (v.currentTime >= end) { v.pause(); v.currentTime = start; setPlaying(false) } }
    v.addEventListener('timeupdate', tick)
    return () => v.removeEventListener('timeupdate', tick)
  }, [start, end])
  useEffect(() => { const v = video.current; if (v && !playing) v.currentTime = start }, [start, playing])

  const toggle = () => {
    const v = video.current
    if (!v) return
    if (playing) { v.pause(); setPlaying(false); return }
    if (v.currentTime < start || v.currentTime >= end) v.currentTime = start
    void v.play(); setPlaying(true)
  }

  return <div className="trim">
    <div className="trim-head"><strong>Trim the video</strong><span className="adm-muted">Full length {clockLength(full)}. Keep it all, or pick a shorter part.</span></div>
    <div className="trim-body">
      <div className="trim-preview">
        {url && <video ref={video} src={url} muted playsInline preload="metadata" onPause={() => setPlaying(false)} />}
        <button type="button" className="trim-play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play the chosen part'}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
      </div>
      <div className="trim-controls">
        <div className="trim-presets" role="group" aria-label="Length">
          <button type="button" className={!trim ? 'on' : ''} onClick={() => onChange(null)}>Full</button>
          {PRESETS.filter(p => p < full).map(p => <button key={p} type="button" className={trim && Math.round(trim.length) === p ? 'on' : ''} onClick={() => set(Math.min(start, full - p), p)}>{p}s</button>)}
        </div>
        <label className="adm-field"><span>Length: {Math.round(length)} sec</span>
          <input type="range" min={1} max={Math.max(1, Math.floor(full))} step={1} value={Math.round(length)} onChange={e => set(start, Number(e.target.value))} />
        </label>
        <label className="adm-field"><span>Starts at {clockLength(start)}</span>
          <input type="range" min={0} max={Math.max(0, full - length)} step={0.1} value={start} disabled={!trim} onChange={e => set(Number(e.target.value), length)} />
        </label>
        <p className="adm-muted trim-note">{trim ? `Keeps ${clockLength(start)} to ${clockLength(end)}. The cut lands on the nearest scene frame, so it can be a second off.` : 'The whole video will be uploaded.'}</p>
      </div>
    </div>
  </div>
}
