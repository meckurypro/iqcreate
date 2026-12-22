// Reads how long a video runs, in the browser, without uploading anything.

const MEDIA = /\.(mp4|mov|m4v|webm|mkv|avi|mp3|wav|m4a|aac|ogg|oga|flac|opus)$/i

/** Seconds a video or audio file (or its address) runs for, or null if the browser can't tell. */
export function videoDuration(source: File | string, timeoutMs = 20000): Promise<number | null> {
  if (typeof source !== 'string' && !/^(video|audio)\//.test(source.type) && !MEDIA.test(source.name)) return Promise.resolve(null)
  return new Promise(resolve => {
    const url = typeof source === 'string' ? source : URL.createObjectURL(source)
    const v = document.createElement('video')
    let settled = false
    const done = (sec: number | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (typeof source !== 'string') URL.revokeObjectURL(url)
      v.removeAttribute('src'); v.load()
      resolve(sec !== null && Number.isFinite(sec) && sec > 0 ? Math.round(sec * 100) / 100 : null)
    }
    const timer = setTimeout(() => done(null), timeoutMs)
    v.preload = 'metadata'; v.muted = true
    v.onloadedmetadata = () => {
      if (Number.isFinite(v.duration)) return done(v.duration)
      // Some files only report their length after a seek to the end.
      v.ondurationchange = () => { if (Number.isFinite(v.duration)) done(v.duration) }
      v.currentTime = 1e9
    }
    v.onerror = () => done(null)
    v.src = url
  })
}

/** 75 becomes "1:15", 3725 becomes "1:02:05". */
export function clockLength(sec: number) {
  const s = Math.round(sec)
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}

/** Plain words for a running time, such as "12 min 30 sec". */
export function wordsLength(sec: number) {
  const s = Math.round(sec)
  const m = Math.floor(s / 60), r = s % 60
  if (!m) return `${r} sec`
  return r ? `${m} min ${r} sec` : `${m} min`
}

export type Timed = { duration_seconds?: number | string | null; external_url?: string | null; file_path?: string | null }

/** Adds up the known lengths and counts the files whose length isn't known. */
export function filmTotals(files: Timed[]) {
  let seconds = 0, known = 0, unknown = 0
  for (const f of files) {
    const d = f.duration_seconds === null || f.duration_seconds === undefined ? null : Number(f.duration_seconds)
    if (d !== null && Number.isFinite(d)) { seconds += d; known++ } else unknown++
  }
  return { seconds, known, unknown }
}

/** One line comparing the delivered running time with the quoted minutes. */
export function quoteCompare(seconds: number, quotedMinutes: number | null | undefined) {
  if (!quotedMinutes || quotedMinutes <= 0) return ''
  const diff = seconds - quotedMinutes * 60
  if (Math.abs(diff) < 15) return `That matches the ${quotedMinutes} min quoted.`
  return diff > 0 ? `That's ${wordsLength(diff)} more than the ${quotedMinutes} min quoted.` : `That's ${wordsLength(-diff)} less than the ${quotedMinutes} min quoted.`
}
