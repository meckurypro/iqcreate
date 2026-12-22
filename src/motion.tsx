// src/motion.tsx
// Small motion helpers: scroll reveals, a scrolled-header flag and a counting number.
// Everything respects "reduce motion" and costs no extra libraries.
import { useEffect, useRef, useState } from 'react'

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Fades in every [data-reveal] element as it scrolls into view, including ones added later. */
export function useScrollReveal() {
  useEffect(() => {
    const root = document.documentElement
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) return
    root.classList.add('reveal-on')
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
    const watch = (scope: ParentNode) => scope.querySelectorAll('[data-reveal]:not(.in)').forEach(el => io.observe(el))
    watch(document)
    const mo = new MutationObserver(muts => {
      for (const m of muts) m.addedNodes.forEach(n => { if (n instanceof Element) { if (n.matches('[data-reveal]:not(.in)')) io.observe(n); watch(n) } })
    })
    mo.observe(document.body, { childList: true, subtree: true })
    return () => { io.disconnect(); mo.disconnect(); root.classList.remove('reveal-on') }
  }, [])
}

/** True once the page has scrolled past `offset` pixels. */
export function useScrolled(offset = 12) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > offset)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [offset])
  return scrolled
}

/** A number that counts smoothly to its new value. */
export function AnimatedNumber({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(value)
  const current = useRef(value)
  useEffect(() => {
    if (prefersReducedMotion()) { current.current = value; setShown(value); return }
    const start = performance.now()
    const a = current.current
    const dur = 450
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur)
      const v = a + (value - a) * (1 - Math.pow(1 - p, 3))
      current.current = v
      setShown(v)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <>{format(shown)}</>
}

/** Inline style for a staggered reveal delay. */
export const delay = (ms: number) => ({ ['--d' as string]: `${ms}ms` }) as React.CSSProperties
