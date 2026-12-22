// src/components/QuoteCalculator.tsx
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { approxForeign, calculateQuote, minimumCharge, minutesLabel, naira, useConfig } from '../settings'
import { useAuth } from '../auth'
import { AnimatedNumber } from '../motion'

/** Small public calculator: minutes in, naira price and delivery time out. */
export default function QuoteCalculator({ showPlans = false }: { showPlans?: boolean }) {
  const { config, ready } = useConfig()
  const { session } = useAuth()
  const s = config.settings
  const plansOn = showPlans && s.plans_enabled
  const [minutes, setMinutes] = useState(15)
  const [source, setSource] = useState<'client_script' | 'idea'>('client_script')
  const [plan, setPlan] = useState(false)
  const [months, setMonths] = useState(3)
  const isPlan = plansOn && plan
  const q = calculateQuote({ minutes: isPlan ? Math.max(minutes, s.block_minutes) : minutes, source, plan: isPlan, months }, config)
  const writingUnknown = source === 'idea' && q.writing === null
  const maxMinutes = isPlan ? s.max_monthly_minutes : 180
  const minLen = isPlan ? s.block_minutes : s.min_order_minutes
  const clamp = (v: number) => Math.max(minLen, Math.min(maxMinutes, Math.round(v * 2) / 2))

  return <div className="calc">
    <div className="calc-row">
      <span className="calc-label">What do you have?</span>
      <div className="seg">
        <button type="button" className={source === 'client_script' ? 'on' : ''} onClick={() => setSource('client_script')}>A script</button>
        <button type="button" className={source === 'idea' ? 'on' : ''} onClick={() => setSource('idea')}>Just an idea</button>
      </div>
    </div>
    {plansOn && <div className="calc-row">
      <span className="calc-label">How often?</span>
      <div className="seg">
        <button type="button" className={!plan ? 'on' : ''} onClick={() => setPlan(false)}>One project</button>
        <button type="button" className={plan ? 'on' : ''} onClick={() => { setPlan(true); setMinutes(m => Math.max(m, s.block_minutes)) }}>Every month</button>
      </div>
    </div>}
    <div className="calc-row calc-slider" style={{ ['--fill' as string]: `${(Math.min(minutes, maxMinutes) - minLen) / (maxMinutes - minLen) * 100}%` }}>
      <label htmlFor="calc-minutes" className="calc-label">{isPlan ? 'Minutes of video each month' : 'Total minutes of video'}</label>
      <div className="calc-minutes">
        <input id="calc-minutes" type="range" min={minLen} max={maxMinutes} step={0.5} value={Math.min(minutes, maxMinutes)} onChange={e => setMinutes(clamp(Number(e.target.value)))} />
        <input aria-label="Minutes" type="number" min={minLen} max={maxMinutes} step={0.5} value={minutes} onChange={e => setMinutes(clamp(Number(e.target.value) || minLen))} />
      </div>
      <small>{minutes < 1 ? `${minutesLabel(minutes)} of video. ` : ''}Count all your videos together. Four 15-minute episodes is 60 minutes.</small>
    </div>
    {isPlan && <div className="calc-row">
      <label htmlFor="calc-months" className="calc-label">For how many months?</label>
      <select id="calc-months" value={months} onChange={e => setMonths(Number(e.target.value))}>{[1, 3, 6, 12].map(m => <option key={m} value={m}>{m} {m === 1 ? 'month' : 'months'}</option>)}</select>
    </div>}
    <div className="calc-result">
      <div>
        <span>{isPlan ? 'Price per month' : 'Price'}</span>
        <strong>{ready ? <AnimatedNumber value={isPlan ? q.perMonth ?? 0 : q.total} format={naira} /> : '…'}{writingUnknown && <em> + writing fee</em>}</strong>
        <small>{approxForeign(isPlan ? q.perMonth ?? 0 : q.total, s)}{q.discountPercent > 0 && ` · ${q.discountPercent}% off`}</small>
      </div>
      <div>
        <span>{isPlan ? 'Each month delivered in about' : 'Ready in about'}</span>
        <strong><AnimatedNumber value={q.days} format={n => `${Math.round(n)} ${Math.round(n) === 1 ? 'day' : 'days'}`} /></strong>
        <small>after payment</small>
      </div>
    </div>
    {isPlan && <p className="calc-note">{months} {months === 1 ? 'month' : 'months'} paid upfront: {naira(q.total)} in total ({approxForeign(q.total, s)}). Unused minutes carry over to the next month.</p>}
    {!isPlan && q.minutes < s.min_billable_minutes && <p className="calc-note">Every order costs at least {naira(minimumCharge(s))}, which covers up to {s.min_billable_minutes} minutes of video.</p>}
    {source === 'idea' && <p className="calc-note">{writingUnknown ? 'We add the script writing fee after we read your idea.' : `Includes ${naira(q.writing ?? 0)} for writing the script from your idea.`}</p>}
    <Link to={session ? '/dashboard/new' : '/signup'} className="button button-dark button-full">Get your quote <ArrowRight size={16} /></Link>
    <p className="calc-foot">This is an estimate. We confirm the final price after reading what you send, before you pay anything.</p>
  </div>
}
