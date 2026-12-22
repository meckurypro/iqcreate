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
  turnaround_days_per_block: number
  plans_enabled: boolean
  max_monthly_minutes: number
  revisions_included: number
  approx_ngn_per_gbp: number
  approx_ngn_per_usd: number
  adaptation_notice: string
}

export type PlanDiscount = { id?: string; months: number; min_monthly_minutes: number; discount_percent: number; is_active: boolean }
export type Sample = { id?: string; title: string; category: string; description: string; video_url: string; poster_url: string | null; video_path: string | null; poster_path: string | null; aspect_ratio: string; sort_order: number; is_active: boolean }

export const defaultSettings: Settings = {
  block_minutes: 15,
  block_price_naira: 50000,
  billing_mode: 'per_minute',
  min_billable_minutes: 15,
  script_writing_price_per_block_naira: 25000,
  words_per_minute: 170,
  pages_per_minute: 1,
  turnaround_base_days: 3,
  turnaround_days_per_block: 5,
  plans_enabled: false,
  max_monthly_minutes: 600,
  revisions_included: 1,
  approx_ngn_per_gbp: 1860,
  approx_ngn_per_usd: 1400,
  adaptation_notice: "We may adapt parts of your script for continuity, or where AI can't produce a scene well. If we do, we'll tell you what changed, so the finished film may not match your script word for word.",
}

export const defaultDiscounts: PlanDiscount[] = [
  { months: 1, min_monthly_minutes: 60, discount_percent: 5, is_active: true },
  { months: 3, min_monthly_minutes: 30, discount_percent: 10, is_active: true },
  { months: 3, min_monthly_minutes: 60, discount_percent: 15, is_active: true },
  { months: 6, min_monthly_minutes: 60, discount_percent: 20, is_active: true },
]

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
    plans_enabled: Boolean(row.plans_enabled),
    max_monthly_minutes: num(row.max_monthly_minutes, d.max_monthly_minutes),
    revisions_included: num(row.revisions_included, d.revisions_included),
    approx_ngn_per_gbp: num(row.approx_ngn_per_gbp, d.approx_ngn_per_gbp),
    approx_ngn_per_usd: num(row.approx_ngn_per_usd, d.approx_ngn_per_usd),
    adaptation_notice: typeof row.adaptation_notice === 'string' && row.adaptation_notice ? row.adaptation_notice : d.adaptation_notice,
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
  if (input.pages && input.pages > 0) return Math.max(1, Math.round(input.pages / s.pages_per_minute))
  const words = countWords(input.scriptText ?? '')
  return words ? Math.max(1, Math.round(words / s.words_per_minute)) : 0
}

// ---------------------------------------------------------------------------
// Quote formula (the admin preview and the website use the same code)
// ---------------------------------------------------------------------------
function chargeFor(minutes: number, pricePerBlock: number, s: Settings) {
  const billable = Math.max(minutes, s.min_billable_minutes)
  if (s.billing_mode === 'whole_blocks') return Math.ceil(billable / s.block_minutes) * pricePerBlock
  return Math.round((billable * pricePerBlock) / s.block_minutes)
}

export type Quote = {
  minutes: number
  billableMinutes: number
  production: number
  writing: number | null // null = writing fee not set yet
  discountPercent: number
  perMonth: number | null // plans only
  total: number
  days: number
  months: number
}

export function deliveryDays(minutes: number, s: Settings) {
  const billable = Math.max(minutes, s.min_billable_minutes)
  return s.turnaround_base_days + Math.ceil(billable / s.block_minutes) * s.turnaround_days_per_block
}

export function bestDiscount(months: number, monthlyMinutes: number, discounts: PlanDiscount[]) {
  return discounts
    .filter(d => d.is_active && d.months <= months && monthlyMinutes >= d.min_monthly_minutes)
    .reduce((best, d) => Math.max(best, d.discount_percent), 0)
}

/** One-off: minutes = total finished minutes. Plan: minutes = minutes per month, for `months` months. */
export function calculateQuote(opts: { minutes: number; source: 'client_script' | 'idea'; months?: number; plan?: boolean }, config: Pick<SiteConfig, 'settings' | 'discounts'>): Quote {
  const s = config.settings
  const minutes = Math.max(0, opts.minutes)
  const months = opts.plan ? Math.max(1, opts.months ?? 1) : 1
  const billableMinutes = Math.max(minutes, s.min_billable_minutes)
  const production = chargeFor(minutes, s.block_price_naira, s)
  const writing = opts.source === 'idea'
    ? (s.script_writing_price_per_block_naira === null ? null : chargeFor(minutes, s.script_writing_price_per_block_naira, s))
    : 0
  const discountPercent = opts.plan ? bestDiscount(months, minutes, config.discounts) : 0
  const monthly = Math.round((production + (writing ?? 0)) * (1 - discountPercent / 100))
  return {
    minutes,
    billableMinutes,
    production,
    writing,
    discountPercent,
    perMonth: opts.plan ? monthly : null,
    total: opts.plan ? monthly * months : monthly,
    days: deliveryDays(minutes, s),
    months,
  }
}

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

export const minutesLabel = (m: number) => `${Number.isInteger(m) ? m : m.toFixed(1)} min`
