// src/pages/Home.tsx
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BadgeCheck, Check, ChevronDown, Clapperboard, CreditCard, Download, FileText, KeyRound, PenLine, Play, RefreshCcw, ShieldCheck } from 'lucide-react'
import QuoteCalculator from '../components/QuoteCalculator'
import { approxForeign, calculateQuote, naira, useConfig } from '../settings'
import type { Sample } from '../settings'
import { useAuth } from '../auth'
import { whatsappLink } from '../lib'
import { delay } from '../motion'

const formats = ['Short films', 'Web series', 'Soap opera episodes', 'Music videos', 'Brand ads', 'Animated stories', 'YouTube shows', 'Documentaries', 'Wedding and family stories', 'Church and event films']

function HeroVisual({ price, days, minutes }: { price: string; days: number; minutes: number }) {
  return <div className="hv" aria-hidden="true">
    <div className="hv-blob hv-blob-a" />
    <div className="hv-blob hv-blob-b" />
    <div className="hv-frame">
      <img src="https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=1100&q=80" alt="" loading="eager" />
      <div className="hv-frame-shade" />
      <span className="hv-play"><Play size={20} fill="currentColor" /></span>
      <div className="hv-progress"><span>Scene 4 of 9</span><div><i /></div></div>
    </div>
    <div className="hv-card hv-script">
      <div className="hv-card-top"><FileText size={15} /> script.pdf</div>
      <p className="hv-slug">INT. LAGOS APARTMENT · NIGHT</p>
      <i style={{ width: '92%' }} /><i style={{ width: '76%' }} /><i style={{ width: '84%' }} /><i style={{ width: '58%' }} />
    </div>
    <div className="hv-card hv-quote">
      <div className="hv-quote-row"><span>Your quote</span><span className="hv-ok"><Check size={12} /> Confirmed</span></div>
      <strong>{price}</strong>
      <small>{minutes} minutes · ready in about {days} days</small>
      <span className="hv-approve">Approve and pay</span>
    </div>
  </div>
}

function SampleCard({ sample, i }: { sample: Sample; i: number }) {
  return <a className="sample-card" href={sample.video_url} target="_blank" rel="noreferrer" data-reveal style={delay(i * 80)}>
    <div className="sample-thumb" style={sample.poster_url ? { backgroundImage: `url(${sample.poster_url})` } : undefined}><span><Play size={18} fill="currentColor" /></span></div>
    <strong>{sample.title}</strong>
    {sample.category && <small>{sample.category}</small>}
  </a>
}

