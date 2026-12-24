// src/settings.ts
// One place for IQ Create prices, turnaround and the quote formula.
// Live values come from public.iq_create_settings (edited in /admin). The defaults below are only a fallback.
import { useEffect, useState } from 'react'
import { supabase } from './lib'

export type Settings = {
  block_minutes: number
  block_price_naira: number
  billing_mode: 'per_minute' | 'whole_blocks'
  min_billable_minutes: number
  script_writing_price_per_block_naira: number | null
  words_per_minute: number
  pages_per_minute: number
  turnaround_base_days: number
  turnaround_days_per_block: number // older setting, no longer used for delivery
  min_order_minutes: number
  turnaround_base_minutes: number
  turnaround_step_minutes: number
  turnaround_days_per_step: number
  price_ladder: Pair[] // [minutes, naira] points of the one-off price for total length
  extra_per_minute_naira: number // after the last ladder point
  writing_percent: number | null // script writing, as a percent of the production price; null = quote after review
  writing_min_naira: number
  rush_minutes_per_day: number // fastest pace we accept: about this many minutes a day
  rush_rate: number // 0.4: half the standard time costs 40% more
  lead_discounts: Pair[] // [days after payment, percent off]
  volume_discounts: Pair[] // [total minutes, extra percent off]
  max_discount_percent: number
  max_lead_days: number
  plans_enabled: boolean
  max_monthly_minutes: number
  revisions_included: number
  approx_ngn_per_gbp: number
  approx_ngn_per_usd: number
  adaptation_notice: string
  // Effort: duration sets the price, then these add to it.
  cast_included: number // main characters included before each one adds cast_price_naira
  cast_price_naira: number // per main character needing a character sheet
  styled_scenes_included: number
  styled_scene_price_naira: number // per scene where people are styled
  locations_included: number
  location_price_naira: number // per location that needs styling
  thumbnail_price_naira: number // per thumbnail beyond the free ones
  free_thumbnail_every_naira: number // one free thumbnail for every this much of the job's total
}

export type Pair = [number, number]
export type PlanDiscount = { id?: string; months: number; min_monthly_minutes: number; discount_percent: number; is_active: boolean }
export type Sample = { id?: string; title: string; category: string; description: string; video_url: string; poster_url: string | null; video_path: string | null; poster_path: string | null; aspect_ratio: string; sort_order: number; is_active: boolean; duration_seconds?: number | null }

export const defaultSettings: Settings = {
  block_minutes: 15,
  block_price_naira: 50000,
  billing_mode: 'per_minute',
  min_billable_minutes: 3,
  script_writing_price_per_block_naira: 25000,
  words_per_minute: 170,
  pages_per_minute: 1,
  turnaround_base_days: 3,
  turnaround_days_per_block: 5,
  min_order_minutes: 0.5,
  turnaround_base_minutes: 15,
  turnaround_step_minutes: 5,
  turnaround_days_per_step: 1,
  price_ladder: [[0.5, 10000], [1, 14000], [2, 15000], [3, 25000], [5, 40000], [10, 80000], [15, 100000]],
  extra_per_minute_naira: 4000,
  writing_percent: 25,
  writing_min_naira: 5000,
  rush_minutes_per_day: 10,
  rush_rate: 0.4,
  lead_discounts: [[7, 0], [14, 8], [30, 20], [60, 35], [90, 50]],
  volume_discounts: [[30, 3], [60, 5], [120, 8]],
  max_discount_percent: 55,
  max_lead_days: 180,
  plans_enabled: false,
  max_monthly_minutes: 600,
  revisions_included: 1,
  approx_ngn_per_gbp: 1860,
  approx_ngn_per_usd: 1400,
  cast_included: 2,
  cast_price_naira: 3000,
  styled_scenes_included: 4,
  styled_scene_price_naira: 1000,
  locations_included: 2,
  location_price_naira: 2000,
  thumbnail_price_naira: 1000,
  free_thumbnail_every_naira: 70000,
  adaptation_notice: "We may adapt parts of your script for continuity, or where AI can't produce a scene well. If we do, we'll tell you what changed, so the finished film may not match your script word for word.",
}

