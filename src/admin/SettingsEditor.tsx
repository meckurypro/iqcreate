// src/admin/SettingsEditor.tsx
import { useEffect, useState } from 'react'
import { LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { errorText, supabase } from '../lib'
import { calculateQuote, clearConfigCache, defaultSettings, fetchConfig, naira } from '../settings'
import type { Pair, Settings } from '../settings'

type NumKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings]
const numberFields: { key: NumKey; label: string; hint?: string }[] = [
  { key: 'extra_per_minute_naira', label: 'Each minute after the last price point (₦)' },
  { key: 'min_order_minutes', label: 'Shortest film (minutes)', hint: '0.5 = 30 seconds' },
  { key: 'writing_min_naira', label: 'Script writing: smallest fee (₦)' },
  { key: 'turnaround_base_days', label: 'Standard delivery: base days' },
  { key: 'turnaround_base_minutes', label: 'Base days cover up to (minutes)' },
  { key: 'turnaround_step_minutes', label: 'Then one step every (minutes)' },
  { key: 'turnaround_days_per_step', label: 'Extra days per step' },
  { key: 'rush_minutes_per_day', label: 'Rush: most minutes we finish a day', hint: 'Sets the fastest day a client can pick' },
  { key: 'rush_rate', label: 'Rush rate', hint: '0.4 = half the standard time costs 40% more' },
  { key: 'max_discount_percent', label: 'Biggest total discount (%)' },
  { key: 'max_lead_days', label: 'Latest delivery a client can pick (days)' },
  { key: 'revisions_included', label: 'Rounds of changes included' },
  { key: 'words_per_minute', label: 'Script words per finished minute' },
  { key: 'pages_per_minute', label: 'Script pages per finished minute' },
  { key: 'approx_ngn_per_gbp', label: '₦ per £1 (approximate)' },
  { key: 'approx_ngn_per_usd', label: '₦ per $1 (approximate)' },
]

const effortFields: { key: NumKey; label: string; hint?: string }[] = [
  { key: 'cast_included', label: 'Main characters included' },
  { key: 'cast_price_naira', label: 'Each extra main character (₦)', hint: 'Character sheet' },
  { key: 'styled_scenes_included', label: 'Styled scenes included' },
  { key: 'styled_scene_price_naira', label: 'Each extra styled scene (₦)', hint: 'Scene where people are styled' },
  { key: 'locations_included', label: 'Locations included' },
  { key: 'location_price_naira', label: 'Each extra location (₦)', hint: 'Location to style' },
  { key: 'thumbnail_price_naira', label: 'Thumbnail price (₦)', hint: 'Each thumbnail beyond the free ones' },
  { key: 'free_thumbnail_every_naira', label: 'One free thumbnail for every (₦)', hint: 'Of the order total' },
]

function PairsEditor({ title, help, a, b, value, onChange }: { title: string; help: string; a: string; b: string; value: Pair[]; onChange: (v: Pair[]) => void }) {
  const set = (i: number, k: 0 | 1, n: number) => onChange(value.map((p, j) => j === i ? (k === 0 ? [n, p[1]] : [p[0], n]) as Pair : p))
  return <div className="adm-card">
    <h2>{title}</h2>
    <p className="adm-muted">{help}</p>
    <div className="adm-disc-head"><span>{a}</span><span>{b}</span><span /></div>
    {value.map((p, i) => <div key={i} className="adm-disc-row">
      <input type="number" min={0} step="any" value={p[0]} onChange={e => set(i, 0, Number(e.target.value))} />
      <input type="number" min={0} step="any" value={p[1]} onChange={e => set(i, 1, Number(e.target.value))} />
      <div className="adm-row-actions"><button type="button" aria-label="Remove" onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 size={14} /></button></div>
    </div>)}
    <button type="button" className="adm-btn adm-btn-ghost" onClick={() => onChange([...value, value.length ? [value[value.length - 1][0] * 2, value[value.length - 1][1]] : [1, 0]])}><Plus size={14} /> Add a row</button>
  </div>
}

