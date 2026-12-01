// Der Monatsplan: reine Rechenfunktionen ohne Datenbankzugriff.
//
//   Puffer       = Einnahmen − Fixkosten − Prioritaeten − Sparen
//   geplant/Tag  = Puffer ÷ Tage des Monats
//   noch/Tag     = (Kontostand + ausstehende Einnahmen − offene Fixkosten
//                   − offene Prioritaeten − offene Sparsumme
//                   − schon eingegangenes Geld des Folgemonats) ÷ Resttage
//
// Ehrlich statt schoengerechnet: Negatives bleibt negativ, Pro-Tag-Werte
// werden abgerundet, und Reserviertes bleibt reserviert, bis es abgehakt oder
// als Buchung erfasst ist.
//
// Intern wird in ganzen Cent gerechnet.

import type {
  PfCategory, PfCheckAccount, PfFixedCost, PfPlanItem, PfPlanItemDraft, PfRecurringIncome,
  PfVariableEstimate,
} from '../types'
import { monthlyContribution, monthIndex, indexToMonth, recurringAmountForMonth } from './forecast'
import { mainCategoryResolver } from './buckets'

const cents = (euro: number | null | undefined): number => Math.round(Number(euro ?? 0) * 100)
const euro = (c: number): number => c / 100
const sum = <T>(list: T[], f: (x: T) => number): number => list.reduce((s, x) => s + f(x), 0)

// ── Kalender ────────────────────────────────────────────────────────────────

export const shiftMonth = (month: string, delta: number): string =>
  indexToMonth(monthIndex(month) + delta)

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export const firstDay = (month: string) => `${month}-01`
export const lastDay = (month: string) => `${month}-${String(daysInMonth(month)).padStart(2, '0')}`

/** Resttage ab `date`, diesen Tag mitgezaehlt. 0, wenn der Monat vorbei ist. */
export function remainingDays(month: string, date: string): number {
  if (date < firstDay(month)) return daysInMonth(month)
  if (date > lastDay(month)) return 0
  return daysInMonth(month) - Number(date.slice(8, 10)) + 1
}

/** Wann ein Posten faellig ist. Ohne Tag steht er beim 1. (Sortierung); der
 *  31. wird gekappt. */
export function itemDate(
  item: Pick<PfPlanItem, 'day' | 'day_prev_month'>,
  month: string,
): string {
  const base = item.day_prev_month ? shiftMonth(month, -1) : month
  const day = Math.min(item.day ?? 1, daysInMonth(base))
  return `${base}-${String(day).padStart(2, '0')}`
}

/** Abschluss ist ab dem letzten Tag des Monats moeglich. */
export const canClose = (month: string, today: string): boolean => today >= lastDay(month)

/** Ab dem 25. wird der naechste Monat angeboten. */
export const offerNextMonth = (today: string, hasNextPlan: boolean): boolean =>
  !hasNextPlan && Number(today.slice(8, 10)) >= 25

// ── Plan ────────────────────────────────────────────────────────────────────

type Amounts = Pick<PfPlanItem, 'kind' | 'amount' | 'pot_id' | 'pot_amount'>

/** Was ein Posten diesen Monat belastet. Beim Vorhaben nur der Teil, der nicht
 *  aus einem Spartopf kommt — nie negativ. */
export function netCents(item: Amounts): number {
  // Ohne Spartopf (etwa weil er geloescht wurde) gibt es keinen Anteil.
  if (item.kind !== 'project' || !item.pot_id) return cents(item.amount)
  return Math.max(0, cents(item.amount) - cents(item.pot_amount))
}
export const netAmount = (item: Amounts): number => euro(netCents(item))

export interface PlanTotals {
  income: number
  fixed: number
  /** Betraege der Lebensbereiche. */
  areas: number
  /** Vorhaben, ohne Topf-Anteile. */
  projects: number
  /** areas + projects */
  priorities: number
  savings: number
  /** Der Rest. Kann negativ sein. */
  buffer: number
}