export const defaultDiscounts: PlanDiscount[] = [
  { months: 1, min_monthly_minutes: 15, discount_percent: 5, is_active: true },
  { months: 1, min_monthly_minutes: 30, discount_percent: 8, is_active: true },
  { months: 1, min_monthly_minutes: 60, discount_percent: 12, is_active: true },
  { months: 1, min_monthly_minutes: 120, discount_percent: 15, is_active: true },
  { months: 3, min_monthly_minutes: 15, discount_percent: 10, is_active: true },
  { months: 3, min_monthly_minutes: 30, discount_percent: 13, is_active: true },
  { months: 3, min_monthly_minutes: 60, discount_percent: 17, is_active: true },
  { months: 3, min_monthly_minutes: 120, discount_percent: 20, is_active: true },
  { months: 6, min_monthly_minutes: 15, discount_percent: 15, is_active: true },
  { months: 6, min_monthly_minutes: 30, discount_percent: 18, is_active: true },
  { months: 6, min_monthly_minutes: 60, discount_percent: 22, is_active: true },
  { months: 6, min_monthly_minutes: 120, discount_percent: 25, is_active: true },
]

/** Reads a list of [a, b] number pairs, sorted by a. */
function pairs(v: unknown, fallback: Pair[]): Pair[] {
  if (!Array.isArray(v)) return fallback
  const out = v.filter(x => Array.isArray(x) && x.length === 2 && x.every(n => Number.isFinite(Number(n)))).map(x => [Number(x[0]), Number(x[1])] as Pair)
  return out.length ? out.sort((a, b) => a[0] - b[0]) : fallback
}
const num = (v: unknown, fallback: number) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? fallback : Number(v))

export function toSettings(row: Record<string, unknown>): Settings {
  const d = defaultSettings
  return {
    block_minutes: num(row.block_minutes, d.block_minutes),
    block_price_naira: num(row.block_price_naira, d.block_price_naira),
    billing_mode: row.billing_mode === 'whole_blocks' ? 'whole_blocks' : 'per_minute',
    min_billable_minutes: num(row.min_billable_minutes, d.min_billable_minutes),
    script_writing_price_per_block_naira: row.script_writing_price_per_block_naira === null || row.script_writing_price_per_block_naira === undefined ? null : Number(row.script_writing_price_per_block_naira),
    words_per_minute: num(row.words_per_minute, d.words_per_minute),
    pages_per_minute: num(row.pages_per_minute, d.pages_per_minute),
    turnaround_base_days: num(row.turnaround_base_days, d.turnaround_base_days),
    turnaround_days_per_block: num(row.turnaround_days_per_block, d.turnaround_days_per_block),
    min_order_minutes: num(row.min_order_minutes, d.min_order_minutes),
    turnaround_base_minutes: num(row.turnaround_base_minutes, d.turnaround_base_minutes),
    turnaround_step_minutes: Math.max(1, num(row.turnaround_step_minutes, d.turnaround_step_minutes)),
    turnaround_days_per_step: num(row.turnaround_days_per_step, d.turnaround_days_per_step),
    price_ladder: pairs(row.price_ladder, d.price_ladder),
    extra_per_minute_naira: num(row.extra_per_minute_naira, d.extra_per_minute_naira),
    writing_percent: row.writing_percent === null ? null : num(row.writing_percent, d.writing_percent ?? 25),
    writing_min_naira: num(row.writing_min_naira, d.writing_min_naira),
    rush_minutes_per_day: Math.max(0.5, num(row.rush_minutes_per_day, d.rush_minutes_per_day)),
    rush_rate: num(row.rush_rate, d.rush_rate),
    lead_discounts: pairs(row.lead_discounts, d.lead_discounts),
    volume_discounts: pairs(row.volume_discounts, d.volume_discounts),
    max_discount_percent: num(row.max_discount_percent, d.max_discount_percent),
    max_lead_days: num(row.max_lead_days, d.max_lead_days),
    plans_enabled: Boolean(row.plans_enabled),
    max_monthly_minutes: num(row.max_monthly_minutes, d.max_monthly_minutes),
    revisions_included: num(row.revisions_included, d.revisions_included),
    approx_ngn_per_gbp: num(row.approx_ngn_per_gbp, d.approx_ngn_per_gbp),
    approx_ngn_per_usd: num(row.approx_ngn_per_usd, d.approx_ngn_per_usd),
    adaptation_notice: typeof row.adaptation_notice === 'string' && row.adaptation_notice ? row.adaptation_notice : d.adaptation_notice,
    cast_included: num(row.cast_included, d.cast_included),
    cast_price_naira: num(row.cast_price_naira, d.cast_price_naira),
    styled_scenes_included: num(row.styled_scenes_included, d.styled_scenes_included),
    styled_scene_price_naira: num(row.styled_scene_price_naira, d.styled_scene_price_naira),
    locations_included: num(row.locations_included, d.locations_included),
    location_price_naira: num(row.location_price_naira, d.location_price_naira),
    thumbnail_price_naira: num(row.thumbnail_price_naira, d.thumbnail_price_naira),
    free_thumbnail_every_naira: Math.max(1, num(row.free_thumbnail_every_naira, d.free_thumbnail_every_naira)),
  }
}

