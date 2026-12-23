// The IQ Create mark: the IQ tile with the word beside it.
export default function BrandMark({ word = 'CREATE' }: { word?: string }) {
  return <><img className="brand-logo" src="/iq-mark.png" width={34} height={34} alt="" /><span className="brand-name">{word}</span></>
}