export function planTotals(items: Amounts[]): PlanTotals {
  const of = (kind: PfPlanItem['kind']) => sum(items.filter((i) => i.kind === kind), netCents)
  const income = of('income')
  const fixed = of('fixed')
  const areas = of('area')
  const projects = of('project')
  const savings = of('saving')
  return {
    income: euro(income),
    fixed: euro(fixed),
    areas: euro(areas),
    projects: euro(projects),
    priorities: euro(areas + projects),
    savings: euro(savings),
    buffer: euro(income - fixed - areas - projects - savings),
  }
}

/** Euro je Tag, auf Cent abgerundet (bei Minus entsprechend weiter ins Minus). */
export const perDay = (amount: number, days: number): number | null =>
  days > 0 ? euro(Math.floor(cents(amount) / days)) : null

export const plannedPerDay = (items: Amounts[], month: string): number =>
  perDay(planTotals(items).buffer, daysInMonth(month)) as number

// ── Haken ───────────────────────────────────────────────────────────────────

type Tickable = Pick<PfPlanItem, 'kind' | 'day' | 'day_prev_month' | 'settled' | 'done'>

/** Vorschlag: Einnahmen, Fixkosten und Sparen gelten ab ihrem Tag als durch.
 *  Lebensbereiche und Vorhaben nie von selbst. Ohne Tag weiss es niemand, dann
 *  gilt der vorsichtige Fall: Ausgaben sind noch offen, Einnahmen werden nicht
 *  noch zusaetzlich erwartet. */
export function suggestSettled(item: Tickable, month: string, date: string): boolean {
  if (item.kind === 'area' || item.kind === 'project') return false
  if (item.day === null) return item.kind === 'income'
  return itemDate(item, month) <= date
}

/** Der geltende Haken: der eigene, sonst der Vorschlag. */
export function isSettled(item: Tickable, month: string, date: string): boolean {
  if (item.kind === 'project') return item.done
  return item.settled ?? suggestSettled(item, month, date)
}

/** Was zu speichern ist: nur eine Abweichung vom Vorschlag. So hakt sich ein
 *  noch nicht faelliger Posten spaeter von selbst vor. */
export const overrideFor = (
  item: Tickable, month: string, date: string, ticked: boolean,
): boolean | null => (ticked === suggestSettled(item, month, date) ? null : ticked)

// ── Einnahmen, die schon fuer den Folgemonat da sind ────────────────────────

type EarlySource = Pick<
  PfPlanItem,
  'id' | 'kind' | 'name' | 'amount' | 'day' | 'day_prev_month' | 'source_income_id'
>


export interface EarlyIncome {
  key: string
  name: string
  amount: number
  /** Wann sie (im laufenden Monat) eingeht. */
  date: string
  /** Im Plan steht kein Tag. */
  undated?: boolean
}

/** Bleibt gleich, egal ob der Folgemonat schon geplant ist. */
export const earlyKey = (item: Pick<PfPlanItem, 'source_income_id' | 'name' | 'day'>): string =>
  item.source_income_id ?? `name:${item.name.trim().toLowerCase()}:${item.day ?? 1}`

/**
 * Einnahmen des Folgemonats, die noch im laufenden Monat eingehen. Gibt es den
 * Folgeplan noch nicht, dient der laufende Plan als Vorlage (ohne "nur dieser
 * Monat").
 */
export function earlyIncomes(
  month: string,
  currentItems: (EarlySource & Pick<PfPlanItem, 'one_off' | 'source_amount'>)[],
  nextItems: EarlySource[] | null,
  templates: PfRecurringIncome[] = [],
): EarlyIncome[] {
  const next = shiftMonth(month, 1)
  // Ohne Folgeplan gilt, was der Vorschlag fuer ihn ergaebe: eine beendete
  // Vorlage faellt weg, eine geaenderte zaehlt mit neuem Betrag.
  const fromCurrent = () =>
    currentItems
      .flatMap((i) => {
        const ri = templates.find((t) => t.id === i.source_income_id)
        if (!ri) return i.one_off ? [] : [i]
        const now = recurringAmountForMonth(ri, next)
        if (now <= 0) return []
        const changed = i.one_off || i.source_amount === null || cents(now) !== cents(i.source_amount)
        return [changed ? { ...i, amount: now } : i]
      })
  const source: EarlySource[] = nextItems ?? fromCurrent()
  return source
    .filter((i) => i.kind === 'income' && i.day_prev_month)
    .map((i) => ({
      key: earlyKey(i),
      name: i.name,
      amount: Number(i.amount),
      date: itemDate(i, shiftMonth(month, 1)),
      ...(i.day === null ? { undated: true } : {}),
    }))
}

