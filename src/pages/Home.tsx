// src/pages/Home.tsx
// The landing page, art-directed like a film: a letterboxed opening shot, a reel to browse,
// the process told as scenes, one rate, and a closing shot.
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, FileText, Play } from 'lucide-react'
import QuoteCalculator from '../components/QuoteCalculator'
import { approxForeign, calculateQuote, lengthWords, minimumCharge, naira, useConfig } from '../settings'
import type { Sample } from '../settings'
import { useAuth } from '../auth'
import { whatsappLink } from '../lib'
import { delay, prefersReducedMotion } from '../motion'
import { SamplePlayer, embedUrl } from '../components/Samples'
import { clockLength } from '../videoLength'
import PostCredits from '../components/PostCredits'

const img = (id: string, w = 1800) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=72`

/** Opening-shot stills (free Unsplash photos) until the team uploads its own films. */
const STILLS = [
  { src: img('photo-1526735334552-daff0bd6d53f'), place: 'Lagos, golden hour' },
  { src: img('photo-1606216794074-735e91aa2c92'), place: 'The wedding' },
  { src: img('photo-1781127445118-8140677fdea1'), place: 'On set' },
]

/** Kinds of film we make, shown in the reel when there are no uploaded samples yet. */
const GENRES = [
  { title: 'Weddings and love stories', line: 'Your day, told like a feature film.', src: img('photo-1761211488163-67bc659a8180', 900) },
  { title: 'Family tributes', line: 'For birthdays, anniversaries and remembrance.', src: img('photo-1652300353103-490b43ac8366', 900) },
  { title: 'Short films and series', line: 'Drama, comedy and soap opera episodes.', src: img('photo-1526735334552-daff0bd6d53f', 900) },
  { title: 'Ads and brand films', line: 'For your business, church or event.', src: img('photo-1781127445118-8140677fdea1', 900) },
  { title: 'Music videos', line: 'Any shape of screen, from 9:16 to widescreen.', src: img('photo-1657206117480-46fb29e8374b', 900) },
]

const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')

/** What we make, scrolling past like end credits. */
const FORMATS = ['Short films', 'Web series', 'Soap opera episodes', 'Music videos', 'Brand ads', 'Animated stories', 'YouTube shows', 'Documentaries', 'Wedding and family stories', 'Church and event films']

function FormatStrip() {
  return <div className="formats" aria-label="What we make">
    <div className="formats-track">{[...FORMATS, ...FORMATS].map((f, i) => <span key={i} aria-hidden={i >= FORMATS.length}>{f}</span>)}</div>
  </div>
}

/** The production desk: a script page, the monitor mid-playback and the quote, floating like props on set. */
function ProductionDesk({ price, minutes, days }: { price: string; minutes: number; days: number }) {
  return <div className="desk" aria-hidden="true">
    <div className="desk-glow" />
    <div className="desk-monitor">
      <img src={img('photo-1485846234645-a62644f84728', 1100)} alt="" loading="lazy" />
      <div className="desk-monitor-shade" />
      <span className="desk-play"><Play size={20} fill="currentColor" /></span>
      <div className="desk-progress"><span>Scene 4 of 9</span><Timecode /><div><i /></div></div>
    </div>
    <div className="desk-script">
      <div className="desk-script-top"><FileText size={14} /> script.pdf</div>
      <p className="slug">INT. LAGOS APARTMENT - NIGHT</p>
      <p className="action">Rain on the window. ADA (30s) counts the last of the wedding money twice.</p>
      <p className="char">ADA</p>
      <p className="line">If Mama asks, tell her we're coming home for Christmas.</p>
      <i /><i />
    </div>
    <div className="desk-quote">
      <div className="desk-quote-row"><span>Your quote</span><span className="desk-ok"><Check size={12} /> Confirmed</span></div>
      <strong>{price}</strong>
      <small>{minutes} minutes · ready in about {days} days</small>
      <span className="desk-approve">Approve and pay</span>
    </div>
  </div>
}

/** A running timecode, like the one on a monitor during a take. */
function Timecode() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (prefersReducedMotion()) return
    const t0 = performance.now()
    let raf = 0
    const tick = (t: number) => {
      const s = (t - t0) / 1000 + 12
      if (ref.current) ref.current.textContent = `00:${pad(s / 60)}:${pad(s % 60)}:${pad((s * 24) % 24)}`
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <span ref={ref} className="tc">00:00:12:00</span>
}

function OpeningShot({ loop }: { loop: Sample | null }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (loop || prefersReducedMotion()) return
    const id = window.setInterval(() => setI(n => (n + 1) % STILLS.length), 6500)
    return () => window.clearInterval(id)
  }, [loop])
  return <div className="shot" aria-hidden="true">
    {loop
      ? <video className="shot-media on" src={loop.video_url} poster={loop.poster_url ?? undefined} autoPlay muted loop playsInline />
      : STILLS.map((s, n) => <img key={s.src} className={n === i ? 'shot-media on' : 'shot-media'} src={s.src} alt="" loading={n === 0 ? 'eager' : 'lazy'} />)}
    <div className="shot-grade" />
    <div className="grain" />
    <div className="shot-hud">
      <span className="rec"><i />{loop ? loop.title : STILLS[i].place}</span>
      <Timecode />
    </div>
    {!loop && <div className="shot-scenes">{STILLS.map((s, n) => <i key={s.src} className={n === i ? 'on' : ''} />)}</div>}
  </div>
}

function Faq({ q, children }: { q: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return <div className={open ? 'faq-item open' : 'faq-item'}>
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>{q}<span className="faq-icon"><ChevronDown size={18} /></span></button>
    <div className="faq-answer" aria-hidden={!open}><div>{children}</div></div>
  </div>
}

function Reel({ samples, start }: { samples: Sample[]; start: string }) {
  const [open, setOpen] = useState<Sample | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const nudge = (dir: number) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: 'smooth' })
  return <>
    <div className="reel-track" ref={track}>
      {samples.length > 0
        ? samples.map((x, n) => <button key={x.id ?? n} type="button" className="reel-card" onClick={() => setOpen(x)} data-reveal style={delay(n * 80)} aria-label={`Play ${x.title}`}>
          <div className="reel-frame">
            {x.poster_url ? <img src={x.poster_url} alt="" loading="lazy" /> : !embedUrl(x.video_url) ? <video src={`${x.video_url}#t=0.5`} preload="metadata" muted playsInline /> : <div className="reel-blank" />}
            <span className="reel-play"><Play size={16} fill="currentColor" /></span>
            <span className="reel-no">{pad(n + 1)}</span>
          </div>
          <strong>{x.title}</strong>
          <small>{[x.category, x.aspect_ratio, x.duration_seconds != null ? clockLength(Number(x.duration_seconds)) : ''].filter(Boolean).join(' · ')}</small>
        </button>)
        : GENRES.map((g, n) => <Link key={g.title} to={start} className="reel-card" data-reveal style={delay(n * 80)}>
          <div className="reel-frame">
            <img src={g.src} alt="" loading="lazy" />
            <span className="reel-no">{pad(n + 1)}</span>
          </div>
          <strong>{g.title}</strong>
          <small>{g.line}</small>
        </Link>)}
    </div>
    <div className="container reel-nav">
      <button type="button" onClick={() => nudge(-1)} aria-label="Scroll back"><ArrowLeft size={18} /></button>
      <button type="button" onClick={() => nudge(1)} aria-label="Scroll forward"><ArrowRight size={18} /></button>
    </div>
    {open && <SamplePlayer sample={open} onClose={() => setOpen(null)} />}
  </>
}

