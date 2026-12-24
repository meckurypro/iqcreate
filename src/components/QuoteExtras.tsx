// The parts of a price beyond length and timing: extra characters, styled scenes, locations and thumbnails.
import { naira } from '../settings'
import type { Quote, ThumbnailQuote } from '../settings'

export const thumbnailText = (t: ThumbnailQuote) => {
  const what = t.count === 1 ? 'Thumbnail' : `${t.count} thumbnails`
  if (t.free === 0 || t.charged === 0) return what
  return `${what}, ${t.free} free`
}

/** Rows for the estimate box and the quote: one per charged extra, then thumbnails. */
export default function QuoteExtras({ q, rowClass = 'est-line' }: { q: Quote; rowClass?: string }) {
  const charged = q.effortLines.filter(l => l.charged > 0)
  return <>
    {charged.map(l => <div className={rowClass} key={l.label}><span>{l.label} ({l.count}, {l.included} included)</span><strong>+{naira(l.price)}</strong></div>)}
    {q.thumbnails && <div className={rowClass}><span>{thumbnailText(q.thumbnails)}</span><strong>{q.thumbnails.price ? `+${naira(q.thumbnails.price)}` : 'Free'}</strong></div>}
  </>
}

/** "3 main characters, 8 styled scenes, 4 locations" */
export const countsText = (q: Quote) => q.effortLines.map(l => `${l.count} ${l.label.toLowerCase().replace('main characters', l.count === 1 ? 'main character' : 'main characters').replace('scenes with styled people', l.count === 1 ? 'styled scene' : 'styled scenes').replace('locations', l.count === 1 ? 'location' : 'locations')}`).join(', ')
