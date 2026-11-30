// Kontostaende — an einer Stelle gerechnet.
//
// Einnahmen plus, Ausgaben minus; der Betrag ist in der DB immer positiv, die
// Richtung steckt in `type`. Gerechnet wird in Cent, damit sich ueber viele
// Buchungen keine Gleitkomma-Reste ansammeln.
//
// Ausnahme Bargeld: dort gilt der selbst gesetzte Stand bzw. die Summe der
// Orte. Ein Geldbeutel fuellt sich nicht aus Buchungen, sondern beim
// Nachschauen.
//
// `transactions` MUSS der vollstaendige Bestand sein (siehe lib/fetchAll.ts).

import type { PfAccount, PfCashLocation, PfTransaction } from '../types'

export function accountBalances(
  accounts: PfAccount[],
  transactions: PfTransaction[],
  cashLocations: PfCashLocation[],
): Map<string, number> {
  const cents = new Map<string, number>()
  const add = (id: string, euro: number) =>
    cents.set(id, (cents.get(id) ?? 0) + Math.round(euro * 100))

  for (const t of transactions) {
    if (!t.account_id) continue
    add(t.account_id, t.type === 'income' ? Number(t.amount) : -Number(t.amount))
  }
  for (const acc of accounts) {
    if (acc.type !== 'bar') continue
    cents.set(acc.id, 0)
    const locs = cashLocations.filter((l) => l.account_id === acc.id)
    if (locs.length > 0) for (const l of locs) add(acc.id, Number(l.amount))
    else add(acc.id, Number(acc.stated_balance ?? 0))
  }

  return new Map([...cents].map(([id, c]) => [id, c / 100]))
}

/** Ausgaben-Summen je Monat ('YYYY-MM') — Grundlage des Prognose-Vorschlags. */
export function expenseTotalsByMonth(
  transactions: PfTransaction[],
): { month: string; total: number }[] {
  const byMonth = new Map<string, number>()
  for (const t of transactions) {
    if (t.type !== 'expense') continue
    const m = t.date.slice(0, 7)
    byMonth.set(m, (byMonth.get(m) ?? 0) + Number(t.amount))
  }
  return [...byMonth].map(([month, total]) => ({ month, total }))
}