export default function SettingsEditor() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    fetchConfig().then(c => { setSettings(c.settings) })
      .catch(e => { setErr(`Could not load settings: ${errorText(e)}. Has the database setup file been run?`); setSettings(defaultSettings) })
  }, [])

  if (!settings) return <div className="adm-empty"><LoaderCircle className="spin" size={18} /> Loading settings…</div>
  const setS = <K extends keyof Settings>(k: K, v: Settings[K]) => setSettings({ ...settings, [k]: v })
  const cfg = { settings, discounts: [] }
  const preview = calculateQuote({ minutes: 15, source: 'client_script' }, cfg)
  const previewRush = calculateQuote({ minutes: 15, source: 'client_script', days: 2 }, cfg)
  const previewLate = calculateQuote({ minutes: 15, source: 'client_script', days: 90 }, cfg)
  const previewIdea = calculateQuote({ minutes: 15, source: 'idea' }, cfg)
  const busyExtras = { cast: 6, scenes: 20, locations: 6, thumbnails: true }
  const previewBusy = calculateQuote({ minutes: 15, source: 'client_script', extras: busyExtras }, cfg)
  const previewSmall = calculateQuote({ minutes: 3, source: 'client_script', extras: { cast: 2, scenes: 4, locations: 2, thumbnails: true } }, cfg)
  const sorted = (v: Pair[]) => [...v].filter(p => p.every(Number.isFinite)).sort((x, y) => x[0] - y[0])

  async function save() {
    if (!supabase || !settings) return
    setBusy(true); setMsg(''); setErr('')
    try {
      if (!settings.price_ladder.length) throw new Error('The price list needs at least one row.')
      const row = { ...settings, price_ladder: sorted(settings.price_ladder), lead_discounts: sorted(settings.lead_discounts), volume_discounts: sorted(settings.volume_discounts) }
      const { error } = await supabase.from('iq_create_settings').update(row).eq('id', true)
      if (error) throw error
      clearConfigCache()
      const fresh = await fetchConfig()
      setSettings(fresh.settings)
      setMsg('Saved. The website uses the new values now.')
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }

  return <div className="adm-stack">
    <div className="adm-card">
      <h2>Prices and delivery</h2>
      <div className="adm-grid">
        {numberFields.map(f => <label key={f.key} className="adm-field"><span>{f.label}</span><input type="number" min={0} step="any" value={settings[f.key]} onChange={e => setS(f.key, Number(e.target.value))} />{f.hint && <small>{f.hint}</small>}</label>)}
        <label className="adm-field"><span>Script writing (% of production)</span><input type="number" min={0} value={settings.writing_percent ?? ''} onChange={e => setS('writing_percent', e.target.value === '' ? null : Number(e.target.value))} placeholder="Empty = quote after review" /><small>When IQ Create writes the script</small></label>
      </div>
      <label className="adm-field"><span>Script adaptation notice (clients tick this before sending)</span><textarea rows={3} value={settings.adaptation_notice} onChange={e => setS('adaptation_notice', e.target.value)} /></label>
      <p className="adm-result">Check, 15 minutes from a script: <strong>{naira(preview.total)}</strong> in {preview.days} days, <strong>{naira(previewRush.total)}</strong> in 2 days, <strong>{naira(previewLate.total)}</strong> in 90 days. From an idea: <strong>{previewIdea.writing === null ? `${naira(previewIdea.production)} + writing fee` : naira(previewIdea.total)}</strong>.</p>
    </div>

    <div className="adm-card">
      <h2>Cast, sets and thumbnails</h2>
      <p className="adm-muted">Length sets the main price. Each main character, styled scene and location beyond those included adds its price before the delivery-date rush or saving. Thumbnails are for films and series: one per video, one free for every set amount of the order total, and the rest at the thumbnail price.</p>
      <div className="adm-grid">
        {effortFields.map(f => <label key={f.key} className="adm-field"><span>{f.label}</span><input type="number" min={0} step="any" value={settings[f.key]} onChange={e => setS(f.key, Number(e.target.value))} />{f.hint && <small>{f.hint}</small>}</label>)}
      </div>
      <p className="adm-result">Check, 15 minutes with 6 characters, 20 styled scenes, 6 locations and a thumbnail: <strong>{naira(previewBusy.total)}</strong> (extras {naira(previewBusy.effort)}, thumbnail {previewBusy.thumbnails?.price ? naira(previewBusy.thumbnails.price) : 'free'}). 3 minutes with the included cast and sets and a thumbnail: <strong>{naira(previewSmall.total)}</strong> (thumbnail {previewSmall.thumbnails?.price ? naira(previewSmall.thumbnails.price) : 'free'}).</p>
    </div>

    <PairsEditor title="Price list" help="The price for an order's total length at standard delivery. Lengths in between are priced on a straight line between the rows." a="TOTAL MINUTES" b="PRICE (₦)" value={settings.price_ladder} onChange={v => setS('price_ladder', v)} />
    <PairsEditor title="Notice discounts" help="Percent off for a video ready on this many days after payment, on a straight line between rows. A video only gets the part beyond what its standard day would get." a="DAYS AFTER PAYMENT" b="DISCOUNT %" value={settings.lead_discounts} onChange={v => setS('lead_discounts', v)} />
    <PairsEditor title="Volume discounts" help="Extra percent off when an order's total minutes reach this many." a="TOTAL MINUTES (AT LEAST)" b="EXTRA DISCOUNT %" value={settings.volume_discounts} onChange={v => setS('volume_discounts', v)} />

    <div className="adm-savebar">
      {msg && <span className="adm-msg-ok">{msg}</span>}
      {err && <span className="adm-msg-error">{err}</span>}
      <button type="button" className="adm-btn" disabled={busy} onClick={() => void save()}>{busy ? <><LoaderCircle className="spin" size={14} /> Saving…</> : 'Save changes'}</button>
    </div>
  </div>
}
