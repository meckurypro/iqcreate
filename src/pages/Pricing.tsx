// src/pages/Pricing.tsx
import QuoteCalculator from '../components/QuoteCalculator'
import { approxForeign, calculateQuote, naira, useConfig } from '../settings'

export default function Pricing() {
  const { config } = useConfig()
  const s = config.settings
  const examples = [15, 30, 60, 120].map(m => ({ m, q: calculateQuote({ minutes: m, source: 'client_script' }, config) }))
  const discounts = config.discounts.filter(d => d.is_active)

  return <>
    <section className="page-hero page-hero-short"><div className="container" data-reveal><span className="eyebrow">PRICING</span><h1>Clear prices <em>in naira</em></h1><p>You pay for the total minutes of finished video, however many separate videos that is. We confirm the price after reading your script, before you pay.</p></div></section>
    <section className="home-section">
      <div className="container price-grid">
        <div>
          <h2 className="home-h2" data-reveal>Examples from your own script</h2>
          <table className="price-table" data-reveal>
            <thead><tr><th>Finished video</th><th>Price</th><th>Ready in about</th></tr></thead>
            <tbody>{examples.map(({ m, q }) => <tr key={m}><td>{m} minutes</td><td>{naira(q.total)}<small>{approxForeign(q.total, s)}</small></td><td>{q.days} days</td></tr>)}</tbody>
          </table>
          <ul className="price-points" data-reveal>
            <li>{s.billing_mode === 'whole_blocks' ? `Charged in blocks of ${s.block_minutes} minutes. A 20-minute order is charged as ${s.block_minutes * 2} minutes.` : `Charged per minute after the first ${s.min_billable_minutes} minutes. The smallest order is ${s.min_billable_minutes} minutes.`}</li>
            <li>{s.script_writing_price_per_block_naira === null ? 'If you only have an idea, we add a script writing fee after we read it.' : `If you only have an idea, we write the script for ${naira(s.script_writing_price_per_block_naira)} per ${s.block_minutes} minutes.`}</li>
            <li>{s.revisions_included === 0 ? 'Changes after delivery are quoted separately.' : `${s.revisions_included === 1 ? 'One round' : `${s.revisions_included} rounds`} of changes after delivery is included.`}</li>
            <li>You pay the full amount before production starts. Pound and dollar figures are approximate; you are charged in naira.</li>
          </ul>
        </div>
        <div data-reveal="right"><QuoteCalculator showPlans /></div>
      </div>
    </section>
    <section className="home-section home-alt">
      <div className="container">
        <span className="eyebrow">MONTHLY PLANS</span>
        <h2 className="home-h2">{s.plans_enabled ? 'Order every month and pay less' : 'Monthly plans are coming soon'}</h2>
        {s.plans_enabled
          ? <><p className="price-copy">Choose how many minutes you need each month. The more minutes and months, the bigger the discount.</p>
            <table className="price-table narrow"><thead><tr><th>Plan length</th><th>Minutes each month</th><th>Discount</th></tr></thead>
              <tbody>{discounts.map(d => <tr key={d.id ?? `${d.months}-${d.min_monthly_minutes}`}><td>{d.months} {d.months === 1 ? 'month' : 'months'} or more</td><td>{d.min_monthly_minutes}+ minutes</td><td>{d.discount_percent}% off</td></tr>)}</tbody></table></>
          : <p className="price-copy">If you need regular content, for example a weekly series, send your first script as a normal project and tell us in the notes. We'll offer you a lower monthly rate.</p>}
      </div>
    </section>
  </>
}
