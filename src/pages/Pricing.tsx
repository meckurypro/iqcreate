// src/pages/Pricing.tsx
import QuoteCalculator from '../components/QuoteCalculator'
import { approxForeign, calculateQuote, lengthWords, minimumCharge, minutesLabel, naira, useConfig } from '../settings'

export default function Pricing() {
  const { config } = useConfig()
  const s = config.settings
  const examples = [0.5, 3, 5, 15, 30, 60].map(m => ({ m, q: calculateQuote({ minutes: m, source: 'client_script' }, config) }))
  const active = config.discounts.filter(d => d.is_active)
  const planMonths = [...new Set(active.map(d => d.months))].sort((a, b) => a - b)
  const planTiers = [...new Set(active.map(d => d.min_monthly_minutes))].filter(n => n >= s.block_minutes).sort((a, b) => a - b)

  return <>
    <section className="page-hero page-hero-short"><div className="container" data-reveal><span className="eyebrow">PRICING</span><h1>Clear prices <em>in naira</em></h1><p>You pay for the total minutes of finished video, however many separate videos that is. We confirm the price after reading your script, before you pay.</p></div></section>
    <section className="home-section">
      <div className="container price-grid">
        <div>
          <h2 className="home-h2" data-reveal>Examples from your own script</h2>
          <table className="price-table" data-reveal>
            <thead><tr><th>Finished video</th><th>Price</th><th>Ready in about</th></tr></thead>
            <tbody>{examples.map(({ m, q }) => <tr key={m}><td>{m < 1 ? '30 seconds' : `${minutesLabel(m).replace(' min', '')} minutes`}</td><td>{naira(q.total)}<small>{approxForeign(q.total, s)}</small></td><td>{q.days} {q.days === 1 ? 'day' : 'days'}</td></tr>)}</tbody>
          </table>
          <ul className="price-points" data-reveal>
            <li>{s.billing_mode === 'whole_blocks' ? `Charged in blocks of ${s.block_minutes} minutes. A 20-minute order is charged as ${s.block_minutes * 2} minutes.` : `Orders start at ${lengthWords(s.min_order_minutes)} of video. Every order costs at least ${naira(minimumCharge(s))}, which covers up to ${s.min_billable_minutes} minutes. After that you pay per minute.`}</li>
            <li>{`Delivery takes ${s.turnaround_base_days} days for anything up to ${s.turnaround_base_minutes} minutes. Each extra ${s.turnaround_step_minutes} minutes adds ${s.turnaround_days_per_step === 1 ? 'a day' : `${s.turnaround_days_per_step} days`}.`}</li>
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
        <h2 className="home-h2">{s.plans_enabled ? 'Pay upfront, pay less' : 'Monthly plans are coming soon'}</h2>
        {s.plans_enabled
          ? <><p className="price-copy">For regular work, like a weekly series or monthly ads. Choose your minutes each month and how many months to pay for upfront. The bigger the bundle and the longer you commit, the more you save.</p>
            <div className="plan-scroll"><table className="price-table plan-table">
              <thead><tr><th>Minutes each month</th>{planMonths.map(m => <th key={m}>{m === 1 ? '1 month' : `${m} months`} upfront</th>)}</tr></thead>
              <tbody>{planTiers.map(t => <tr key={t}><td>{t}+ minutes<small>{naira(calculateQuote({ minutes: t, source: 'client_script' }, config).total)} a month at the one-off price</small></td>
                {planMonths.map(m => { const q = calculateQuote({ minutes: t, source: 'client_script', plan: true, months: m }, config); return <td key={m}><strong>{q.discountPercent}% off</strong><small>{naira(q.perMonth ?? 0)} a month</small></td> })}</tr>)}</tbody>
            </table></div>
            <ul className="price-points">
              <li>Plans start at {s.block_minutes} minutes a month. You pay for all the months upfront, and the discount comes off the one-off price.</li>
              <li>Minutes you don't use in a month carry over to the next month, then expire.</li>
              <li>Each month's films follow the same delivery times as one-off orders.</li>
              <li>You can stop before a new month starts. We refund the months that haven't started, minus the discount you received on the months used.</li>
            </ul></>
          : <p className="price-copy">If you need regular content, for example a weekly series, send your first script as a normal project and tell us in the notes. We'll offer you a lower monthly rate.</p>}
      </div>
    </section>
  </>
}