export const earlyReceived = (
  early: EarlyIncome, date: string, overrides: Record<string, boolean>,
): boolean => overrides[early.key] ?? early.date <= date

// ── Gebuchtes je Lebensbereich ──────────────────────────────────────────────

/** Ausgaben des Monats bis einschliesslich `upTo`, je Hauptkategorie in Cent. */
export function trackedByArea(
  transactions: { type: 'income' | 'expense'; amount: number; date: string; category_id: string | null }[],
  categories: Pick<PfCategory, 'id' | 'parent_id'>[],
  month: string,
  upTo: string = lastDay(month),
): Map<string, number> {
  const mainOf = mainCategoryResolver(categories)
  const out = new Map<string, number>()
  for (const t of transactions) {
    if (t.type !== 'expense' || !t.date.startsWith(month) || t.date > upTo) continue
    const main = mainOf(t.category_id)
    if (main) out.set(main, (out.get(main) ?? 0) + cents(t.amount))
  }
  return new Map([...out].map(([id, c]) => [id, euro(c)]))
}

export interface AreaState {
  area: PfPlanItem
  projects: PfPlanItem[]
  budget: number
  /** Als Buchung erfasst (ganzer Bereich). */
  tracked: number
  /** Davon gehen vom Bereichsbetrag ab (ohne erledigte Vorhaben). */
  trackedOnBudget: number
  openBudget: number
  openProjects: number
  open: number
}

/**
 * Was ein Lebensbereich noch reserviert.
 *
 * Gebuchtes mindert den Bereichsbetrag. Was zu einem erledigten Vorhaben
 * gehoert, zaehlt dabei nicht noch einmal. Offene Vorhaben bleiben ganz
 * reserviert (ohne Topf-Anteil).
 */
export function areaState(
  area: PfPlanItem, items: PfPlanItem[], tracked: number, date: string, month: string,
  /** Abgehakte Fixkosten derselben Hauptkategorie (fixedPaidByArea). */
  fixedPaid = 0,
): AreaState {
  const projects = items
    .filter((i) => i.kind === 'project' && i.parent_id === area.id)
    .sort((a, b) => a.position - b.position)
  const spentOnDone = sum(projects.filter((p) => p.done), (p) => cents(p.actual_amount ?? p.amount))
  // Was zu Fixkosten oder erledigten Vorhaben gehoert, darf den Bereichsbetrag
  // nicht noch einmal mindern. Ohne Zuordnung Buchung -> Posten ist das im
  // Zweifel zu vorsichtig (z. B. erledigt, aber nie gebucht) — nie zu rosig.
  const onBudget = Math.max(0, cents(tracked) - spentOnDone - cents(fixedPaid))
  const openBudget = isSettled(area, month, date)
    ? 0
    : Math.max(0, cents(area.amount) - onBudget)
  const openProjects = sum(projects.filter((p) => !p.done), netCents)
  return {
    area,
    projects,
    budget: Number(area.amount),
    tracked,
    trackedOnBudget: euro(onBudget),
    openBudget: euro(openBudget),
    openProjects: euro(openProjects),
    open: euro(openBudget + openProjects),
  }
}

/** Abgehakte Fixkosten je Hauptkategorie — ihre Buchungen zaehlen zu den
 *  Fixkosten, nicht zum Lebensbereich. */
export function fixedPaidByArea(
  items: PfPlanItem[],
  categories: Pick<PfCategory, 'id' | 'parent_id'>[],
  month: string,
  date: string,
): Map<string, number> {
  const mainOf = mainCategoryResolver(categories)
  const out = new Map<string, number>()
  for (const i of items) {
    if (i.kind !== 'fixed' || !isSettled(i, month, date)) continue
    const main = mainOf(i.category_id)
    if (main) out.set(main, (out.get(main) ?? 0) + cents(i.amount))
  }
  return new Map([...out].map(([id, c]) => [id, euro(c)]))
}

