// Das kleine eingekreiste Fragezeichen. Dezent (grau), aber mit voller
// Tippflaeche.

import { useState } from 'react'
import HelpSheet from './HelpSheet'
import { HELP, type HelpId } from '../../content/help'

export default function HelpButton({
  topic, label, className = '',
}: {
  topic: HelpId
  /** Sichtbarer Text vor dem Fragezeichen, Teil derselben Tippflaeche. */
  label?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-label={`Erklärung: ${HELP[topic].title}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={`hit inline-flex h-7 flex-none items-center justify-center gap-1.5 active:opacity-60 ${label ? 'px-1' : 'w-7'} ${className}`}
      >
        {label && <span className="text-footnote text-label2">{label}</span>}
        <span aria-hidden className="flex h-[1.15rem] w-[1.15rem] items-center justify-center rounded-full border border-label3 text-caption2 font-semibold text-label2">
          ?
        </span>
      </button>
      <HelpSheet topic={open ? topic : null} onClose={() => setOpen(false)} />
    </>
  )
}
