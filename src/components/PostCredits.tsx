// Post-production, set out like a film's end credits. Shown on the home and services pages.
import { delay } from '../motion'

export const POST_CREDITS = [
  { role: 'Editing', text: 'We cut the scenes together, set the pace and trim anything that drags.' },
  { role: 'Colour grading', text: 'Every shot is graded to one look, so the film feels like a single piece and not a set of clips.' },
  { role: 'Visual effects', text: 'We clean up glitches in the footage and add effects, titles and graphics where the story needs them.' },
  { role: 'Voice-over', text: 'We create narration and character voices to fit the story. You can also upload your own recording after you pay.' },
  { role: 'Sound design', text: 'Voices, background sound and effects are mixed so the dialogue is clear on a phone or a TV.' },
  { role: 'Music', text: 'We score the film to suit its mood. If you have a track you own the rights to, upload it after you pay and we build the film around it.' },
  { role: 'Subtitles', text: 'Tell us when you order and we add subtitles, in English or the language of your film.' },
]

export default function PostCredits() {
  return <dl className="credits">
    {POST_CREDITS.map((c, n) => <div key={c.role} data-reveal style={delay(n * 70)}>
      <dt>{c.role}</dt>
      <dd>{c.text}</dd>
    </div>)}
  </dl>
}
