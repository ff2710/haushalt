// Seitengeruest: eigene Scrollflaeche, Kopfleiste und grosser Titel, der beim
// Scrollen in die Leiste wandert.

import { useState, type ReactNode } from 'react'
import { ChevronRightIcon } from './Icon'

interface Props {
  title: string
  subtitle?: ReactNode
  back?: { label: string; onClick: () => void }
  /** Knoepfe oben rechts. */
  actions?: ReactNode
  children: ReactNode
  /** Zusaetzlicher Platz unten, damit ein Plus-Knopf nichts verdeckt. */
  fab?: boolean
}

export default function Page({ title, subtitle, back, actions, children, fab }: Props) {
  const [scrolled, setScrolled] = useState(false)
  return (
    <div
      onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 34)}
      className="h-full overflow-y-auto overflow-x-hidden overscroll-contain"
    >
      <header
        className={`pt-safe sticky top-0 z-20 transition-colors ${
          scrolled ? 'border-b border-sep bg-bg/90 backdrop-blur-xl' : 'border-b border-transparent bg-bg'
        }`}
      >
        <div className="px-safe mx-auto grid min-h-[2.75rem] max-w-2xl grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="justify-self-start">
            {back && (
              <button type="button" onClick={back.onClick} className="-ml-2 flex min-h-[44px] items-center text-body text-tint">
                <ChevronRightIcon size={22} className="rotate-180" />
                {back.label}
              </button>
            )}
          </div>
          <p aria-hidden className={`truncate text-body font-semibold transition-opacity ${scrolled ? 'opacity-100' : 'opacity-0'}`}>
            {title}
          </p>
          <div className="flex items-center gap-1 justify-self-end">{actions}</div>
        </div>
      </header>
      <div className={`px-safe mx-auto max-w-2xl ${fab ? 'pb-28' : 'pb-8'}`}>
        <h1 className="text-large font-bold tracking-tight text-label">{title}</h1>
        {subtitle && <p className="text-footnote text-label2">{subtitle}</p>}
        <div className="mt-3">{children}</div>
      </div>
    </div>
  )
}
