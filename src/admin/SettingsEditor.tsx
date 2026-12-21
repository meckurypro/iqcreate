// src/admin/SettingsEditor.tsx
import { useEffect, useState } from 'react'
import { LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { errorText, supabase } from '../lib'
import { calculateQuote, clearConfigCache, defaultSettings, fetchConfig, naira } from '../settings'
import type { PlanDiscount, Sample, Settings } from '../settings'

type NumKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings]
const numberFields: { key: NumKey; label: string; hint?: string }[] = [
  { key: 'block_price_naira', label: 'Price per block (₦)', hint: 'From the client\'s own script' },
  { key: 'block_minutes', label: 'Block length (minutes)' },
  { key: 'min_billable_minutes', label: 'Smallest order (minutes)' },
  { key: 'turnaround_base_days', label: 'Delivery: base days' },
  { key: 'turnaround_days_per_block', label: 'Delivery: extra days per block' },
  { key: 'revisions_included', label: 'Rounds of changes included' },
  { key: 'words_per_minute', label: 'Script words per finished minute' },
  { key: 'pages_per_minute', label: 'Script pages per finished minute' },
  { key: 'max_monthly_minutes', label: 'Most minutes a month (plans)' },
  { key: 'approx_ngn_per_gbp', label: '₦ per £1 (approximate)' },
  { key: 'approx_ngn_per_usd', label: '₦ per $1 (approximate)' },
]