export type SiteConfig = { settings: Settings; discounts: PlanDiscount[]; samples: Sample[] }

export async function fetchConfig(): Promise<SiteConfig> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const [s, d, sm] = await Promise.all([
    supabase.from('iq_create_settings').select('*').eq('id', true).single(),
    supabase.from('iq_create_plan_discounts').select('*').order('months').order('min_monthly_minutes'),
    supabase.from('iq_create_samples').select('*').order('sort_order'),
  ])
  if (s.error) throw s.error
  return {
    settings: toSettings(s.data),
    discounts: (d.data ?? []).map(r => ({ id: r.id, months: Number(r.months), min_monthly_minutes: Number(r.min_monthly_minutes), discount_percent: Number(r.discount_percent), is_active: Boolean(r.is_active) })),
    samples: (sm.data ?? []).map(r => ({ id: r.id, title: r.title, category: r.category ?? '', description: r.description ?? '', video_url: r.video_url, poster_url: r.poster_url, video_path: r.video_path ?? null, poster_path: r.poster_path ?? null, aspect_ratio: r.aspect_ratio ?? '16:9', sort_order: Number(r.sort_order), is_active: Boolean(r.is_active) })),
  }
}

let cache: SiteConfig | null = null

/** Public site config. Falls back to the defaults so prices always show. */
export function useConfig() {
  const [state, setState] = useState<{ config: SiteConfig; ready: boolean }>({
    config: cache ?? { settings: defaultSettings, discounts: defaultDiscounts, samples: [] },
    ready: Boolean(cache),
  })
  useEffect(() => {
    if (cache) return
    let alive = true
    fetchConfig()
      .catch(() => ({ settings: defaultSettings, discounts: defaultDiscounts, samples: [] }))
      .then(config => { cache = config; if (alive) setState({ config, ready: true }) })
    return () => { alive = false }
  }, [])
  return state
}
export const clearConfigCache = () => { cache = null }

// ---------------------------------------------------------------------------
// Length estimate
// ---------------------------------------------------------------------------
export const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0)

export function estimateMinutes(input: { targetMinutes?: number | null; scriptText?: string; pages?: number | null }, s: Settings): number {
  if (input.targetMinutes && input.targetMinutes > 0) return input.targetMinutes
  const half = (m: number) => Math.max(0.5, Math.round(m * 2) / 2)
  if (input.pages && input.pages > 0) return half(input.pages / s.pages_per_minute)
  const words = countWords(input.scriptText ?? '')
  return words ? half(words / s.words_per_minute) : 0
}

