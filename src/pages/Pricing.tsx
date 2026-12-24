// src/pages/Pricing.tsx
import { Link } from 'react-router-dom'
import QuoteCalculator from '../components/QuoteCalculator'
import { approxForeign, calculateQuote, deliveryDays, lengthWords, minimumCharge, naira, quoteOrder, timingLabel, useConfig } from '../settings'

export default function Pricing() {
  const { config } = useConfig()
  const s = config.settings
  const ladder = [0.5, 1, 2, 3, 5, 10, 15, 30, 60].map(m => ({ m, q: calculateQuote({ minutes: m, source: 'client_script' }, config) }))
  const fifteen = s.turnaround_base_minutes || 15
  const std15 = deliveryDays(fifteen, s)
  const timing = [...new Set([Math.max(1, std15 - 1), std15, 14, 30, 60, 90])].filter(d => d <= s.max_lead_days).map(d => ({ d, q: calculateQuote({ minutes: fifteen, source: 'client_script', days: d }, config) }))
  const together = quoteOrder({ videos: [5, 5, 5].map(m => ({ minutes: m, days: 90 })), source: 'client_script' }, config)
  const spread = quoteOrder({ videos: [{ minutes: 5, days: 30 }, { minutes: 5, days: 60 }, { minutes: 5, days: 90 }], source: 'client_script' }, config)
  const daysWord = (d: number) => `${d} ${d === 1 ? 'day' : 'days'}`

  return <>
    <section className="page-hero page-hero-short"><div className="container" data-reveal><span className="eyebrow">PRICING</span><h1>Clear prices <em>in naira</em></h1><p>Your price depends on two things: how many minutes of film you need in total, and when you need them. Give us more time and you pay less.</p></div></section>

    <section className="home-section">
      <div className="container price-grid">
        <div>
          <h2 className="home-h2" data-reveal>The price list</h2>
          <p className="price-copy">For your own script, at the standard delivery time.</p>
          <table className="price-table" data-reveal>
            <thead><tr><th>Total length</th><th>Price</th><th>Ready in</th></tr></thead>
            <tbody>{ladder.map(({ m, q }) => <tr key={m}><td>{lengthWords(m)}</td><td>{naira(q.total)}<small>{approxForeign(q.total, s)}</small></td><td>{daysWord(q.days)}</td></tr>)}</tbody>
          </table>
          <ul className="price-points" data-reveal>
            <li>Orders start at {lengthWords(s.min_order_minutes)}, from {naira(minimumCharge(s))}. Past {lengthWords(s.price_ladder[s.price_ladder.length - 1][0])}, each extra minute adds {naira(s.extra_per_minute_naira)}.</li>
            <li>Minutes count across all your videos, so three 5-minute videos are priced as 15 minutes.</li>
            {s.volume_discounts.length > 0 && <li>Bigger orders save more: {s.volume_discounts.map(([m, p]) => `${p}% off from ${m} minutes`).join(', ')}. The prices above include this.</li>}
            <li>Length sets most of the price. Each film includes {s.cast_included} main characters, {s.styled_scenes_included} scenes with styled people and {s.locations_included} locations. Beyond that, each main character adds {naira(s.cast_price_naira)}, each styled scene {naira(s.styled_scene_price_naira)} and each location {naira(s.location_price_naira)}. We count these from your script before you pay.</li>
            <li>Want a thumbnail with your film? You get one free for every {naira(s.free_thumbnail_every_naira)} of your order. Any others are {naira(s.thumbnail_price_naira)} each.</li>
            <li>{s.writing_percent === null ? 'If you only have an idea, we add a script writing fee after we read it.' : `No script yet? We write it for ${s.writing_percent}% on top, from ${naira(s.writing_min_naira)}.`}</li>
            <li>Standard delivery is {daysWord(s.turnaround_base_days)} for anything up to {lengthWords(s.turnaround_base_minutes)}. Each extra {lengthWords(s.turnaround_step_minutes)} adds {daysWord(s.turnaround_days_per_step)}.</li>
            <li>{s.revisions_included === 0 ? 'Changes after delivery are quoted separately.' : `${s.revisions_included === 1 ? 'One round' : `${s.revisions_included} rounds`} of changes after delivery is included.`}</li>
          </ul>
        </div>
        <div data-reveal="right"><QuoteCalculator /></div>
      </div>
    </section>

    <section className="home-section act-paper">
      <div className="container price-grid">
        <div>
          <span className="eyebrow">WHEN YOU NEED IT</span>
          <h2 className="home-h2">More notice, lower price</h2>
          <p className="price-copy">You choose the day each video is ready. Sooner than standard is a rush and costs more. Every extra week of notice lets us plan the work, and you save, down to half price at about 3 months.</p>
          <table className="price-table" data-reveal>
            <thead><tr><th>{lengthWords(fifteen)}, ready in</th><th>Price</th><th></th></tr></thead>
            <tbody>{timing.map(({ d, q }) => { const pct = q.standard ? (q.total / q.standard - 1) * 100 : 0; return <tr key={d}><td>{daysWord(d)}</td><td>{naira(q.total)}<small>{approxForeign(q.total, s)}</small></td><td>{timingLabel(pct)}</td></tr> })}</tbody>
          </table>
        </div>
        <div>
          <span className="eyebrow">SERIES AND REGULAR WORK</span>
          <h2 className="home-h2">Book several videos at once</h2>
          <p className="price-copy">For a series, monthly ads or a church calendar, book the whole run in one order and set a day for each video. Each video's price follows its own delivery day.</p>
          <div className="example-cards">
            <div className="example-card"><span>3 videos of 5 minutes, all ready in 3 months</span><strong>{naira(together.total)}</strong><small>Instead of {naira(together.standard)} at standard delivery</small></div>
            <div className="example-card"><span>The same 3 videos, one a month</span><strong>{naira(spread.total)}</strong><small>{spread.videos.map((v, i) => `Video ${i + 1}: day ${v.days}, ${timingLabel(v.percent).toLowerCase()}`).join(' · ')}</small></div>
          </div>
          <ul className="price-points">
            <li>You pay for the whole order upfront, before production starts.</li>
            <li>Every video still needs its minimum production time, so the fastest day you can pick depends on how much is due by then.</li>
            <li>If you cancel, we refund the videos we haven't started, minus the discount you received on videos already delivered. <Link to="/refunds" className="quiet-inline">Refund policy</Link></li>
            <li>Pound and dollar figures are approximate. You are charged in naira.</li>
          </ul>
        </div>
      </div>
    </section>
  </>
}
