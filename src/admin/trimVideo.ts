// Cuts a video file to a shorter clip in the browser, without re-encoding.
// The ffmpeg engine (about 30 MB) loads only the first time someone trims.
import type { FFmpeg } from '@ffmpeg/ffmpeg'

let engine: Promise<FFmpeg> | null = null

async function loadEngine() {
  const [{ FFmpeg }, core, wasm] = await Promise.all([
    import('@ffmpeg/ffmpeg'),
    import('@ffmpeg/core?url'),
    import('@ffmpeg/core/wasm?url'),
  ])
  const ff = new FFmpeg()
  await ff.load({ coreURL: core.default, wasmURL: wasm.default })
  return ff
}

/** Returns a new file holding `length` seconds of `file`, starting at `start`. */
export async function trimVideo(file: File, start: number, length: number, onProgress?: (part: number) => void): Promise<File> {
  engine ??= loadEngine().catch(e => { engine = null; throw e })
  const ff = await engine
  const ext = (file.name.match(/\.(mp4|m4v|mov|webm|mkv)$/i)?.[1] ?? 'mp4').toLowerCase()
  const outExt = ext === 'webm' || ext === 'mkv' ? ext : 'mp4'
  const input = `in.${ext}`, output = `out.${outExt}`
  const progress = ({ progress }: { progress: number }) => onProgress?.(Math.max(0, Math.min(1, progress)))
  ff.on('progress', progress)
  try {
    await ff.writeFile(input, new Uint8Array(await file.arrayBuffer()))
    const code = await ff.exec(['-ss', start.toFixed(2), '-i', input, '-t', length.toFixed(2), '-map', '0', '-c', 'copy', '-avoid_negative_ts', 'make_zero', ...(outExt === 'mp4' ? ['-movflags', '+faststart'] : []), output])
    if (code !== 0) throw new Error('The video could not be trimmed. Try another file, or upload it without trimming.')
    const data = await ff.readFile(output)
    const base = file.name.replace(/\.[^.]+$/, '')
    const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(data)
    return new File([bytes.slice().buffer as ArrayBuffer], `${base}-${Math.round(length)}s.${outExt}`, { type: outExt === 'webm' ? 'video/webm' : outExt === 'mkv' ? 'video/x-matroska' : 'video/mp4' })
  } finally {
    ff.off('progress', progress)
    await ff.deleteFile(input).catch(() => {})
    await ff.deleteFile(output).catch(() => {})
  }
}
