// Gemeinsame Bausteine der privaten Unterseiten.

import type { ReactNode } from 'react'
import AddButton from '../ui/AddButton'

export const card   = 'overflow-hidden rounded-xl bg-surface'
export const rowCls = 'flex min-h-[2.75rem] w-full items-center justify-between gap-3 px-4 py-2.5 text-left'

export const sep = <div className="mx-4 h-px bg-sep" />

/** Abschnittskopf: Titel links, das Plus fuer diesen Abschnitt rechts. */
export function SectionHead({
  title,
  add,
}: {
  title: string
  add?: { label: string; onClick: () => void }
}) {
  return (
    <div className="mb-1.5 flex min-h-[1.75rem] items-end justify-between gap-3 px-4">
      <h2 className="text-footnote text-label2">{title}</h2>
      {add && <AddButton onClick={add.onClick} label={add.label} />}
    </div>
  )
}

export function EmptyRow({ children }: { children: ReactNode }) {
  return <div className="px-4 py-[13px] text-subhead text-label2">{children}</div>
}

/** Waagerechter Fortschrittsbalken. `ratio` wird auf 0–1 begrenzt. */
export function Bar({ ratio, className }: { ratio: number; className: string }) {
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-fill/10">
      <span
        className={'block h-full rounded-full ' + className}
        style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }}
      />
    </span>
  )
}

/** Erklaerung auf Wunsch — die Beschriftung darueber muss ohne sie reichen. */
export function Info({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="px-4">
      <summary className="min-h-[2.75rem] cursor-pointer py-2.5 text-footnote text-tint">{title}</summary>
      <p className="pb-2 text-footnote text-label2">{children}</p>
    </details>
  )
}
