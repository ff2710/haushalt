// Darstellung des gemeinsamen Saldos und Vorschlag fuer den Ausgleich.
// Gerechnet wird ausschliesslich mit computeBalance (lib/utils.ts) — hier
// wird das Ergebnis nur gelesen.

import type { Person } from '../types'

export const other = (p: Person): Person => (p === 'A' ? 'B' : 'A')

/**
 * Unter einem Cent gibt es nichts zu ueberweisen. Haelften ungerader Betraege
 * koennen einen halben Cent uebrig lassen.
 */
export const isSettled = (net: number): boolean => Math.abs(net) < 0.01 - 1e-9

/** Wer wem wie viel schuldet; null = ausgeglichen. `net > 0`: B schuldet A. */
export function openDebt(net: number): { from: Person; to: Person; amount: number } | null {
  if (isSettled(net)) return null
  const from: Person = net > 0 ? 'B' : 'A'
  return { from, to: other(from), amount: Math.round(Math.abs(net) * 100) / 100 }
}