// ---------------------------------------------------------------------------
// Quote formula (the admin preview and the website use the same code)
// ---------------------------------------------------------------------------
// One price system for everything. A one-off film is just an order with one video.
//
// 1. Base price: read off the price ladder for the TOTAL minutes of the order (straight lines between
//    the points; past the last point each extra minute costs extra_per_minute_naira). Writing a script
//    from an idea adds writing_percent of that, at least writing_min_naira.
// 2. Each video carries its share of that price, by its minutes, and its own delivery day.
//    Standard time for a video = the delivery rule applied to all minutes due by that day
//    (3 days up to 15 minutes, then 1 day per extra 5 minutes).
//    - Sooner than standard is a rush: +rush_rate x (standard / chosen - 1). The fastest allowed is
//      about rush_minutes_per_day, never under 1 day.
//    - Later earns the lead-time discount for that day, less what the standard day would earn
//      (straight lines between the points), plus the
//      volume discount for the order's total minutes. Discounts never pass max_discount_percent.
// 3. The total rounds to the nearest N100. A longer order never costs less than a shorter one.
const round100 = (n: number) => Math.round(n / 100) * 100

function along(points: Pair[], x: number): number {
  if (!points.length) return 0
  if (x <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1], [x2, y2] = points[i]
    if (x <= x2) return y1 + (y2 - y1) * (x - x1) / (x2 - x1 || 1)
  }
  return points[points.length - 1][1]
}

/** One-off production price for this many total minutes. */
export function basePrice(minutes: number, s: Settings) {
  const ladder = s.price_ladder
  const last = ladder[ladder.length - 1]
  const m = Math.max(minutes, s.min_order_minutes)
  return round100(m <= last[0] ? along(ladder, m) : last[1] + (m - last[0]) * s.extra_per_minute_naira)
}
export function writingPrice(minutes: number, s: Settings): number | null {
  if (s.writing_percent === null) return null
  return round100(Math.max(s.writing_min_naira, basePrice(minutes, s) * s.writing_percent / 100))
}
/** The smallest charge for any order. */
export const minimumCharge = (s: Settings) => basePrice(s.min_order_minutes, s)

// Delivery: turnaround_base_days covers up to turnaround_base_minutes; every extra
// turnaround_step_minutes, or part of it, adds turnaround_days_per_step.
export function deliveryDays(minutes: number, s: Settings) {
  const extra = Math.max(0, minutes - s.turnaround_base_minutes)
  return s.turnaround_base_days + Math.ceil(extra / s.turnaround_step_minutes - 1e-9) * s.turnaround_days_per_step
}
export const fastestDays = (minutes: number, s: Settings) => Math.min(deliveryDays(minutes, s), Math.max(1, Math.ceil(minutes / s.rush_minutes_per_day - 1e-9)))
const leadDiscount = (days: number, s: Settings) => Math.max(0, along(s.lead_discounts, days))
const volumeDiscount = (minutes: number, s: Settings) => s.volume_discounts.filter(([m]) => minutes >= m).reduce((best, [, p]) => Math.max(best, p), 0)

export type VideoPlan = { minutes: number; days: number }
export type VideoQuote = VideoPlan & { standardDays: number; fastestDays: number; percent: number; price: number } // percent: + rush, - discount
/** What the script needs beyond its length: counts set by the team (or estimated from the script), and the thumbnail box. */
export type Extras = { cast: number; scenes: number; locations: number; thumbnails: boolean }
export type EffortLine = { label: string; count: number; included: number; charged: number; price: number }
export type ThumbnailQuote = { count: number; free: number; charged: number; price: number }
export type Quote = {
  minutes: number
  production: number // base production price, before timing
  writing: number | null // null = writing fee set after review
  effort: number // characters, styled scenes and locations, before timing
  effortLines: EffortLine[]
  standard: number // production + writing + effort at standard delivery
  thumbnails: ThumbnailQuote | null // null = no thumbnails asked for
  job: number // the order after timing, before any thumbnail charge
  total: number // job + thumbnail charge
  days: number // last delivery day
  videos: VideoQuote[]
  // older names, still read by some screens
  billableMinutes: number
  discountPercent: number
  perMonth: number | null
  months: number
}

