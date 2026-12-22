// src/components/Layout.tsx
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, LogOut, Menu, X } from 'lucide-react'
import { whatsappLink } from '../lib'
import { signOut, useAuth } from '../auth'
import { useScrolled, useScrollReveal } from '../motion'

const links = [
  { to: '/#how', label: 'How it works' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/samples', label: 'Samples' },
  { to: '/#faq', label: 'FAQ' },
]

/** Scrolls to #section links after navigation, and to the top on page change. */
function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1))
      if (el) { el.scrollIntoView({ behavior: 'smooth' }); return }
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

export default function Layout() {
  const [open, setOpen] = useState(false)
  const { session } = useAuth()
  const scrolled = useScrolled()
  useScrollReveal()
  const navigate = useNavigate()
  const close = () => setOpen(false)
  const leave = async () => { close(); await signOut(); navigate('/', { replace: true }) }
  const account = session
    ? <><NavLink to="/dashboard" className="nav-link" onClick={close}>My projects</NavLink><button type="button" className="nav-link nav-signout" onClick={() => void leave()}><LogOut size={15} /> Sign out</button></>
    : <NavLink to="/signin" className="nav-link" onClick={close}>Sign in</NavLink>
  const cta = <Link className="nav-cta" to={session ? '/dashboard/new' : '/signup'} onClick={close}>Start your film <ArrowRight size={15} /></Link>

  return <>
    <ScrollManager />
    <header className={scrolled || open ? 'site-header scrolled' : 'site-header'}>
      <div className="nav-wrap container">
        <Link to="/" className="brand" onClick={close} aria-label="IQ Create home">
          <span className="brand-mark">IQ<span>.</span></span><span className="brand-name">CREATE</span>
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map(link => <Link key={link.to} to={link.to} className="nav-link">{link.label}</Link>)}
          {account}
        </nav>
        <div className="nav-cta-wrap">{cta}</div>
        <button className="mobile-menu-button" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
      </div>
      {open && <nav className="mobile-nav">{links.map(link => <Link key={link.to} to={link.to} onClick={close}>{link.label}</Link>)}{account}{cta}</nav>}
    </header>
    <main><Outlet /></main>
    <footer className="footer">
      <div className="container footer-top">
        <div><Link to="/" className="brand footer-brand"><span className="brand-mark">IQ<span>.</span></span><span className="brand-name">CREATE</span></Link><p className="footer-line">Your story, made into a film.</p></div>
        <div className="footer-links"><Link to="/pricing">Pricing</Link><Link to="/services">What we make</Link><Link to="/samples">Samples</Link><Link to="/#faq">FAQ</Link>{session ? <><Link to="/dashboard">My projects</Link><button type="button" className="footer-signout" onClick={() => void leave()}>Sign out</button></> : <><Link to="/signin">Sign in</Link><Link to="/signup">Create account</Link></>}</div>
        <div className="footer-contact"><span className="eyebrow">QUESTIONS?</span><a href={whatsappLink()} target="_blank" rel="noreferrer">Chat on WhatsApp</a><span>+234 816 246 5247</span></div>
      </div>
      <div className="container footer-bottom"><span>© {new Date().getFullYear()} IQ Create. A PromptIQ company.</span><div><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link><Link to="/admin" className="footer-admin">Team</Link></div></div>
    </footer>
  </>
}
