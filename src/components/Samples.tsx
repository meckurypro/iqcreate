// src/components/Samples.tsx
// Sample film cards and a player that fits any aspect ratio (16:9, 9:16, 1:1, 4:5, 2.39:1 ...).
import { useEffect, useRef, useState } from 'react'
import { clockLength } from '../videoLength'
import { Play, X } from 'lucide-react'
import type { Sample } from '../settings'
import { delay } from '../motion'

export function ratioOf(aspect: string) {
  const [w, h] = aspect.split(':').map(Number)
  return w > 0 && h > 0 ? w / h : 16 / 9
}

/** Turns YouTube, Vimeo and Google Drive links into embeddable players. Anything else plays as a video file. */
export function embedUrl(url: string): string | null {
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\.|^m\./, '')
    if (host === 'youtu.be') return `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}?autoplay=1&rel=0`
    if (host === 'youtube.com') {
      const id = u.searchParams.get('v') || u.pathname.match(/^\/(shorts|embed|live)\/([^/?]+)/)?.[2]
      if (id) return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`
    }
    if (host === 'vimeo.com') { const id = u.pathname.split('/').filter(Boolean)[0]; if (/^\d+$/.test(id ?? '')) return `https://player.vimeo.com/video/${id}?autoplay=1` }
    if (host === 'drive.google.com') { const id = u.pathname.match(/\/file\/d\/([^/]+)/)?.[1]; if (id) return `https://drive.google.com/file/d/${id}/preview` }
  } catch { /* not a URL */ }
  return null
}

function youtubeThumb(url: string) {
  const e = embedUrl(url)
  const id = e?.match(/youtube-nocookie\.com\/embed\/([^?]+)/)?.[1]
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null
}

export function SampleCard({ sample, onOpen, i = 0 }: { sample: Sample; onOpen: () => void; i?: number }) {
  const poster = sample.poster_url || youtubeThumb(sample.video_url)
  const isFile = !embedUrl(sample.video_url)
  const r = ratioOf(sample.aspect_ratio)
  return <button type="button" className="sample-card" onClick={onOpen} data-reveal style={delay(i * 70)} aria-label={`Play ${sample.title}`}>
    <div className="sample-thumb">
      {poster && <div className="sample-bg" style={{ backgroundImage: `url(${poster})` }} />}
      <div className="sample-inner" style={{ aspectRatio: String(r), [r >= 1.6 ? 'width' : 'height']: '100%' }}>
        {poster ? <img src={poster} alt="" loading="lazy" /> : isFile ? <video src={`${sample.video_url}#t=0.5`} preload="metadata" muted playsInline /> : <div className="sample-blank" />}
      </div>
      <span className="sample-play"><Play size={18} fill="currentColor" /></span>
      <span className="sample-ratio">{sample.aspect_ratio}</span>
      {sample.duration_seconds != null && <span className="sample-len">{clockLength(Number(sample.duration_seconds))}</span>}
    </div>
    <strong>{sample.title}</strong>
    {(sample.category || sample.description) && <small>{[sample.category, sample.description].filter(Boolean).join(' · ')}</small>}
  </button>
}

export function SamplePlayer({ sample, onClose }: { sample: Sample; onClose: () => void }) {
  const r = ratioOf(sample.aspect_ratio)
  const embed = embedUrl(sample.video_url)
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])
  return <div className="player-backdrop" role="dialog" aria-modal="true" aria-label={sample.title} onClick={onClose}>
    <div className="player-box" onClick={e => e.stopPropagation()}>
      <div className="player-head">
        <div><strong>{sample.title}</strong>{sample.category && <small>{sample.category}</small>}</div>
        <button ref={closeRef} type="button" className="player-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
      </div>
      <div className="player-frame" style={{ aspectRatio: String(r), width: `min(92vw, ${(78 * r).toFixed(2)}vh, 1200px)` }}>
        {embed
          ? <iframe src={embed} title={sample.title} allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen />
          : <video src={sample.video_url} poster={sample.poster_url ?? undefined} controls autoPlay playsInline />}
      </div>
      {sample.description && <p className="player-desc">{sample.description}</p>}
    </div>
  </div>
}

/** A grid of sample cards with the player built in. */
export function SampleGallery({ samples }: { samples: Sample[] }) {
  const [open, setOpen] = useState<Sample | null>(null)
  return <>
    <div className="sample-grid">{samples.map((x, i) => <SampleCard key={x.id ?? `${x.title}-${i}`} sample={x} i={i} onOpen={() => setOpen(x)} />)}</div>
    {open && <SamplePlayer sample={open} onClose={() => setOpen(null)} />}
  </>
}