const whole = (n: unknown) => Math.max(0, Math.round(Number(n) || 0))

/** Characters, styled scenes and locations beyond those included. Each adds its own price. */
export function effortLines(extras: Extras | null | undefined, s: Settings): EffortLine[] {
  if (!extras) return []
  const line = (label: string, count: number, included: number, each: number): EffortLine => {
    const c = whole(count), inc = whole(included)
    const charged = Math.max(0, c - inc)
    return { label, count: c, included: inc, charged, price: charged * Math.max(0, each) }
  }
  return [
    line('Main characters', extras.cast, s.cast_included, s.cast_price_naira),
    line('Scenes with styled people', extras.scenes, s.styled_scenes_included, s.styled_scene_price_naira),
    line('Locations', extras.locations, s.locations_included, s.location_price_naira),
  ]
}

/** One thumbnail per video. One is free for every free_thumbnail_every_naira of the job's total; the rest cost thumbnail_price_naira each. */
export function thumbnailQuote(videoCount: number, jobTotal: number, s: Settings): ThumbnailQuote {
  const count = Math.max(1, whole(videoCount))
  const free = Math.min(count, Math.floor(Math.max(0, jobTotal) / Math.max(1, s.free_thumbnail_every_naira)))
  const charged = count - free
  return { count, free, charged, price: charged * Math.max(0, s.thumbnail_price_naira) }
}

/** Project kinds that can have a thumbnail. */
export const thumbnailKinds = ['film', 'series']
export const canHaveThumbnail = (kind: string | null | undefined) => thumbnailKinds.includes(kind ?? 'film')

/** Price an order of one or more videos, each with its own delivery day (days after payment). */
export function quoteOrder(opts: { videos: VideoPlan[]; source: 'client_script' | 'idea'; extras?: Extras | null }, config: Pick<SiteConfig, 'settings'>): Quote {
  const s = config.settings
  const videos = opts.videos.map(v => ({ minutes: Math.max(s.min_order_minutes, Number(v.minutes) || 0), days: Math.round(Number(v.days) || 0) }))
  const minutes = videos.reduce((t, v) => t + v.minutes, 0)
  const production = basePrice(minutes, s)
  const writing = opts.source === 'idea' ? writingPrice(minutes, s) : 0
  const lines = effortLines(opts.extras, s)
  const effort = lines.reduce((t, l) => t + l.price, 0)
  const standard = production + (writing ?? 0) + effort
  const volume = volumeDiscount(minutes, s)
  // Minutes due by each day decide how much time is fair for that day.
  const order = videos.map((v, i) => ({ ...v, i })).sort((a, b) => a.days - b.days)
  const out: VideoQuote[] = new Array(videos.length)
  let cum = 0
  for (let k = 0; k < order.length; k++) {
    const v = order[k]
    const sameDay = order.filter(o => o.days === v.days).reduce((t, o) => t + o.minutes, 0)
    if (k === 0 || order[k - 1].days !== v.days) cum += sameDay
    const std = deliveryDays(cum, s)
    const fast = fastestDays(cum, s)
    const days = Math.min(s.max_lead_days, Math.max(fast, v.days || std))
    let percent: number
    if (days < std) percent = Math.round(s.rush_rate * (std / days - 1) * 1000) / 10 - volume
    // Only the time beyond what this video needs anyway earns the lead-time discount.
    else percent = -Math.min(s.max_discount_percent, Math.round((Math.max(0, leadDiscount(days, s) - leadDiscount(std, s)) + volume) * 10) / 10)
    const share = minutes ? standard * v.minutes / minutes : 0
    out[v.i] = { minutes: v.minutes, days, standardDays: std, fastestDays: fast, percent, price: share * (1 + percent / 100) }
  }
  const job = round100(out.reduce((t, v) => t + v.price, 0))
  const thumbnails = opts.extras?.thumbnails ? thumbnailQuote(videos.length, job, s) : null
  const total = job + (thumbnails?.price ?? 0)
  return {
    minutes, production, writing, effort, effortLines: lines, standard, thumbnails, job, total,
    days: Math.max(0, ...out.map(v => v.days)),
    videos: out.map(v => ({ ...v, price: round100(v.price) })),
    billableMinutes: minutes,
    discountPercent: standard ? Math.round((1 - job / standard) * 100) : 0,
    perMonth: null,
    months: 1,
  }
}