function Faq({ q, children }: { q: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return <div className={open ? 'faq-item open' : 'faq-item'}>
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>{q}<span className="faq-icon"><ChevronDown size={18} /></span></button>
    <div className="faq-answer" aria-hidden={!open}><div>{children}</div></div>
  </div>
}

export default function Home() {
  const { config } = useConfig()
  const { session } = useAuth()
  const s = config.settings
  const samples = config.samples.filter(x => x.is_active)
  const start = session ? '/dashboard/new' : '/signup'
  const first = calculateQuote({ minutes: s.block_minutes, source: 'client_script' }, config)
  const rounds = s.revisions_included === 1 ? 'one round' : `${s.revisions_included} rounds`

  const steps = [
    { icon: FileText, title: 'Send your script', text: 'Create an account, then paste or upload your script. Tell us the look, the aspect ratio and anything else we should know. No script yet? Describe your idea and we can write it.' },
    { icon: BadgeCheck, title: 'Get your quote', text: 'You see an estimate straight away. We read your script, then confirm the length, the price in naira and the delivery date on your project page.' },
    { icon: CreditCard, title: 'Approve and pay', text: 'Pay the full amount by card or bank transfer. Production starts once the payment clears.' },
    { icon: Download, title: 'Download your film', text: `We upload the finished film to your project page. Watch it, ask for ${rounds} of changes if you need them, then download it.` },
  ]

  return <>
    <section className="hero2">
      <div className="container hero2-grid">
        <div className="hero2-copy">
          <span className="hero2-pill" data-reveal style={delay(0)}><Clapperboard size={14} /> AI film studio · a PromptIQ company</span>
          <h1 data-reveal style={delay(80)}>Send us your script.<br /><em>We make the film.</em></h1>
          <p className="hero2-lead" data-reveal style={delay(160)}>Films, series, ads and music videos made with AI by our production team. You see the price before you pay, and you download the finished film from your dashboard.</p>
          <div className="hero2-actions" data-reveal style={delay(240)}>
            <Link to={start} className="button button-primary button-big">Get a quote <ArrowRight size={17} /></Link>
            <a href="#how" className="button button-ghost button-big">See how it works</a>
          </div>
          <div className="hero2-meta" data-reveal style={delay(320)}>
            <span><Check size={15} /> From <strong>{naira(s.block_price_naira)}</strong> per {s.block_minutes} minutes <em>{approxForeign(s.block_price_naira, s)}</em></span>
            <span><Check size={15} /> Nothing to pay until you approve your quote</span>
          </div>
        </div>
        <div className="hero2-visual" data-reveal="scale" style={delay(200)}><HeroVisual price={naira(first.total)} days={first.days} minutes={s.block_minutes} /></div>
      </div>
      <div className="marquee" aria-label="What we make">
        <div className="marquee-track">{[...formats, ...formats].map((f, i) => <span key={i} aria-hidden={i >= formats.length}>{f}</span>)}</div>
      </div>
    </section>

    <section className="home-section" id="how">
      <div className="container">
        <div className="section-head" data-reveal>
          <span className="eyebrow">How it works</span>
          <h2 className="home-h2">From script to finished film <em>in four steps</em></h2>
        </div>
        <ol className="steps2">
          {steps.map(({ icon: Icon, title, text }, i) => <li key={title} data-reveal style={delay(i * 90)}>
            <div className="step-top"><span className="step-icon"><Icon size={20} /></span><span className="step-no">0{i + 1}</span></div>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>)}
        </ol>
      </div>
    </section>

    <section className="home-section home-warm" id="pricing">
      <div className="container price-grid">
        <div data-reveal="left">
          <span className="eyebrow">Pricing</span>
          <h2 className="home-h2">One simple rate, <em>in naira</em></h2>
          <div className="rate-cards">
            <div className="rate-card2">
              <span>From your script</span>
              <strong>{naira(s.block_price_naira)}</strong>
              <small>per {s.block_minutes} minutes of video · {approxForeign(s.block_price_naira, s)}</small>
            </div>
            {s.script_writing_price_per_block_naira !== null && <div className="rate-card2 rate-card2-alt">
              <span><PenLine size={14} /> We write it from your idea</span>
              <strong>+ {naira(s.script_writing_price_per_block_naira)}</strong>
              <small>per {s.block_minutes} minutes · {approxForeign(s.script_writing_price_per_block_naira, s)}</small>
            </div>}
          </div>
          <p className="price-copy">Minutes are counted across all your videos. Ten 6-minute episodes cost the same as one 60-minute film.</p>
          <Link to="/pricing" className="text-link">Full pricing and monthly plans <ArrowRight size={15} /></Link>
        </div>
        <div data-reveal="right"><QuoteCalculator /></div>
      </div>
    </section>

    {samples.length > 0 && <section className="home-section" id="samples">
      <div className="container">
        <div className="section-head" data-reveal><span className="eyebrow">Samples</span><h2 className="home-h2">Films we have made</h2></div>
        <div className="sample-grid">{samples.map((x, i) => <SampleCard key={x.id ?? x.title} sample={x} i={i} />)}</div>
      </div>
    </section>}

    <section className="home-section" id="expect">
      <div className="container">
        <div className="section-head" data-reveal><span className="eyebrow">Before you order</span><h2 className="home-h2">What to expect</h2></div>
        <div className="expect-grid2">
          <div className="expect-card" data-reveal style={delay(0)}><span className="expect-icon"><PenLine size={18} /></span><h3>Your script will be adapted</h3><p>{s.adaptation_notice}</p></div>
          <div className="expect-card" data-reveal style={delay(90)}><span className="expect-icon"><RefreshCcw size={18} /></span><h3>Changes after delivery</h3><p>{s.revisions_included === 0 ? 'Changes after delivery are quoted separately.' : `${rounds[0].toUpperCase()}${rounds.slice(1)} of changes is included. Bigger changes, like a new storyline, are quoted separately.`}</p></div>
          <div className="expect-card" data-reveal style={delay(180)}><span className="expect-icon"><ShieldCheck size={18} /></span><h3>If we can't make it</h3><p>If we decide we can't produce your script after you pay, we refund you in full. Once production starts, you can cancel and get back the part of the work we haven't done.</p></div>
          <div className="expect-card" data-reveal style={delay(270)}><span className="expect-icon"><KeyRound size={18} /></span><h3>You own the film</h3><p>When the project is paid in full, the finished film is yours to publish and sell. You must own or have permission for your script, music and any real people in it.</p></div>
        </div>
      </div>
    </section>

    <section className="home-section home-soft" id="faq">
      <div className="container faq-wrap">
        <div data-reveal="left"><span className="eyebrow">Questions</span><h2 className="home-h2">Frequently asked</h2><p className="price-copy">Something else? <a className="inline-link" href={whatsappLink()} target="_blank" rel="noreferrer">Ask us on WhatsApp</a>.</p></div>
        <div className="faq-list" data-reveal="right">
          <Faq q="Can I pay from outside Nigeria?">Yes. You pay in naira with a Visa or Mastercard issued anywhere, or by Nigerian bank transfer. Your bank converts the amount, so the pound and dollar figures we show are only a guide.</Faq>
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

    <section className="cta-band">
      <div className="container">
        <div className="cta-panel" data-reveal="scale">
          <div>
            <h2>Have a script ready?</h2>
            <p>Send it today and see your estimate straight away.</p>
          </div>
          <Link to={start} className="button button-primary button-big">Get a quote <ArrowRight size={17} /></Link>
        </div>
      </div>
    </section>
  </>
}
