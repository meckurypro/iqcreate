// src/components/PasswordInput.tsx
import { useState } from 'react'
import type { InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'

/** A password box with a show / hide button. */
export default function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [shown, setShown] = useState(false)
  return <span className="pw-wrap">
    <input {...props} type={shown ? 'text' : 'password'} />
    <button type="button" className="pw-toggle" onClick={() => setShown(v => !v)} aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown}>
      {shown ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  </span>
}
