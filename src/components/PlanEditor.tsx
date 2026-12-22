// src/components/PlanEditor.tsx
// Edit an order's videos: each one's length and delivery day, with the price effect of each day.
// Used by the team when quoting and by the client when reviewing a quote.
import { Plus, Trash2 } from 'lucide-react'
import { dayDate, fastestDays, minutesLabel, quoteOrder, timingLabel } from '../settings'
import type { Settings, VideoPlan } from '../settings'

type Props = {
  plan: VideoPlan[]
  onChange: (plan: VideoPlan[]) => void
  source: 'client_script' | 'idea'
  settings: Settings
  minTotal?: number // the client can't go below the quoted length
  canAddVideos?: boolean
}

export default function PlanEditor({ plan, onChange, source, settings: s, minTotal = 0, canAddVideos = true }: Props) {
  const q = quoteOrder({ videos: plan, source }, { settings: s })
  const total = q.minutes
  const set = (i: number, patch: Partial<VideoPlan>) => onChange(plan.map((v, j) => j === i ? { ...v, ...patch } : v))
  const spread = (lastDay: number) => onChange(plan.map((v, i) => ({ ...v, days: Math.max(1, Math.round(lastDay * (i + 1) / plan.length)) })))
  const together = (day: number) => onChange(plan.map(v => ({ ...v, days: day })))
  const lastDay = Math.max(...plan.map(v => v.days), 1)

  return <div className="plan-editor">
    <div className="plan-quick">
      <span>Quick set:</span>
      <button type="button" onClick={() => together(q.videos.reduce((m, v) => Math.max(m, v.standardDays), 1))}>As soon as standard</button>
      {plan.length > 1 && <button type="button" onClick={() => together(lastDay)}>All on day {lastDay}</button>}
      {plan.length > 1 && [30, 90, 180].filter(d => d <= s.max_lead_days).map(d => <button key={d} type="button" onClick={() => spread(d)}>Spread over {d === 30 ? '1 month' : d === 90 ? '3 months' : '6 months'}</button>)}
      {plan.length === 1 && [30, 90].map(d => <button key={d} type="button" onClick={() => together(d)}>In {d === 30 ? '1 month' : '3 months'}</button>)}
    </div>
    {q.videos.map((v, i) => <div className="video-row" key={i}>
      <strong>{plan.length > 1 ? `Video ${i + 1}` : 'Your film'}</strong>
      <label><input type="number" min={s.min_order_minutes} step="0.5" value={plan[i].minutes} onChange={e => set(i, { minutes: Math.max(s.min_order_minutes, Number(e.target.value) || s.min_order_minutes) })} /> min</label>
      <label>day <input type="number" min={fastestDays(v.minutes, s)} max={s.max_lead_days} value={plan[i].days} onChange={e => set(i, { days: Math.max(1, Math.min(s.max_lead_days, Number(e.target.value) || 1)) })} /></label>
      <small>{dayDate(v.days)} · <span className={v.percent > 0.5 ? 'tag tag-rush' : v.percent < -0.5 ? 'tag tag-save' : 'tag'}>{timingLabel(v.percent)}</span>
        {canAddVideos && plan.length > 1 && <button type="button" className="plan-remove" aria-label={`Remove video ${i + 1}`} onClick={() => onChange(plan.filter((_, j) => j !== i))}><Trash2 size={13} /></button>}</small>
    </div>)}
    <div className="plan-foot">
      {canAddVideos && <button type="button" className="plan-add" onClick={() => onChange([...plan, { minutes: s.min_order_minutes * 2, days: lastDay }])}><Plus size={14} /> Add a video</button>}
      <span>{minutesLabel(total)} in total{minTotal > 0 && total < minTotal - 0.01 ? `. Your script needs at least ${minutesLabel(minTotal)}.` : ''}</span>
    </div>
    <small className="hint">Days count from the day you pay. A day sooner than standard is a rush; more notice costs less.</small>
  </div>
}
