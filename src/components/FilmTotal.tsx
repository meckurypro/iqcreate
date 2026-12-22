// The running time of all the films on a project, next to the minutes quoted.
import { filmTotals, quoteCompare, wordsLength } from '../videoLength'
import type { Timed } from '../videoLength'

export default function FilmTotal({ files, quoted }: { files: Timed[]; quoted: number | null | undefined }) {
  const { seconds, known, unknown } = filmTotals(files)
  if (!known) return unknown ? <p className="film-total">{unknown === 1 ? 'The length of this film isn’t known yet.' : 'The lengths of these films aren’t known yet.'}</p> : null
  return <p className="film-total">
    <strong>Total running time: {wordsLength(seconds)}</strong>
    {known > 1 && <> across {known} films</>}.
    {' '}{quoteCompare(seconds, quoted)}
    {unknown > 0 && <> {unknown === 1 ? 'One item is a link or a file whose length we couldn’t read, so it isn’t counted.' : `${unknown} items are links or files whose length we couldn’t read, so they aren’t counted.`}</>}
  </p>
}