/** Standard delivery for every video due at the same time, or spread evenly up to `lastDay`. */
export function planVideos(totalMinutes: number, count: number, lastDay: number | null, spread: boolean, s: Settings): VideoPlan[] {
  const n = Math.max(1, Math.round(count))
  const each = Math.max(s.min_order_minutes, Math.round(totalMinutes / n * 2) / 2)
  const std = deliveryDays(each * n, s)
  const end = lastDay ?? std
  return Array.from({ length: n }, (_, i) => ({
    minutes: i === n - 1 ? Math.max(s.min_order_minutes, Math.round((totalMinutes - each * (n - 1)) * 2) / 2) : each,
    days: spread && n > 1 ? Math.max(1, Math.round(end * (i + 1) / n)) : end,
  }))
}

/** Simple quote: one video, standard delivery unless days are given. */
export function calculateQuote(opts: { minutes: number; source: 'client_script' | 'idea'; days?: number; months?: number; plan?: boolean; extras?: Extras | null }, config: Pick<SiteConfig, 'settings' | 'discounts'>): Quote {
  const m = Math.max(0, opts.minutes)
  return quoteOrder({ videos: [{ minutes: m, days: opts.days ?? deliveryDays(m, config.settings) }], source: opts.source, extras: opts.extras }, config)
}

// ---------------------------------------------------------------------------
// Script analysis: a first count of main characters, scenes and locations.
// The team checks and corrects these before sending the quote.
// ---------------------------------------------------------------------------
export type ScriptCounts = { cast: number; scenes: number; locations: number; found: { cast: boolean; scenes: boolean; locations: boolean } }

const headingRe = /^\s*(?:\d+[.)]?\s*)?(INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\/E|INT|EXT)[.\s:-]+(.*)$/i
const sceneWordRe = /^\s*scene\s*\d+\b[\s.:-]*(.*)$/i
const transitionRe = /^(FADE|CUT|DISSOLVE|SMASH|MATCH|WIPE|TITLE|THE END|END|CONTINUED|MONTAGE|INTERCUT|BACK TO|LATER|FLASHBACK|SUPER|INSERT)\b/
const notNames = new Set(['INT', 'EXT', 'DAY', 'NIGHT', 'SCENE', 'ACT', 'NARRATOR', 'VOICE', 'V.O', 'O.S', 'ALL', 'EVERYONE', 'CROWD', 'TOGETHER', 'MORNING', 'EVENING'])

function placeOf(rest: string) {
  return rest.replace(/\s+[-–—]+\s*(DAY|NIGHT|MORNING|EVENING|AFTERNOON|DAWN|DUSK|LATER|CONTINUOUS|SAME TIME|MOMENTS LATER)\b.*$/i, '')
    .replace(/\s*\(.*?\)\s*/g, ' ').replace(/[.:\s-]+$/, '').trim().toUpperCase()
}

