// Was der Kontostand-Check aus dem aktuellen Stand und den eigenen Antippern
// macht — fuer die Vorschau und fuers Speichern dieselbe Rechnung.
//
// Das Sheet merkt sich NUR, was selbst angetippt wurde. Alles andere kommt aus
// dem jeweils aktuellen Stand: so ueberschreibt ein lange offenes Sheet keine
// Aenderung eines zweiten Geraets und erfindet keine Haken.

import type { PfPlanItem } from '../types'
import { earlyReceived, isSettled, suggestSettled, type EarlyIncome } from './plan'

export interface CheckDraftInput {
  month: string
  date: string
  closing: boolean
  items: PfPlanItem[]
  early: EarlyIncome[]
  storedEarly: Record<string, boolean>
  /** Selbst angetippt: Posten-id bzw. Schluessel -> Haken. */
  touched: Record<string, boolean>
  touchedEarly: Record<string, boolean>
}

export interface CheckDraft {
  isOn: (item: PfPlanItem) => boolean
  isEarlyOn: (early: EarlyIncome) => boolean
  /** Die Posten, wie sie nach dem Speichern aussaehen — fuer die Vorschau. */
  items: PfPlanItem[]
  early: Record<string, boolean>
  ticks: { id: string; settled: boolean | null }[]
  projects: { id: string; done: boolean }[]
}

/**
 * Gespeicherter Haken: ein bestaetigter bleibt (`true`), auch wenn sein Tag
 * spaeter verschoben wird. Ein bewusst entfernter ist `false`. Was noch nicht
 * faellig ist und niemand angetippt hat, bleibt offen (`null`) und hakt sich
 * spaeter von selbst vor.
 */
const stored = (ticked: boolean, suggested: boolean): boolean | null =>
  ticked ? true : suggested ? false : null

export function checkDraft(i: CheckDraftInput): CheckDraft {
  const isOn = (item: PfPlanItem) => i.touched[item.id] ?? isSettled(item, i.month, i.date)
  const isEarlyOn = (e: EarlyIncome) => i.touchedEarly[e.key] ?? earlyReceived(e, i.date, i.storedEarly)

  // Beim Abschluss sind die Prioritaeten freigegeben; ihre Haken bleiben.
  const relevant = i.items.filter((x) => x.kind !== 'project' && !(i.closing && x.kind === 'area'))
  const values = new Map(
    relevant.map((x) => [x.id, stored(isOn(x), suggestSettled(x, i.month, i.date))]),
  )

  const early = { ...i.storedEarly }
  for (const e of i.early) {
    const value = stored(isEarlyOn(e), e.date <= i.date)
    if (value === null) delete early[e.key]
    else early[e.key] = value
  }

  return {
    isOn,
    isEarlyOn,
    items: i.items.map((x) => {
      if (x.kind === 'project') return { ...x, done: isOn(x) }
      return values.has(x.id) ? { ...x, settled: values.get(x.id)! } : x
    }),
    early,
    // Nur schreiben, was sich aendert.
    ticks: relevant
      .filter((x) => values.get(x.id) !== x.settled)
      .map((x) => ({ id: x.id, settled: values.get(x.id)! })),
    projects: i.items
      .filter((x) => x.kind === 'project' && x.id in i.touched && i.touched[x.id] !== x.done)
      .map((x) => ({ id: x.id, done: i.touched[x.id] })),
  }
}