// ── Kontostand-Check ────────────────────────────────────────────────────────

type Balance = Pick<PfCheckAccount, 'amount' | 'is_credit' | 'pot'>

/** Summe der eingetragenen Staende; offene Kreditkartensalden zaehlen ab.
 *  Ruecklagen sind kein Teil des Kontostands (siehe reservedAmount). */
export function checkBalance(accounts: Balance[]): number {
  return euro(sum(accounts.filter((a) => !a.pot), (a) => (a.is_credit ? -cents(a.amount) : cents(a.amount))))
}

/** Spartopf-Geld, das auf den gezaehlten Konten liegt und nicht frei ist. */
export const reservedAmount = (accounts: Balance[]): number =>
  euro(sum(accounts.filter((a) => a.pot), (a) => cents(a.amount)))

/**
 * Die Spartoepfe als Eintraege der Kontostand-Momentaufnahme — auch leere, damit
 * spaeter erkennbar ist, dass Ruecklagen schon beruecksichtigt wurden.
 *
 * Ob ein Topf auf den gezaehlten Konten liegt:
 *  - der eigene Antipper
 *  - bei verknuepftem Konto: ob dieses gezaehlt wird. Wurde davon abgewichen,
 *    gilt die eigene Wahl weiter, solange der Topf an diesem Konto haengt.
 *  - ohne Konto: die letzte Antwort; noch nie gefragt = reserviert (nie zu rosig)
 *
 * is_credit = true: auch ein noch nicht neu geladenes Geraet zieht den Betrag
 * dann ab statt ihn dazuzuzaehlen.
 */
export function potReserves(
  pots: { id: string; name: string; current_amount: number; account_id: string | null }[],
  countedAccounts: string[],
  /** Fruehere Momentaufnahmen, die juengste zuerst. */
  history: PfCheckAccount[][],
  touched: Record<string, boolean>,
): PfCheckAccount[] {
  const lastEntry = (id: string) => {
    for (const snapshot of history) {
      const entry = snapshot.find((a) => a.pot && a.account_id === id)
      if (entry) return entry
    }
    return undefined
  }
  return pots.map((p) => {
    const last = lastEntry(p.id)
    const byAccount = p.account_id ? countedAccounts.includes(p.account_id) : null
    const kept = byAccount !== null && last?.override === true && last.link === p.account_id
    const remembered =
      byAccount === null ? (last?.counted ?? true) : kept ? Boolean(last!.counted) : byAccount
    const counted = touched[p.id] ?? remembered
    // Eine eigene Wahl entsteht durch Abweichen; wer auf den Vorschlag
    // zurueckschaltet, gibt sie auf.
    const override =
      byAccount !== null && (p.id in touched ? counted !== byAccount : kept || counted !== byAccount)
    return {
      account_id: p.id,
      name: p.name,
      amount: counted ? Number(p.current_amount) : 0,
      is_credit: true,
      pot: true,
      counted,
      ...(override ? { override: true, link: p.account_id! } : {}),
    }
  })
}