/** Reads a pasted script. Works best with screenplay layout (INT./EXT. headings, character names above dialogue) or "Name: line" layout. */
export function analyseScript(text: string, minutes: number): ScriptCounts {
  const lines = (text ?? '').replace(/\r/g, '').split('\n')
  let scenes = 0
  const places = new Set<string>()
  const speakers = new Map<string, number>()
  const speak = (raw: string) => {
    const name = raw.replace(/\s*\(.*?\)\s*/g, ' ').replace(/[^A-Za-z .'-]/g, '').replace(/\s+/g, ' ').trim().toUpperCase()
    if (name.length < 2 || name.length > 28 || notNames.has(name) || name.split(' ').length > 3) return
    speakers.set(name, (speakers.get(name) ?? 0) + 1)
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    const h = line.match(headingRe) || line.match(sceneWordRe)
    if (h) { scenes++; const place = placeOf(h[h.length - 1] ?? ''); if (place) places.add(place); continue }
    // NAME: line of dialogue
    const colon = line.match(/^([A-Za-z][A-Za-z .'-]{1,27}?)\s*(\(.*?\))?\s*:\s*\S/)
    if (colon && !transitionRe.test(colon[1].toUpperCase())) { speak(colon[1]); continue }
    // Screenplay cue: a short line in capitals, with dialogue on the next line.
    const next = (lines[i + 1] ?? '').trim()
    if (next && /^[A-Z][A-Z .'-]{1,27}(\s*\(.*?\))?$/.test(line) && !transitionRe.test(line)) speak(line)
  }
  const named = [...speakers.values()]
  const main = named.filter(n => n >= 2).length || Math.min(named.length, 2)
  const m = Math.max(0.5, minutes || 0)
  const estScenes = Math.max(1, Math.round(m))
  return {
    cast: main || 2,
    scenes: scenes || estScenes,
    locations: places.size || Math.max(1, Math.ceil((scenes || estScenes) / 3)),
    found: { cast: main > 0, scenes: scenes > 0, locations: places.size > 0 },
  }
}

/** Day choices for the urgency slider: every day up to two weeks, then wider steps. */
export function dayOptions(minutes: number, s: Settings): number[] {
  const fast = fastestDays(minutes, s)
  const out: number[] = []
  for (let d = fast; d <= 14; d++) out.push(d)
  for (const d of [21, 30, 45, 60, 75, 90, 120, 150, 180]) if (d > fast && d <= s.max_lead_days) out.push(d)
  return [...new Set(out)].sort((a, b) => a - b)
}

/** "Rush +20%", "Standard", "20% off" */
export const timingLabel = (percent: number) => percent > 0.4 ? `Rush +${Math.round(percent)}%` : percent < -0.4 ? `${Math.round(-percent)}% off` : 'Standard'

/** The date a number of days from today, e.g. "Mon 5 Jan". */
export const dayDate = (days: number) => new Date(Date.now() + days * 86400000).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

// ---------------------------------------------------------------------------
// Money formatting
// ---------------------------------------------------------------------------
export const naira = (n: number) => `₦${Math.round(n).toLocaleString('en-NG')}`

/** "≈ £27 · $36" from a naira amount, using the approximate rates in settings. */
export function approxForeign(n: number, s: Settings) {
  const gbp = n / s.approx_ngn_per_gbp
  const usd = n / s.approx_ngn_per_usd
  const fmt = (v: number) => (v >= 100 ? Math.round(v).toLocaleString('en-GB') : v.toFixed(0))
  return `≈ £${fmt(gbp)} · $${fmt(usd)}`
}

export const minutesLabel = (m: number) => m < 1 ? `${Math.round(m * 60)} sec` : `${Number.isInteger(m) ? m : m.toFixed(1)} min`

/** "30 seconds", "1 minute", "2.5 minutes" for sentences. */
export const lengthWords = (m: number) => m < 1 ? `${Math.round(m * 60)} seconds` : `${Number.isInteger(m) ? m : m.toFixed(1)} ${m === 1 ? 'minute' : 'minutes'}`
