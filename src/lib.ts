// src/lib.ts
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

// IQ Create client accounts must live in IQ Create's own Supabase project, not the shared
// Meckury AI one, so the site refuses to connect to Meckury AI's project.
const MECKURY_PROJECT_REF = 'kojagsoimsjbspvsmnmv'
const usable = Boolean(supabaseUrl && supabaseAnonKey && !supabaseUrl.includes(MECKURY_PROJECT_REF))

export const supabase = usable ? createClient(supabaseUrl!, supabaseAnonKey!) : null

/** Starts Google sign-in. Returns an error message, or '' when the browser is on its way to Google. */
export async function signInWithGoogle(next: string) {
  if (!supabase) return 'Accounts are not switched on for this site yet.'
  try {
    const r = await fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: supabaseAnonKey! } })
    const settings = await r.json() as { external?: Record<string, boolean> }
    if (r.ok && settings.external && !settings.external.google) return 'Google sign-in isn’t switched on yet. Please use your email and a password for now.'
  } catch { /* If the check fails, try anyway. */ }
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}${next}` } })
  return error ? error.message : ''
}

export const whatsappNumber = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) || '2348162465247'
export const whatsappLink = (message = 'Hello IQ Create. I have a question about a project.') =>
  `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`

export const errorText = (err: unknown, fallback = 'Something went wrong. Please try again.') =>
  err instanceof Error ? err.message : (err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : fallback)

export type ProjectStatus = 'in_review' | 'quoted' | 'paid' | 'in_production' | 'delivered' | 'cancelled'

export const statusLabel: Record<ProjectStatus, string> = {
  in_review: 'In review',
  quoted: 'Quote ready',
  paid: 'Paid',
  in_production: 'In production',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export type Project = {
  id: string
  client_id: string
  created_at: string
  title: string
  order_type: 'one_off' | 'plan'
  script_source: 'client_script' | 'idea'
  script_text: string
  script_file_path: string | null
  script_pages: number | null
  idea_summary: string
  target_minutes: number | null
  video_count: number
  aspect_ratio: string
  visual_style: string
  language: string
  voice_and_music: string
  extra_instructions: string
  plan_months: number | null
  monthly_minutes: number | null
  delivery_plan: { minutes: number; days: number }[] | null
  quote_plan: { minutes: number; days: number }[] | null
  team_plan: { minutes: number; days: number }[] | null
  team_quote_naira: number | null
  client_changed_plan: boolean
  estimate_minutes: number | null
  estimate_naira: number | null
  estimate_days: number | null
  quote_minutes: number | null
  quote_naira: number | null
  quote_days: number | null
  quote_note: string
  quoted_at: string | null
  status: ProjectStatus
  paid_at: string | null
  paid_amount_naira: number | null
  due_date: string | null
  project_kind: string
  wants_thumbnail: boolean
  cast_count: number | null
  styled_scene_count: number | null
  location_count: number | null
}

export const projectKinds = [
  { value: 'film', label: 'Film or short film' },
  { value: 'series', label: 'Series or skit episodes' },
  { value: 'music_video', label: 'Music video' },
  { value: 'advert', label: 'Advert or brand video' },
  { value: 'podcast', label: 'Podcast or talking video' },
  { value: 'other', label: 'Something else' },
]
export const kindLabel = (k: string | null | undefined) => projectKinds.find(x => x.value === k)?.label ?? 'Film or short film'

/** The extras a project is priced with. Empty counts are treated as none. */
export const projectExtras = (p: Pick<Project, 'cast_count' | 'styled_scene_count' | 'location_count' | 'wants_thumbnail' | 'project_kind'>) => ({
  cast: Number(p.cast_count ?? 0), scenes: Number(p.styled_scene_count ?? 0), locations: Number(p.location_count ?? 0),
  thumbnails: Boolean(p.wants_thumbnail) && ['film', 'series'].includes(p.project_kind ?? 'film'),
})

export type Deliverable = { id: string; project_id: string; created_at: string; title: string; file_path: string | null; external_url: string | null; size_bytes: number | null; duration_seconds: number | null; thumbnail_path?: string | null }

export const formatDate = (iso: string | null) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

/** Short-lived download link for a private file. */
export async function signedUrl(bucket: string, path: string, download = true) {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60, download ? { download: true } : undefined)
  if (error) throw error
  return data.signedUrl
}

/** Calls the Paystack Edge Function. */
export async function paystack(action: 'init' | 'verify', body: Record<string, unknown>) {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data, error } = await supabase.functions.invoke('iq-create-paystack', { body: { action, ...body } })
  if (error) {
    // Surface the function's own message when it sent one.
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      const payload = await ctx.json().catch(() => null)
      if (payload?.error) throw new Error(payload.error)
    }
    throw error
  }
  if (data?.error) throw new Error(data.error)
  return data
}
