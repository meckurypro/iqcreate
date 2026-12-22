// src/pages/SamplesPage.tsx
import { Link } from 'react-router-dom'
import { ArrowRight, Clapperboard } from 'lucide-react'
import { useConfig } from '../settings'
import { useAuth } from '../auth'
import { SampleGallery } from '../components/Samples'

export default function SamplesPage() {
  const { config, ready } = useConfig()
  const { session } = useAuth()
  const samples = config.samples.filter(x => x.is_active)
  return <>
    <section className="page-hero page-hero-short"><div className="container" data-reveal>
      <span className="eyebrow">Samples</span>
      <h1>Films we have <em>made</em></h1>
      <p>Tap any film to watch it. Some are wide for YouTube, some tall for TikTok and Reels, some square.</p>
    </div></section>
    <section className="home-section">
      <div className="container">
        {samples.length > 0 && <SampleGallery samples={samples} />}
        {ready && samples.length === 0 && <div className="empty" data-reveal>
          <Clapperboard size={28} />
          <h2>Our first samples are on the way</h2>
          <p>We're adding finished films here soon. You can still get a quote for your own story today.</p>
          <Link to={session ? '/dashboard/new' : '/signup'} className="button button-primary">Get a quote <ArrowRight size={16} /></Link>
        </div>}
      </div>
    </section>
  </>
}