export default function Home() {
  const { config } = useConfig()
  const { session } = useAuth()
  const s = config.settings
  const samples = config.samples.filter(x => x.is_active)
  const loop = samples.find(x => !embedUrl(x.video_url) && /\.(mp4|webm|mov)(\?|$)/i.test(x.video_url)) ?? null
  const start = session ? '/dashboard/new' : '/signup'
  const rounds = s.revisions_included === 1 ? 'one round' : `${s.revisions_included} rounds`
  const firstDays = s.turnaround_base_days
  const minCharge = minimumCharge(s)
  const extraDay = s.turnaround_days_per_step === 1 ? 'a day' : `${s.turnaround_days_per_step} days`
  const first = calculateQuote({ minutes: s.turnaround_base_minutes, source: 'client_script' }, config)
  const relaxed = calculateQuote({ minutes: s.turnaround_base_minutes, source: 'client_script', days: 90 }, config)
  const foreignMin = approxForeign(minCharge, s).replace(/^≈\s*/, '').replace(' · ', ' or ')

  const scenes = [
    { title: 'Tell us the story', text: 'Paste a script, or describe your idea in a few lines: who it is about, how it should feel, and the shape of the screen. No script? We write it for you.' },
    { title: 'See your price', text: 'An estimate appears as you type. We read what you sent, then confirm the length, the price in naira and the delivery date.' },
    { title: 'Approve and pay', text: 'Pay in full by card or bank transfer, from Nigeria or abroad. Production starts once the payment clears.' },
    { title: 'Premiere it', text: `Your film arrives in your dashboard. Watch it, ask for ${rounds} of changes if you need them, then download and share.` },
  ]

  return <>
    <section className="opening">
      <OpeningShot loop={loop} />
      <div className="opening-copy container">
        <p className="slate" data-reveal style={delay(0)}>AI film studio<span>A PromptIQ company</span></p>
        <h1 data-reveal style={delay(120)}>Tell us your story. <em>We'll turn it into a&nbsp;film.</em></h1>
      </div>
    </section>

    <section className="opening-foot">
      <div className="container opening-foot-grid">
        <p className="opening-lead" data-reveal style={delay(200)}>Bring a finished script or just an idea. We write the script if you need one, make the film with AI, then edit, colour grade, add the voice-over and mix the sound. You download it from your dashboard.</p>
        <div className="opening-act" data-reveal style={delay(280)}>
          <Link to={start} className="button button-primary button-big">Start your film <ArrowRight size={17} /></Link>
          <a href="#reel" className="quiet-link">Browse the reel <ChevronDown size={16} /></a>
        </div>
        <p className="opening-fine" data-reveal style={delay(340)}>Films from {naira(minCharge)}, about {foreignMin}. The more notice you give, the less you pay. You pay nothing until you approve your quote.</p>
      </div>
      <FormatStrip />
    </section>

    <section className="act" id="reel">
      <div className="container">
        <header className="act-head" data-reveal>
          <span className="act-no">01</span>
          <div>
            <h2 className="act-title">{samples.length ? 'Films we have made' : 'Stories we make'}</h2>
            <p className="act-sub">{samples.length ? 'Tap a film to watch it. Each one started as a client\'s idea or script.' : 'Pick the kind of film you have in mind, and we take it from there.'}</p>
          </div>
        </header>
      </div>
      <Reel samples={samples} start={start} />
      {samples.length > 6 && <div className="container"><Link to="/samples" className="text-link">See every sample <ArrowRight size={15} /></Link></div>}
    </section>

    <section className="act act-paper" id="how">
      <div className="container">
        <div className="how-top">
          <header className="act-head" data-reveal>
            <span className="act-no">02</span>
            <div>
              <h2 className="act-title">From idea to premiere</h2>
              <p className="act-sub">Four scenes. You only appear in the first and the last.</p>
            </div>
          </header>
          <div data-reveal="scale" style={delay(150)}><ProductionDesk price={naira(first.total)} minutes={s.block_minutes} days={first.days} /></div>
        </div>
        <ol className="scenes">
          {scenes.map((x, n) => <li key={x.title} data-reveal="cut" style={delay(n * 110)}>
            <span className="scene-label">Scene {n + 1}</span>
            <h3>{x.title}</h3>
            <p>{x.text}</p>
          </li>)}
        </ol>
      </div>
    </section>

    <section className="act" id="post">
      <div className="container post-stage">
        <header className="act-head act-head-tight" data-reveal="left">
          <span className="act-no">03</span>
          <div>
            <h2 className="act-title">Finished in post</h2>
            <p className="act-sub">AI makes the shots. Our team finishes them into a film you can publish.</p>
            <p className="post-note">Every order goes through full post-production before it reaches you, and the price on your quote already covers it.</p>
          </div>
        </header>
        <div data-reveal="right"><PostCredits /></div>
      </div>
    </section>

    <section className="act act-glow" id="pricing">
      <div className="container price-stage">
        <div data-reveal="left">
          <header className="act-head act-head-tight">
            <span className="act-no">04</span>
            <h2 className="act-title">Priced by length and time</h2>
          </header>
          <p className="big-rate"><strong>{naira(minCharge)}</strong><span>for a {lengthWords(s.min_order_minutes)} film, ready in {firstDays} days</span></p>
          <p className="rate-foreign">About {foreignMin}, paid with any Visa or Mastercard.</p>
          <ul className="rate-notes">
            <li>{lengthWords(s.turnaround_base_minutes)} costs {naira(first.total)} for delivery in {first.days} days, or {naira(relaxed.total)} if you can wait about 3 months.</li>
            <li>Choose the day you need it. Sooner costs more, and every extra week of notice saves you money.</li>
            <li>Minutes count across all your videos, and you can set a different day for each video in a series.</li>
            {s.writing_percent !== null && <li>No script yet? We write it for {s.writing_percent}% on top.</li>}
          </ul>
          <Link to="/pricing" className="text-link">Full pricing <ArrowUpRight size={15} /></Link>
        </div>
        <div data-reveal="right"><QuoteCalculator /></div>
      </div>
    </section>

    <section className="act" id="expect">
      <div className="container">
        <header className="act-head" data-reveal>
          <span className="act-no">05</span>
          <div><h2 className="act-title">Before you order</h2></div>
        </header>
        <dl className="terms">
          <div data-reveal style={delay(0)}><dt>Your script may be adapted</dt><dd>{s.adaptation_notice}</dd></div>
          <div data-reveal style={delay(80)}><dt>Changes after delivery</dt><dd>{s.revisions_included === 0 ? 'Changes after delivery are quoted separately.' : `${rounds[0].toUpperCase()}${rounds.slice(1)} of changes is included. Bigger changes, like a new storyline, are quoted separately.`}</dd></div>
          <div data-reveal style={delay(160)}><dt>If we can't make it</dt><dd>If we decide we can't produce your script after you pay, we refund you in full. Once production starts, you can cancel and get back the part of the work we haven't done. <Link to="/refunds" className="quiet-inline">Refund policy</Link></dd></div>
          <div data-reveal style={delay(240)}><dt>You own the film</dt><dd>When the project is paid in full, the finished film is yours to publish and sell. You must own or have permission for your script, music and any real people in it. <Link to="/terms" className="quiet-inline">Terms</Link></dd></div>
        </dl>
      </div>
    </section>

    <section className="act act-paper" id="faq">
      <div className="container faq-wrap">
        <header className="act-head act-head-tight" data-reveal="left">
          <span className="act-no">06</span>
          <div>
            <h2 className="act-title">Questions</h2>
            <p className="act-sub">Something else? <a className="inline-link" href={whatsappLink()} target="_blank" rel="noreferrer">Ask us on WhatsApp</a>.</p>
          </div>
        </header>
        <div className="faq-list" data-reveal="right">
          <Faq q="I don't have a script. Can you still help?">Yes. Describe your idea in a few lines, who it's about and how it should feel, and we write the script for you.{s.writing_percent !== null && ` Writing adds ${s.writing_percent}% to the production price, and at least ${naira(s.writing_min_naira)}.`}</Faq>
          <Faq q="Is editing included?">Yes. Editing, colour grading, visual effects, voice-over, sound design and music are part of every order, and your quote already includes them. Subtitles are free too if you ask for them when you order.</Faq>
          <Faq q="Can I use my own voice-over or music?">Yes. After you pay, upload your own recording or a track you have the rights to on your project page, and add a note on how to use it. If you don't, we handle both for you.</Faq>
          <Faq q="Can I pay from outside Nigeria?">Yes. You pay in naira with a Visa or Mastercard issued anywhere, or by Nigerian bank transfer. Your bank converts the amount, so the pound and dollar figures we show are only a guide.</Faq>
          <Faq q="How long does it take?">{firstDays} days for anything up to {s.turnaround_base_minutes} minutes, from a 30-second ad to a 15-minute episode. Each extra {s.turnaround_step_minutes} minutes adds {extraDay}, so 30 minutes takes {calculateQuote({ minutes: 30, source: 'client_script' }, config).days} days. Your quote shows the exact date.</Faq>
          <Faq q="Do I need to be technical?">No. If you can write or describe your story, we handle the rest. You don't need to learn any AI tools.</Faq>
          <Faq q="What can you make?">Short films, series and soap opera episodes, ads, music videos, animated stories and YouTube content. Any aspect ratio, including 9:16 for TikTok and Reels.</Faq>
          <Faq q="Will the film match my script exactly?">Mostly, yes. Sometimes AI can't produce a scene well, or a tool refuses some content. When that happens we may rewrite those parts so the story still flows, and we tell you what we changed.</Faq>
          <Faq q="Can I order a series or monthly videos?">Yes. Book the whole run in one order and set a day for each video. The more notice you give for each one, the lower its price, down to half price at about 3 months.</Faq>
        </div>
      </div>
    </section>

    <section className="closing">
      <div className="closing-shot" aria-hidden="true">
        <img src={img('photo-1606216794074-735e91aa2c92')} alt="" loading="lazy" />
        <div className="shot-grade" />
        <div className="grain" />
      </div>
      <div className="container closing-copy" data-reveal>
        <h2>Have a story to tell?</h2>
        <p>Send it today. You see your estimate before you pay anything.</p>
        <Link to={start} className="button button-primary button-big">Start your film <ArrowRight size={17} /></Link>
      </div>
    </section>
  </>
}
