// src/pages/Home.tsx
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ChevronDown, Play } from 'lucide-react'
import QuoteCalculator from '../components/QuoteCalculator'
import { approxForeign, naira, useConfig } from '../settings'
import type { Sample } from '../settings'
import { useAuth } from '../auth'
import { whatsappLink } from '../lib'

function SampleCard({ sample }: { sample: Sample }) {
  return <a className="sample-card" href={sample.video_url} target="_blank" rel="noreferrer">
    <div className="sample-thumb" style={sample.poster_url ? { backgroundImage: `url(${sample.poster_url})` } : undefined}><span><Play size={18} /></span></div>
    <strong>{sample.title}</strong>
    {sample.category && <small>{sample.category}</small>}
  </a>
}

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return <div className={open ? 'faq-item open' : 'faq-item'}>
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>{q}<ChevronDown size={18} /></button>
    {open && <div className="faq-answer">{children}</div>}
  </div>
}

export default function Home() {
  const { config } = useConfig()
  const { session } = useAuth()
  const s = config.settings
  const samples = config.samples.filter(x => x.is_active)
  const start = session ? '/dashboard/new' : '/signup'

  return <>
    <section className="hero hero-simple">
      <div className="hero-image" aria-hidden="true" />
      <div className="hero-overlay" />
      <div className="container hero-content">
        <div className="hero-kicker"><span className="kicker-line" /> IQ CREATE · A PROMPTIQ COMPANY</div>
        <h1>Send us your script.<br /><em>We make the film.</em></h1>
        <p className="hero-lead">Films, series, ads and music videos made with AI by our production team. You see the price in naira before you pay, and you download the finished film from your dashboard.</p>
        <div className="hero-actions">
          <Link to={start} className="button button-primary">Get a quote <ArrowRight size={16} /></Link>
          <a href="#how" className="button button-ghost">See how it works</a>
        </div>
        <p className="hero-price">From {naira(s.block_price_naira)} per {s.block_minutes} minutes of finished video <span>{approxForeign(s.block_price_naira, s)}</span></p>
      </div>
    </section>

    <section className="home-section" id="how">
      <div className="container">
        <span className="eyebrow">HOW IT WORKS</span>
        <h2 className="home-h2">Four steps from script to finished film</h2>
        <ol className="steps">
          <li><span>1</span><div><h3>Send your script</h3><p>Create an account, then paste or upload your script. Tell us the look you want, the aspect ratio and anything else we should know. No script yet? Describe your idea and we can write it.</p></div></li>
          <li><span>2</span><div><h3>Get your quote</h3><p>You see an estimate straight away. We read your script and confirm the length, the price in naira and the delivery date on your project page.</p></div></li>
          <li><span>3</span><div><h3>Approve and pay</h3><p>Pay the full amount by card or bank transfer. Cards from the UK, US, Canada and Europe work. Production starts once the payment clears.</p></div></li>
          <li><span>4</span><div><h3>Download your film</h3><p>We upload the finished film to your project page. Watch it, ask for the {s.revisions_included === 1 ? 'included round' : `${s.revisions_included} included rounds`} of changes, and download it.</p></div></li>
        </ol>
      </div>
    </section>

    <section className="home-section home-alt" id="pricing">
      <div className="container price-grid">
        <div>
          <span className="eyebrow">PRICING</span>
          <h2 className="home-h2">One simple rate</h2>
          <div className="rate-card">
            <div><strong>{naira(s.block_price_naira)}</strong><span>per {s.block_minutes} minutes of video, from your script</span><small>{approxForeign(s.block_price_naira, s)}</small></div>
            {s.script_writing_price_per_block_naira !== null && <div><strong>+ {naira(s.script_writing_price_per_block_naira)}</strong><span>per {s.block_minutes} minutes if we write the script from your idea</span><small>{approxForeign(s.script_writing_price_per_block_naira, s)}</small></div>}
          </div>
          <p className="price-copy">Minutes are counted across all your videos. Ten 6-minute episodes is 60 minutes, priced the same as one 60-minute film.</p>
          <Link to="/pricing" className="text-link">Full pricing and monthly plans <ArrowRight size={15} /></Link>
        </div>
        <QuoteCalculator />
      </div>
    </section>

    {samples.length > 0 && <section className="home-section" id="samples">
      <div className="container">
        <span className="eyebrow">SAMPLES</span>
        <h2 className="home-h2">Films we have made</h2>
        <div className="sample-grid">{samples.map(x => <SampleCard key={x.id ?? x.title} sample={x} />)}</div>
      </div>
    </section>}

    <section className="home-section" id="expect">
      <div className="container expect-simple">
        <div>
          <span className="eyebrow">BEFORE YOU ORDER</span>
          <h2 className="home-h2">What to expect</h2>
        </div>
        <dl className="expect-dl">
          <div><dt>Your script will be adapted</dt><dd>{s.adaptation_notice}</dd></div>
          <div><dt>Changes after delivery</dt><dd>{s.revisions_included === 0 ? 'Changes after delivery are quoted separately.' : `${s.revisions_included === 1 ? 'One round' : `${s.revisions_included} rounds`} of changes is included. Bigger changes, like a new storyline, are quoted separately.`}</dd></div>
          <div><dt>If we can't make it</dt><dd>If we decide we can't produce your script after you pay, we refund you in full. Once production starts, you can cancel and get back the part of the work we haven't done.</dd></div>
          <div><dt>You own the film</dt><dd>When the project is paid in full, the finished film is yours to publish and sell. You must own or have permission for your script, music and any real people in it.</dd></div>
        </dl>
      </div>
    </section>

    <section className="home-section home-alt" id="faq">
      <div className="container faq-wrap">
        <div><span className="eyebrow">QUESTIONS</span><h2 className="home-h2">Frequently asked</h2><p className="price-copy">Something else? <a className="inline-link" href={whatsappLink()} target="_blank" rel="noreferrer">Ask us on WhatsApp</a>.</p></div>
        <div className="faq-list">
          <Faq q="Can I pay from outside Nigeria?">Yes. Pay in naira with a Visa or Mastercard issued anywhere, or by Nigerian bank transfer. Your bank converts the amount, so the pound or dollar figures we show are only a guide.</Faq>
          <Faq q="How long does it take?">About {s.turnaround_base_days + s.turnaround_days_per_block} days for {s.block_minutes} minutes, plus about {s.turnaround_days_per_block} days for every extra {s.block_minutes} minutes. Your quote shows the exact date.</Faq>
          <Faq q="Do I need to be technical?">No. If you can write or describe your story, we handle the rest. You don't need to learn any AI tools.</Faq>
          <Faq q="What can you make?">Short films, series and soap opera episodes, ads, music videos, animated stories and YouTube content. Any aspect ratio, including 9:16 for TikTok and Reels.</Faq>
          <Faq q="Why won't the film match my script exactly?">AI can't produce some scenes well, and some content is refused by the tools. We rewrite those parts and smooth the story so it flows, and we tell you what we changed.</Faq>
          {s.plans_enabled
            ? <Faq q="Can I order every month?">Yes. Monthly plans give you a set number of minutes each month at a lower rate. See the pricing page.</Faq>
            : <Faq q="Can I order every month?">Monthly plans with a lower rate are coming soon. For now, send each project separately or message us about regular work.</Faq>}
        </div>
      </div>
    </section>

    <section className="closing-simple">
      <div className="container closing-simple-inner">
        <h2>Have a script ready?</h2>
        <Link to={start} className="button button-primary">Get a quote <ArrowRight size={16} /></Link>
      </div>
    </section>
  </>
}
