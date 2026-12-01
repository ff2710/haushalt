// Zusammenspiel von Plan, Kontostand und Buchungen. Betraege erfunden.
import { describe, expect, it } from 'vitest'
import { laterClose } from './plan'
import { monthView } from './planView'
import type { PfCategory, PfPlan, PfPlanItem, PfPlanItemKind, PfTransaction } from '../types'

const CHECKED = '2027-03-10T12:00:00+00:00'
const BEFORE = '2027-03-01T08:00:00+00:00'
const AFTER = '2027-03-12T08:00:00+00:00'

let n = 0
const item = (kind: PfPlanItemKind, amount: number, extra: Partial<PfPlanItem> = {}): PfPlanItem => ({
  id: `i${++n}`, owner_id: 'u', plan_id: 'm3', kind, name: kind, amount,
  day: null, day_prev_month: false, group_name: '', one_off: false, category_id: null,
  parent_id: null, pot_id: null, pot_amount: null, planned_date: null,
  source_fixed_cost_id: null, source_income_id: null, source_estimate_id: null, source_amount: null,
  settled: null, done: false, done_at: null, actual_amount: null, pot_booked_amount: null, pot_booked_pot_id: null,
  position: n, created_at: BEFORE, ...extra,
})
const plan = (month: string, extra: Partial<PfPlan> = {}): PfPlan => ({
  id: 'm' + Number(month.slice(5)), owner_id: 'u', year_month: month, planned_income: 0,
  planned_expense: 0, notes: '', check_date: null, checked_at: null, check_accounts: [],
  check_early: {}, close_date: null, close_free: null, close_carried: null, close_pot_id: null,
  close_pot_amount: null, revision: 0, dismissed_sources: [], created_at: BEFORE, ...extra,
})
const checked = plan('2027-03', {
  check_date: '2027-03-10', checked_at: CHECKED,
  check_accounts: [{ account_id: 'g', name: 'Giro', amount: 1000, is_credit: false }],
})
const cats = [{ id: 'cat', parent_id: null }] as PfCategory[]
const tx = (amount: number, date: string, created_at = BEFORE) =>
  ({ id: `t${++n}`, type: 'expense', amount, date, category_id: 'cat', created_at }) as PfTransaction
const view = (items: PfPlanItem[], transactions: PfTransaction[] = [], p = checked) =>
  monthView('2027-03', [p], items, transactions, cats)

describe('Monatsansicht', () => {
  it('ohne Plan: nichts zu zeigen', () => {
    const v = monthView('2027-03', [], [], [], [])
    expect(v.plan).toBeNull()
    expect(v.check).toBeNull()
    expect(v.totals.buffer).toBe(0)
  })
  it('ohne Kontostand: nur der Plan', () => {
    const v = view([item('income', 100)], [], plan('2027-03'))
    expect(v.check).toBeNull()
    expect(v.plannedPerDay).toBe(3.22)
  })
  it('laesst ein nach dem Kontostand erledigtes Vorhaben reserviert', () => {
    const area = item('area', 0, { id: 'a' })
    const project = (done_at: string) => item('project', 100, { parent_id: 'a', done: true, done_at })
    expect(view([area, project(AFTER)]).check!.free).toBe(900)
    expect(view([area, project(CHECKED)]).check!.free).toBe(1000)
  })
  it('rechnet nachtraeglich angelegte Posten vorsichtig', () => {
    const newFixed = item('fixed', 50, { day: 1, created_at: AFTER })
    const newIncome = item('income', 500, { day: 28, created_at: AFTER })
    expect(view([newFixed, newIncome]).check!.free).toBe(950)
  })
  it('zaehlt nur Buchungen, die im Kontostand stecken koennen', () => {
    const area = item('area', 300, { category_id: 'cat' })
    const v = view([area], [tx(50, '2027-03-09'), tx(20, '2027-03-10', AFTER), tx(40, '2027-03-12', AFTER)])
    expect(v.check!.openPriorities).toBe(250)
    expect(v.tracked.get('cat')).toBe(110)
  })
  it('zieht das Gehalt fuer April ab, auch wenn der April schon geplant ist', () => {
    const april = plan('2027-04')
    const salary = item('income', 800, { plan_id: 'm4', day: 9, day_prev_month: true, source_income_id: 'ri' })
    const v = monthView('2027-03', [checked, april], [salary], [], cats)
    expect(v.early).toEqual([{ key: 'ri', name: 'income', amount: 800, date: '2027-03-09' }])
    expect(v.check!.free).toBe(200)
  })
})

