// src/components/QuoteCalculator.tsx
// Public calculator: length, number of videos and delivery date in; naira price out.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { approxForeign, dayDate, dayOptions, deliveryDays, lengthWords, naira, planVideos, quoteOrder, timingLabel, useConfig } from '../settings'
import { useAuth } from '../auth'
import { AnimatedNumber } from '../motion'

export default function QuoteCalculator() {
  const { config, ready } = useConfig()
  const { session } = useAuth()
  const s = config.settings
  const [minutes, setMinutes] = useState(15)
  const [count, setCount] = useState(1)
  const [source, setSource] = useState<'client_script' | 'idea'>('client_script')
  const [spread, setSpread] = useState(false)
  const maxMinutes = 180
  const minLen = s.min_order_minutes
  const clamp = (v: number) => Math.max(minLen, Math.min(maxMinutes, Math.round(v * 2) / 2))
  const videos = Math.max(1, Math.min(count, Math.floor(minutes / minLen)))

  const options = useMemo(() => dayOptions(minutes, s), [minutes, s])
  const standard = deliveryDays(minutes, s)
  const [dayIndex, setDayIndex] = useState<number | null>(null)
  const idx = dayIndex === null ? Math.max(0, options.indexOf(standard)) : Math.min(dayIndex, options.length - 1)
  const lastDay = options[idx] ?? standard
  const plan = planVideos(minutes, videos, lastDay, spread && videos > 1, s)
  const q = quoteOrder({ videos: plan, source }, config)
  const pct = q.standard ? (q.total / q.standard - 1) * 100 : 0
  const writingUnknown = source === 'idea' && q.writing === null

  return <div className="calc">
    <div className="calc-row">
      <span className="calc-label">What do you have?</span>
      <div className="seg">
        <button type="button" className={source === 'client_script' ? 'on' : ''} onClick={() => setSource('client_script')}>A script</button>
        <button type="button" className={source === 'idea' ? 'on' : ''} onClick={() => setSource('idea')}>Just an idea</button>
      </div>
    </div>

    <div className="calc-row calc-slider" style={{ ['--fill' as string]: `${(minutes - minLen) / (maxMinutes - minLen) * 100}%` }}>
      <label htmlFor="calc-minutes" className="calc-label">Total length</label>
      <div className="calc-minutes">
        <input id="calc-minutes" type="range" min={minLen} max={maxMinutes} step={0.5} value={minutes} onChange={e => { setMinutes(clamp(Number(e.target.value))); setDayIndex(null) }} />
        <input aria-label="Minutes" type="number" min={minLen} max={maxMinutes} step={0.5} value={minutes} onChange={e => { setMinutes(clamp(Number(e.target.value) || minLen)); setDayIndex(null) }} />
      </div>
      <small>{lengthWords(minutes)} in total, across all your videos.</small>
    </div>

    <div className="calc-row calc-inline">
      <span className="calc-label">How many videos?</span>
      <div className="stepper">
        <button type="button" aria-label="Fewer videos" onClick={() => setCount(c => Math.max(1, c - 1))}>−</button>
        <strong>{videos}</strong>
        <button type="button" aria-label="More videos" onClick={() => setCount(c => Math.min(20, c + 1))}>+</button>
      </div>
    </div>
    {videos > 1 && <div className="calc-row">
      <span className="calc-label">Delivery</span>
      <div className="seg">
        <button type="button" className={!spread ? 'on' : ''} onClick={() => setSpread(false)}>All together</button>
        <button type="button" className={spread ? 'on' : ''} onClick={() => setSpread(true)}>Spread out</button>
      </div>
    </div>}

    <div className="calc-row calc-slider urgency" style={{ ['--fill' as string]: `${options.length > 1 ? idx / (options.length - 1) * 100 : 0}%` }}>
      <label htmlFor="calc-days" className="calc-label">{spread && videos > 1 ? 'Last video ready in' : 'Ready in'} <b>{lastDay} {lastDay === 1 ? 'day' : 'days'}</b> <span className={pct > 0.5 ? 'tag tag-rush' : pct < -0.5 ? 'tag tag-save' : 'tag'}>{timingLabel(pct)}</span></label>
      <input id="calc-days" type="range" min={0} max={options.length - 1} step={1} value={idx} onChange={e => setDayIndex(Number(e.target.value))} />
      <div className="urgency-ends"><span>Sooner costs more</span><span>Later saves more</span></div>
      {spread && videos > 1 && <small>{q.videos.map((v, i) => `Video ${i + 1}: day ${v.days}`).join(' · ')}</small>}
    </div>

    <div className="calc-result">
      <div>
        <span>Price</span>
        <strong>{ready ? <AnimatedNumber value={q.total} format={naira} /> : '…'}{writingUnknown && <em> + writing fee</em>}</strong>
        <small>{approxForeign(q.total, s)}{pct < -0.5 ? ` · was ${naira(q.standard)}` : ''}</small>
      </div>
      <div>
        <span>{spread && videos > 1 ? 'Last video by' : 'Ready by'}</span>
        <strong>{dayDate(lastDay)}</strong>
        <small>if you pay today</small>
      </div>
    </div>
    {source === 'idea' && <p className="calc-note">{writingUnknown ? 'We add the script writing fee after we read your idea.' : `Includes ${naira(q.writing ?? 0)} for writing the script from your idea.`}</p>}
    <Link to={session ? '/dashboard/new' : '/signup'} className="button button-dark button-full">Get your quote <ArrowRight size={16} /></Link>
    <p className="calc-foot">This is an estimate. We confirm the final price after reading what you send, before you pay anything.</p>
  </div>
}
