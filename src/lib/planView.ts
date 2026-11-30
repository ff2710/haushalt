// Fuegt Plan, Check und Buchungen zu dem zusammen, was die Oberflaeche zeigt.
// Rein, ohne Datenbankzugriff.

import type { PfCategory, PfPlan, PfPlanItem, PfRecurringIncome, PfTransaction } from '../types'
import {
  carriedFrom, closeSummary, computeCheck, earlyIncomes, fixedPaidByArea, lastDay, planTotals, plannedPerDay, shiftMonth, trackedByArea,
  type CheckResult, type CloseSummary, type EarlyIncome, type PlanTotals,
} from './plan'

/**
 * Die Posten, wie sie ZUM ZEITPUNKT des gespeicherten Kontostands galten.
 *
 * Was danach passiert ist, steckt noch nicht im Kontostand und darf ihn nicht
 * schoenrechnen:
 *  - spaeter erledigte Vorhaben bleiben reserviert
 *  - spaeter angelegte Ausgaben gelten als offen, spaeter angelegte Einnahmen
 *    nicht als zusaetzlich erwartet
 */
export function itemsAsOf(items: PfPlanItem[], checkedAt: string | null): PfPlanItem[] {
  if (!checkedAt) return items
  const after = (t: string | null) => t !== null && t > checkedAt
  return items.map((i) => {
    if (after(i.created_at) && i.settled === null && !i.done) {
      return i.kind === 'project' ? i : { ...i, settled: i.kind === 'income' }
    }
    return i.kind === 'project' && i.done && after(i.done_at) ? { ...i, done: false } : i
  })
}

/** Buchungen, die im Kontostand schon enthalten sein koennen. */
export function transactionsAsOf(
  transactions: PfTransaction[], date: string, checkedAt: string | null,
): PfTransaction[] {
  return transactions.filter(
    (t) => t.date < date || (t.date === date && (!checkedAt || t.created_at <= checkedAt)),
  )
}

export interface MonthView {
  month: string
  plan: PfPlan | null
  items: PfPlanItem[]
  totals: PlanTotals
  plannedPerDay: number
  /** Gebuchtes je Lebensbereich im ganzen Monat (fuer die Anzeige). */
  tracked: Map<string, number>
  /** Einnahmen des Folgemonats, die in diesem Monat eingehen. */
  early: EarlyIncome[]
  /** null = kein Kontostand eingetragen. */
  check: CheckResult | null
  /** Abschlusszahlen: festgehalten, wenn abgeschlossen; sonst berechnet, sobald
   *  der Stand vom Monatsletzten eingetragen ist. */
  close: CloseSummary | null
}

export function monthView(
  month: string,
  plans: PfPlan[],
  allItems: PfPlanItem[],
  transactions: PfTransaction[],
  categories: PfCategory[],
  incomeTemplates: PfRecurringIncome[] = [],
): MonthView {
  const planOf = (m: string) => plans.find((p) => p.year_month === m) ?? null
  const itemsOf = (p: PfPlan | null) => (p ? allItems.filter((i) => i.plan_id === p.id) : [])
  const plan = planOf(month)
  const items = itemsOf(plan).sort((a, b) => a.position - b.position)
  const next = planOf(shiftMonth(month, 1))
  const early = earlyIncomes(month, items, next ? itemsOf(next) : null, incomeTemplates)

  let check: CheckResult | null = null
  let atEnd: CheckResult | null = null
  if (plan?.check_date) {
    const date = plan.check_date
    const asOf = itemsAsOf(items, plan.checked_at)
    const input = {
      month,
      items: asOf,
      fixedPaid: fixedPaidByArea(asOf, categories, month, date),
      date,
      accounts: plan.check_accounts,
      early,
      earlyOverrides: plan.check_early,
      tracked: trackedByArea(
        transactionsAsOf(transactions, date, plan.checked_at), categories, month, date,
      ),
    }
    check = computeCheck(input)
    if (date === lastDay(month)) atEnd = computeCheck({ ...input, releasePriorities: true })
  }

  const totals = planTotals(items)
  const close =
    plan && plan.close_date && plan.close_free !== null
      ? closeSummary(Number(plan.close_free), Number(plan.close_carried ?? 0), totals.buffer)
      : atEnd
        ? closeSummary(atEnd.free, carriedFrom(planOf(shiftMonth(month, -1)) ?? undefined), totals.buffer)
        : null

  return {
    month,
    plan,
    items,
    totals,
    plannedPerDay: plannedPerDay(items, month),
    tracked: trackedByArea(transactions, categories, month),
    early,
    check,
    close,
  }
}