describe('Abschlusszahlen', () => {
  const endCheck = plan('2027-03', {
    check_date: '2027-03-31', checked_at: '2027-03-31T20:00:00+00:00',
    check_accounts: [{ account_id: 'g', name: 'Giro', amount: 500, is_credit: false }],
  })
  const items = [item('area', 300), item('fixed', 40, { settled: false })]

  it('gibt es erst mit dem Stand vom Monatsletzten', () => {
    expect(view(items).close).toBeNull()
    expect(view(items, [], endCheck).close).toMatchObject({ free: 460, carried: null, fromMonth: 460 })
  })
  it('zieht ab, was aus dem Vormonat liegen geblieben ist', () => {
    const feb = plan('2027-02', { close_date: '2027-02-28', close_free: 200, close_pot_amount: 50 })
    const v = monthView('2027-03', [feb, endCheck], items, [], cats)
    expect(v.close).toMatchObject({ free: 460, carried: 150, fromMonth: 310, bookable: 310 })
  })
  it('bleibt nach dem Abschluss bei den festgehaltenen Zahlen', () => {
    const done = { ...endCheck, close_date: '2027-04-01', close_free: 90, close_carried: 10 }
    expect(view(items, [], done).close).toMatchObject({ free: 90, fromMonth: 80 })
  })
  it('ueberspringt Monate ohne Endstand und merkt sich die Quelle', () => {
    const jan = plan('2027-01', { close_date: '2027-01-31', close_free: 200 })
    const feb = plan('2027-02')
    const v = monthView('2027-03', [jan, feb, endCheck], items, [], cats)
    expect(v.close).toMatchObject({ carried: 200, fromMonth: 260, bookable: 260 })
    expect(v.carriedMonth).toBe('2027-01')
  })
  it('nimmt den Endstand eines nie abgeschlossenen Monats', () => {
    const feb = plan('2027-02', {
      check_date: '2027-02-28', checked_at: '2027-02-28T20:00:00+00:00',
      check_accounts: [{ account_id: 'g', name: 'Giro', amount: 100, is_credit: false }],
    })
    const v = monthView('2027-03', [feb, endCheck], items, [], cats)
    expect(v.close).toMatchObject({ carried: 100, fromMonth: 360 })
    expect(v.carriedMonth).toBe('2027-02')
  })
  it('rechnet ueber drei Monate mit Topfbuchung nichts doppelt', () => {
    const jan = plan('2027-01', { close_date: '2027-01-31', close_free: 200, close_pot_amount: 200 })
    const feb = plan('2027-02', { close_date: '2027-02-28', close_free: 250, close_carried: 0, close_pot_amount: 150 })
    const v = monthView('2027-03', [jan, feb, endCheck], items, [], cats)
    expect(v.close).toMatchObject({ carried: 100, fromMonth: 360 })
  })
  it('vergleicht nicht mit einem Stand aus der Zeit ohne Ruecklagen', () => {
    const feb = plan('2027-02', { close_date: '2027-02-28', close_free: 1500 })
    const reserve = { account_id: 't', name: 'Topf', amount: 100, is_credit: true, pot: true, counted: true }
    const now = { ...endCheck, check_accounts: [...endCheck.check_accounts, reserve] }
    const v = monthView('2027-03', [feb, now], items, [], cats)
    expect(v.close).toMatchObject({ free: 360, carried: null })
    expect(v.carriedMonth).toBeNull()
    // Hatte der fruehere Stand schon Ruecklagen (auch leere), gilt er.
    const known = { ...feb, close_free: 200, check_accounts: [{ ...reserve, amount: 0 }] }
    expect(monthView('2027-03', [known, now], items, [], cats).close).toMatchObject({ carried: 200 })
  })
  it('sperrt fruehere Monate, sobald ein spaeterer abgeschlossen ist', () => {
    const all = [
      plan('2027-01'),
      plan('2027-02', { close_date: '2027-02-28' }),
      plan('2027-03', { close_date: '2027-03-31' }),
    ]
    expect(laterClose(all, '2027-01')).toBe('2027-03')
    expect(laterClose(all, '2027-02')).toBe('2027-03')
    expect(laterClose(all, '2027-03')).toBeNull()
  })
})