/** Der Kalendertag eines Zeitstempels auf diesem Geraet (nicht in UTC). */
const localDay = (timestamp: string) => {
  const d = new Date(timestamp)
  const two = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

/**
 * Die Spartopf-Staende, die zum Kontostand passen:
 *  - Wird ein erledigtes Vorhaben im selben Schritt wieder geoeffnet, geht sein
 *    Abzug zurueck in den Topf.
 *  - Beim Stand vom Monatsletzten zaehlen Abbuchungen nicht, die danach fuer
 *    Vorhaben eines SPAETEREN Monats passiert sind.
 */
export function potsForCheck<P extends { id: string; current_amount: number }>(
  pots: P[],
  items: Pick<PfPlanItem, 'id' | 'plan_id' | 'pot_booked_amount' | 'pot_booked_pot_id' | 'done_at'>[],
  reopened: ReadonlySet<string>,
  /** Plaene spaeterer Monate. */
  laterPlans: ReadonlySet<string> = new Set(),
  /** Tag des Kontostands; Abbuchungen bis dahin bleiben. */
  date = '',
): P[] {
  const back = new Map<string, number>()
  for (const i of items) {
    if (!i.pot_booked_pot_id || i.pot_booked_amount === null) continue
    const later = laterPlans.has(i.plan_id) && i.done_at !== null && localDay(i.done_at) > date
    if (reopened.has(i.id) || later)
      back.set(i.pot_booked_pot_id, (back.get(i.pot_booked_pot_id) ?? 0) + cents(i.pot_booked_amount))
  }
  return pots.map((p) =>
    back.has(p.id) ? { ...p, current_amount: euro(cents(p.current_amount) + back.get(p.id)!) } : p,
  )
}

export interface CheckInput {
  month: string
  items: PfPlanItem[]
  /** Tag des Kontostands. */
  date: string
  accounts: PfCheckAccount[]
  early: EarlyIncome[]
  earlyOverrides: Record<string, boolean>
  /** trackedByArea(…, month, date) */
  tracked: Map<string, number>
  /** fixedPaidByArea(…) */
  fixedPaid?: Map<string, number>
  /** Monatsende: Nicht Ausgegebenes aus den Prioritaeten ist nicht mehr
   *  reserviert. */
  releasePriorities?: boolean
}

export interface CheckResult {
  balance: number
  /** Ruecklagen auf den gezaehlten Konten. */
  reserved: number
  pendingIncome: number
  openFixed: number
  openPriorities: number
  openSavings: number
  /** Schon da, gehoert aber dem Folgemonat. */
  earlyForNext: number
  /** Was wirklich frei ist. Kann negativ sein. */
  free: number
  daysLeft: number
  perDay: number | null
}

export function computeCheck(input: CheckInput): CheckResult {
  const { month, items, date } = input
  const open = (kind: PfPlanItem['kind']) =>
    sum(items.filter((i) => i.kind === kind && !isSettled(i, month, date)), netCents)

  const priorities = input.releasePriorities
    ? 0
    : sum(
        items.filter((i) => i.kind === 'area'),
        (a) =>
          cents(
            areaState(
              a, items, input.tracked.get(a.category_id ?? '') ?? 0, date, month,
              input.fixedPaid?.get(a.category_id ?? '') ?? 0,
            ).open,
          ),
      )

  const balance = cents(checkBalance(input.accounts))
  const pendingIncome = open('income')
  const openFixed = open('fixed')
  const openSavings = open('saving')
  const earlyForNext = sum(
    input.early.filter((e) => earlyReceived(e, date, input.earlyOverrides)),
    (e) => cents(e.amount),
  )
  const reserved = cents(reservedAmount(input.accounts))
  const free = balance - reserved + pendingIncome - openFixed - priorities - openSavings - earlyForNext
  const daysLeft = remainingDays(month, date)

  return {
    balance: euro(balance),
    reserved: euro(reserved),
    pendingIncome: euro(pendingIncome),
    openFixed: euro(openFixed),
    openPriorities: euro(priorities),
    openSavings: euro(openSavings),
    earlyForNext: euro(earlyForNext),
    free: euro(free),
    daysLeft,
    perDay: perDay(euro(free), daysLeft),
  }
}

// ── Monatsabschluss ─────────────────────────────────────────────────────────

/** Was nach einem Abschluss auf dem Konto liegen blieb (fuer den Folgemonat). */
export function carriedFrom(
  prev: { close_free: number | null; close_pot_amount: number | null } | undefined,
): number {
  if (!prev || prev.close_free === null) return 0
  return euro(cents(prev.close_free) - cents(prev.close_pot_amount))
}

export interface CloseSummary {
  free: number
  /** Was schon vor dem Monat da war. null = unbekannt (kein frueherer Stand). */
  carried: number | null
  /** Seit dem frueheren Stand uebrig: frei minus Mitgebrachtes. */
  fromMonth: number
  plannedBuffer: number
  /** Hoechstens so viel kann in einen Spartopf. */
  bookable: number
}

export function closeSummary(free: number, carried: number | null, plannedBuffer: number): CloseSummary {
  const fromMonth = cents(free) - cents(carried)
  return {
    free,
    carried,
    fromMonth: euro(fromMonth),
    plannedBuffer,
    bookable: euro(Math.max(0, Math.min(fromMonth, cents(free)))),
  }
}

/** Der juengste spaetere Monat mit Abschluss. Solange es ihn gibt, bleibt
 *  `month` wie er ist: spaetere Abschluesse bauen darauf auf. */
export function laterClose(
  plans: { year_month: string; close_date: string | null }[], month: string,
): string | null {
  return plans
    .filter((p) => p.year_month > month && p.close_date)
    .reduce<string | null>((a, p) => (a && a > p.year_month ? a : p.year_month), null)
}

// ── Vorschlag fuer einen Monat ──────────────────────────────────────────────

/** Die Start-Lebensbereiche fuer den allerersten Plan — nur Namen. */
export const START_AREAS = [
  'Freunde und Ausgehen',
  'Zugtickets und Reisen',
  'Gastro',
  'Gesundheit und Drogerie',
  'Klamotten und Accessoires',
  'Haushalt',
  'Hobbys',
] as const

export const ESTIMATE_GROUP = 'Schätzposten'
export const SAVING_NAME = 'Sparen'

export interface Templates {
  incomes: PfRecurringIncome[]
  fixedCosts: PfFixedCost[]
  estimates: PfVariableEstimate[]
  categories: PfCategory[]
}

type NewId = () => string

const draft = (
  id: string, kind: PfPlanItem['kind'], name: string, amount: number,
  extra: Partial<PfPlanItemDraft> = {},
): PfPlanItemDraft => ({
  id, kind, name, amount,
  day: null, day_prev_month: false, group_name: '', one_off: false,
  category_id: null, parent_id: null, pot_id: null, pot_amount: null, planned_date: null,
  source_fixed_cost_id: null, source_income_id: null, source_estimate_id: null,
  source_amount: null, position: 0,
  ...extra,
})

const contribution = (fc: PfFixedCost, month: string) =>
  euro(cents(monthlyContribution(fc, month)))

function incomeDraft(ri: PfRecurringIncome, amount: number, id: string) {
  return draft(id, 'income', ri.name || 'Einnahme', amount, {
    source_income_id: ri.id, source_amount: amount, category_id: ri.category_id,
  })
}

function fixedDraft(fc: PfFixedCost, amount: number, categories: PfCategory[], id: string) {
  return draft(id, 'fixed', fc.name, amount, {
    group_name: categories.find((c) => c.id === fc.category_id)?.name ?? '',
    source_fixed_cost_id: fc.id,
    source_amount: amount,
    category_id: fc.category_id,
  })
}

function estimateDraft(e: PfVariableEstimate, id: string) {
  return draft(id, 'fixed', e.name, Number(e.amount), {
    group_name: ESTIMATE_GROUP, source_estimate_id: e.id, source_amount: Number(e.amount),
  })
}

const numbered = (items: PfPlanItemDraft[]) => items.map((i, position) => ({ ...i, position }))

type SourceKey = 'source_income_id' | 'source_fixed_cost_id' | 'source_estimate_id'
const SOURCE_KEYS: SourceKey[] = ['source_income_id', 'source_fixed_cost_id', 'source_estimate_id']

export const sourceOf = (i: Pick<PfPlanItem, SourceKey>): string | null =>
  i.source_income_id ?? i.source_fixed_cost_id ?? i.source_estimate_id

/** Jede Vorlage, die in diesem Monat zaehlt, noch nicht vertreten ist und
 *  nicht bewusst entfernt wurde. */
function missingFromTemplates(
  month: string, have: PfPlanItemDraft[], dismissed: Set<string>, t: Templates, newId: NewId,
): PfPlanItemDraft[] {
  const present = new Set(have.map(sourceOf).filter(Boolean))
  const wanted = (id: string) => !present.has(id) && !dismissed.has(id)
  const out: PfPlanItemDraft[] = []
  for (const ri of t.incomes) {
    const amount = recurringAmountForMonth(ri, month)
    if (amount > 0 && wanted(ri.id)) out.push(incomeDraft(ri, amount, newId()))
  }
  for (const fc of t.fixedCosts) {
    const amount = contribution(fc, month)
    if (amount > 0 && wanted(fc.id)) out.push(fixedDraft(fc, amount, t.categories, newId()))
  }
  for (const e of t.estimates) {
    if (Number(e.amount) > 0 && wanted(e.id)) out.push(estimateDraft(e, newId()))
  }
  return out
}

/** Der allererste Plan: aus Einnahmen, Fixkosten, Schaetzposten, Kategorien. */
export function proposeFirstPlan(month: string, t: Templates, newId: NewId): PfPlanItemDraft[] {
  const items = missingFromTemplates(month, [], new Set(), t, newId)

  // Steckt in einer Hauptkategorie schon etwas in den Fixkosten, darf ihr
  // Budget das nicht noch einmal zaehlen.
  const mainOf = mainCategoryResolver(t.categories)
  const inFixed = new Map<string, number>()
  for (const fc of t.fixedCosts) {
    const main = mainOf(fc.category_id)
    if (main) inFixed.set(main, (inFixed.get(main) ?? 0) + cents(contribution(fc, month)))
  }
  const budgetLeft = (c: PfCategory) =>
    euro(Math.max(0, cents(c.monthly_budget) - (inFixed.get(c.id) ?? 0)))

  const mains = t.categories.filter((c) => c.type === 'expense' && !c.parent_id)
  const taken = new Set<string>()
  for (const name of START_AREAS) {
    const cat = mains.find((c) => c.name.trim().toLowerCase() === name.toLowerCase())
    if (cat) taken.add(cat.id)
    items.push(draft(newId(), 'area', cat?.name ?? name, cat ? budgetLeft(cat) : 0, {
      category_id: cat?.id ?? null,
    }))
  }
  // Wer schon Budgets gepflegt hat, findet sie wieder — ausser die Kategorie
  // gehoert zu den Fixkosten.
  for (const c of mains) {
    if (!taken.has(c.id) && !inFixed.get(c.id) && budgetLeft(c) > 0) {
      items.push(draft(newId(), 'area', c.name, budgetLeft(c), { category_id: c.id }))
    }
  }

  items.push(draft(newId(), 'saving', SAVING_NAME, 0))
  return numbered(items)
}

/** Was die Vorlage eines Postens in diesem Monat ergibt. 0 = zaehlt nicht
 *  (mehr), null = der Posten hat keine Vorlage. */
export function templateAmount(
  i: Pick<PfPlanItem, SourceKey>, month: string, t: Omit<Templates, 'categories'>,
): number | null {
  if (i.source_income_id) {
    const ri = t.incomes.find((x) => x.id === i.source_income_id)
    return ri ? recurringAmountForMonth(ri, month) : 0
  }
  if (i.source_fixed_cost_id) {
    const fc = t.fixedCosts.find((x) => x.id === i.source_fixed_cost_id)
    return fc ? contribution(fc, month) : 0
  }
  if (i.source_estimate_id) {
    return Number(t.estimates.find((x) => x.id === i.source_estimate_id)?.amount ?? 0)
  }
  return null
}

/** Vorlagen, die in diesem Monat zaehlen und nicht im Plan stehen — zum
 *  (Wieder-)Aufnehmen von Hand. */
export const availableFromTemplates = (
  month: string, have: PfPlanItemDraft[], t: Templates, newId: NewId,
): PfPlanItemDraft[] => missingFromTemplates(month, have, new Set(), t, newId)

/**
 * Vorschlag aus dem Vormonat: alles wird uebernommen, ausser erledigten
 * Vorhaben und "nur dieser Monat". Vorlagen (Einnahmen, Fixkosten,
 * Schaetzposten) greifen nur, wo sich an ihnen selbst etwas geaendert hat:
 *  - Vorlage geaendert -> neuer Betrag, sonst bleibt die eigene Anpassung
 *  - "Betrag nur in diesem Monat" (source_amount = null) -> wieder der Betrag
 *    der Vorlage
 *  - Vorlage zaehlt in diesem Monat nicht oder gibt es nicht mehr -> faellt weg
 *  - Vorlage zaehlt und fehlt -> kommt dazu, ausser sie wurde bewusst aus
 *    einem Plan entfernt (`dismissed`, siehe dismissedAfterEdit)
 */
export function proposeNextPlan(
  month: string, previous: PfPlanItem[], dismissed: string[], t: Templates, newId: NewId,
): PfPlanItemDraft[] {
  const sorted = [...previous].sort((a, b) => a.position - b.position)
  const openProjects = sorted.filter((p) => p.kind === 'project' && !p.done && !p.one_off)
  const idMap = new Map<string, string>()
  const items: PfPlanItemDraft[] = []

  for (const old of sorted) {
    if (old.kind === 'project') continue
    // Ein einmaliger Bereich mit offenen Vorhaben bleibt als Huelle bestehen,
    // sonst verschwaenden die Vorhaben still.
    const shell = old.kind === 'area' && old.one_off && openProjects.some((p) => p.parent_id === old.id)
    // Bei einem Posten aus einer Vorlage heisst "nur dieser Monat": nur der
    // Betrag. Er bleibt mit Tag und Gruppe, zum Betrag der Vorlage.
    const templated = sourceOf(old) !== null
    if (old.one_off && !shell && !templated) continue
    let amount = shell ? 0 : Number(old.amount)
    let sourceAmount = old.source_amount === null || old.one_off ? null : Number(old.source_amount)
    const master = templateAmount(old, month, t)
    if (master !== null) {
      if (master <= 0) continue
      if (sourceAmount === null || cents(master) !== cents(sourceAmount)) amount = master
      sourceAmount = master
    }
    const id = newId()
    idMap.set(old.id, id)
    items.push({ ...toDraft(old), id, amount, source_amount: sourceAmount, one_off: shell || templated ? false : old.one_off })
  }

  // Offene Vorhaben wandern mit.
  for (const p of openProjects) {
    const parent = idMap.get(p.parent_id ?? '')
    if (!parent) continue
    const stale = p.planned_date !== null && p.planned_date < firstDay(month)
    items.push({ ...toDraft(p), id: newId(), parent_id: parent, planned_date: stale ? null : p.planned_date })
  }

  items.push(...missingFromTemplates(month, items, new Set(dismissed), t, newId))

  if (!items.some((i) => i.kind === 'saving'))
    items.push(draft(newId(), 'saving', SAVING_NAME, 0))
  return numbered(items)
}

/**
 * Welche Vorlagen bewusst nicht im Plan sind: die bisherigen, plus alles, was
 * beim Bearbeiten entfernt wurde. Wieder Aufgenommenes faellt heraus.
 */
export function dismissedAfterEdit(
  before: PfPlanItemDraft[], after: PfPlanItemDraft[], dismissed: string[],
): string[] {
  const kept = new Set(after.flatMap((i) => SOURCE_KEYS.map((k) => i[k])).filter(Boolean))
  const all = new Set(dismissed)
  for (const i of before) {
    const id = sourceOf(i)
    if (id) all.add(id)
  }
  return [...all].filter((id) => !kept.has(id)).sort()
}

/** Nur die planbaren Felder eines gespeicherten Postens. */
export function toDraft(i: PfPlanItem | PfPlanItemDraft): PfPlanItemDraft {
  return draft(i.id, i.kind, i.name, Number(i.amount), {
    day: i.day,
    day_prev_month: i.day_prev_month,
    group_name: i.group_name,
    one_off: i.one_off,
    category_id: i.category_id,
    parent_id: i.parent_id,
    pot_id: i.pot_id,
    pot_amount: i.pot_amount === null ? null : Number(i.pot_amount),
    planned_date: i.planned_date,
    source_fixed_cost_id: i.source_fixed_cost_id,
    source_income_id: i.source_income_id,
    source_estimate_id: i.source_estimate_id,
    source_amount: i.source_amount === null ? null : Number(i.source_amount),
    position: i.position,
  })
}
