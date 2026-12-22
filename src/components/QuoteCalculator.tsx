// src/components/QuoteCalculator.tsx
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { approxForeign, calculateQuote, naira, useConfig } from '../settings'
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
  const q = calculateQuote({ minutes, source, plan: isPlan, months }, config)
  const writingUnknown = source === 'idea' && q.writing === null
  const maxMinutes = isPlan ? s.max_monthly_minutes : 180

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
        <button type="button" className={plan ? 'on' : ''} onClick={() => setPlan(true)}>Every month</button>
      </div>
    </div>}
    <div className="calc-row calc-slider" style={{ ['--fill' as string]: `${(Math.min(minutes, maxMinutes) - 1) / (maxMinutes - 1) * 100}%` }}>
      <label htmlFor="calc-minutes" className="calc-label">{isPlan ? 'Minutes of video each month' : 'Total minutes of video'}</label>
      <div className="calc-minutes">
        <input id="calc-minutes" type="range" min={1} max={maxMinutes} value={Math.min(minutes, maxMinutes)} onChange={e => setMinutes(Number(e.target.value))} />
        <input aria-label="Minutes" type="number" min={1} max={maxMinutes} value={minutes} onChange={e => setMinutes(Math.max(1, Math.min(maxMinutes, Number(e.target.value) || 1)))} />
      </div>
      <small>Count all your videos together. Four 15-minute episodes is 60 minutes.</small>
    </div>
    {isPlan && <div className="calc-row">
      <label htmlFor="calc-months" className="calc-label">For how many months?</label>
      <select id="calc-months" value={months} onChange={e => setMonths(Number(e.target.value))}>{[1, 2, 3, 6, 12].map(m => <option key={m} value={m}>{m} {m === 1 ? 'month' : 'months'}</option>)}</select>
    </div>}
    <div className="calc-result">
      <div>
        <span>{isPlan ? 'Price per month' : 'Price'}</span>
        <strong>{ready ? <AnimatedNumber value={isPlan ? q.perMonth ?? 0 : q.total} format={naira} /> : '…'}{writingUnknown && <em> + writing fee</em>}</strong>
        <small>{approxForeign(isPlan ? q.perMonth ?? 0 : q.total, s)}{q.discountPercent > 0 && ` · ${q.discountPercent}% off`}</small>
      </div>
      <div>
        <span>{isPlan ? 'Each month delivered in about' : 'Ready in about'}</span>
        <strong><AnimatedNumber value={q.days} format={n => `${Math.round(n)} days`} /></strong>
        <small>after payment</small>
      </div>
    </div>
    {isPlan && <p className="calc-note">{months} months: {naira(q.total)} in total ({approxForeign(q.total, s)}).</p>}
    {q.minutes < s.min_billable_minutes && <p className="calc-note">The smallest order is {s.min_billable_minutes} minutes, so shorter videos are charged as {s.min_billable_minutes}.</p>}
    {source === 'idea' && <p className="calc-note">{writingUnknown ? 'We add the script writing fee after we read your idea.' : `Includes ${naira(q.writing ?? 0)} for writing the script from your idea.`}</p>}
    <Link to={session ? '/dashboard/new' : '/signup'} className="button button-primary button-full">Send your script for a quote <ArrowRight size={16} /></Link>
    <p className="calc-foot">This is an estimate. We confirm the final price after reading your script, before you pay anything.</p>
  </div>
}