export default function SettingsEditor() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [discounts, setDiscounts] = useState<PlanDiscount[]>([])
  const [removedDiscounts, setRemovedDiscounts] = useState<string[]>([])
  const [samples, setSamples] = useState<Sample[]>([])
  const [removedSamples, setRemovedSamples] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    fetchConfig().then(c => { setSettings(c.settings); setDiscounts(c.discounts); setSamples(c.samples) })
      .catch(e => { setErr(`Could not load settings: ${errorText(e)}. Has the database setup file been run?`); setSettings(defaultSettings) })
  }, [])

  if (!settings) return <div className="adm-empty"><LoaderCircle className="spin" size={18} /> Loading settings…</div>
  const setS = <K extends keyof Settings>(k: K, v: Settings[K]) => setSettings({ ...settings, [k]: v })
  const preview = calculateQuote({ minutes: 20, source: 'client_script' }, { settings, discounts })
  const previewIdea = calculateQuote({ minutes: 20, source: 'idea' }, { settings, discounts })

  async function save() {
    if (!supabase || !settings) return
    setBusy(true); setMsg(''); setErr('')
    try {
      const { error } = await supabase.from('iq_create_settings').update(settings).eq('id', true)
      if (error) throw error
      for (const id of removedDiscounts) { const r = await supabase.from('iq_create_plan_discounts').delete().eq('id', id); if (r.error) throw r.error }
      for (const d of discounts) {
        const row = { months: d.months, min_monthly_minutes: d.min_monthly_minutes, discount_percent: d.discount_percent, is_active: d.is_active }
        const r = d.id ? await supabase.from('iq_create_plan_discounts').update(row).eq('id', d.id) : await supabase.from('iq_create_plan_discounts').insert(row)
        if (r.error) throw r.error
      }
      for (const id of removedSamples) { const r = await supabase.from('iq_create_samples').delete().eq('id', id); if (r.error) throw r.error }
      for (const [i, sm] of samples.entries()) {
        const row = { title: sm.title, category: sm.category, video_url: sm.video_url, poster_url: sm.poster_url || null, sort_order: (i + 1) * 10, is_active: sm.is_active }
        const r = sm.id ? await supabase.from('iq_create_samples').update(row).eq('id', sm.id) : await supabase.from('iq_create_samples').insert(row)
        if (r.error) throw r.error
      }
      clearConfigCache()
      const fresh = await fetchConfig()
      setSettings(fresh.settings); setDiscounts(fresh.discounts); setSamples(fresh.samples)
      setRemovedDiscounts([]); setRemovedSamples([])
      setMsg('Saved. The website uses the new values now.')
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }

  return <div className="adm-stack">
    <div className="adm-card">
      <h2>Prices and delivery</h2>
      <div className="adm-grid">
        {numberFields.map(f => <label key={f.key} className="adm-field"><span>{f.label}</span><input type="number" min={0} step="any" value={settings[f.key]} onChange={e => setS(f.key, Number(e.target.value))} />{f.hint && <small>{f.hint}</small>}</label>)}
        <label className="adm-field"><span>Script writing price per block (₦)</span><input type="number" min={0} value={settings.script_writing_price_per_block_naira ?? ''} onChange={e => setS('script_writing_price_per_block_naira', e.target.value === '' ? null : Number(e.target.value))} placeholder="Empty = quote after review" /><small>When IQ Create writes the script</small></label>
        <label className="adm-field"><span>Part blocks</span><select value={settings.billing_mode} onChange={e => setS('billing_mode', e.target.value as Settings['billing_mode'])}><option value="per_minute">Charge per minute after the first block</option><option value="whole_blocks">Round up to whole blocks</option></select></label>
      </div>
      <label className="adm-toggle"><input type="checkbox" checked={settings.plans_enabled} onChange={e => setS('plans_enabled', e.target.checked)} /> Show monthly plans on the website</label>
      <label className="adm-field"><span>Script adaptation notice (clients tick this before sending)</span><textarea rows={3} value={settings.adaptation_notice} onChange={e => setS('adaptation_notice', e.target.value)} /></label>
      <p className="adm-result">Check: 20 minutes from a script = <strong>{naira(preview.total)}</strong>, ready in {preview.days} days. From an idea = <strong>{previewIdea.writing === null ? `${naira(previewIdea.production)} + writing fee` : naira(previewIdea.total)}</strong>.</p>
    </div>

    <div className="adm-card">
      <h2>Monthly plan discounts</h2>
      <p className="adm-muted">A client gets the biggest discount whose plan length and monthly minutes they meet.</p>
      <div className="adm-disc-head"><span>MONTHS (AT LEAST)</span><span>MINUTES A MONTH (AT LEAST)</span><span>DISCOUNT %</span><span /></div>
      {discounts.map((d, i) => <div key={d.id ?? `n${i}`} className="adm-disc-row">
        <input type="number" min={1} max={24} value={d.months} onChange={e => setDiscounts(discounts.map((x, j) => j === i ? { ...x, months: Number(e.target.value) } : x))} />
        <input type="number" min={0} value={d.min_monthly_minutes} onChange={e => setDiscounts(discounts.map((x, j) => j === i ? { ...x, min_monthly_minutes: Number(e.target.value) } : x))} />
        <input type="number" min={0} max={90} step="0.5" value={d.discount_percent} onChange={e => setDiscounts(discounts.map((x, j) => j === i ? { ...x, discount_percent: Number(e.target.value) } : x))} />
        <div className="adm-row-actions"><label className="adm-toggle"><input type="checkbox" checked={d.is_active} onChange={e => setDiscounts(discounts.map((x, j) => j === i ? { ...x, is_active: e.target.checked } : x))} /> On</label><button type="button" aria-label="Remove" onClick={() => { if (d.id) setRemovedDiscounts([...removedDiscounts, d.id]); setDiscounts(discounts.filter((_, j) => j !== i)) }}><Trash2 size={14} /></button></div>
      </div>)}
      <button type="button" className="adm-btn adm-btn-ghost" onClick={() => setDiscounts([...discounts, { months: 3, min_monthly_minutes: 30, discount_percent: 10, is_active: true }])}><Plus size={14} /> Add discount</button>
    </div>

    <div className="adm-card">
      <h2>Sample films on the home page</h2>
      <p className="adm-muted">Use a YouTube, Vimeo or Drive link. The samples section is hidden until you add one.</p>
      {samples.map((sm, i) => <div key={sm.id ?? `s${i}`} className="adm-sample-row">
        <input value={sm.title} placeholder="Title" onChange={e => setSamples(samples.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} />
        <input value={sm.category} placeholder="Type, e.g. Short film" onChange={e => setSamples(samples.map((x, j) => j === i ? { ...x, category: e.target.value } : x))} />
        <input value={sm.video_url} placeholder="https://video link" onChange={e => setSamples(samples.map((x, j) => j === i ? { ...x, video_url: e.target.value } : x))} />
        <input value={sm.poster_url ?? ''} placeholder="https://thumbnail image (optional)" onChange={e => setSamples(samples.map((x, j) => j === i ? { ...x, poster_url: e.target.value } : x))} />
        <div className="adm-row-actions"><label className="adm-toggle"><input type="checkbox" checked={sm.is_active} onChange={e => setSamples(samples.map((x, j) => j === i ? { ...x, is_active: e.target.checked } : x))} /> Show</label><button type="button" aria-label="Remove" onClick={() => { if (sm.id) setRemovedSamples([...removedSamples, sm.id]); setSamples(samples.filter((_, j) => j !== i)) }}><Trash2 size={14} /></button></div>
      </div>)}
      <button type="button" className="adm-btn adm-btn-ghost" onClick={() => setSamples([...samples, { title: '', category: '', video_url: '', poster_url: null, sort_order: 0, is_active: true }])}><Plus size={14} /> Add sample</button>
    </div>

    <div className="adm-savebar">
      {msg && <span className="adm-msg-ok">{msg}</span>}
      {err && <span className="adm-msg-error">{err}</span>}
      <button type="button" className="adm-btn" disabled={busy} onClick={() => void save()}>{busy ? <><LoaderCircle className="spin" size={14} /> Saving…</> : 'Save changes'}</button>
    </div>
  </div>
}
