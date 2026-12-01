// Dauerhafte Kantenfaelle der Geldlogik. Alle Betraege sind erfunden.
import { describe, expect, it } from 'vitest'
import {
  areaState, canClose, carriedFrom, checkBalance, closeSummary, computeCheck, daysInMonth,
  earlyIncomes, isSettled, itemDate, netAmount, offerNextMonth, overrideFor, perDay, planTotals,
  plannedPerDay, proposeFirstPlan, proposeNextPlan, remainingDays, shiftMonth, START_AREAS,
  suggestSettled, trackedByArea, dismissedAfterEdit, fixedPaidByArea, type CheckInput, type Templates,
} from './plan'
import type {
  PfCategory, PfCheckAccount, PfFixedCost, PfPlanItem, PfPlanItemKind, PfRecurringIncome,
  PfVariableEstimate,
} from '../types'

let n = 0
const newId = () => `neu-${++n}`

const item = (kind: PfPlanItemKind, amount: number, extra: Partial<PfPlanItem> = {}): PfPlanItem => ({
  id: `p-${++n}`, owner_id: 'u', plan_id: 'plan', kind, name: kind, amount,
  day: null, day_prev_month: false, group_name: '', one_off: false, category_id: null,
  parent_id: null, pot_id: null, pot_amount: null, planned_date: null,
  source_fixed_cost_id: null, source_income_id: null, source_estimate_id: null, source_amount: null,
  settled: null, done: false, done_at: null, actual_amount: null, pot_booked_amount: null, pot_booked_pot_id: null, position: n,
  created_at: '2026-01-01T00:00:00Z', ...extra,
})

const giro = (amount: number): PfCheckAccount => ({ account_id: 'g', name: 'Giro', amount, is_credit: false })
const card = (amount: number): PfCheckAccount => ({ account_id: 'k', name: 'Karte', amount, is_credit: true })

const check = (items: PfPlanItem[], over: Partial<CheckInput> = {}) =>
  computeCheck({
    month: '2027-03', items, date: '2027-03-01', accounts: [giro(1000)],
    early: [], earlyOverrides: {}, tracked: new Map(), ...over,
  })

/** Ein einfacher Monat: 2000 rein, 800 fix, 300 Prioritaet, 200 sparen. */
const basic = () => {
  const area = item('area', 300, { id: 'bereich', category_id: 'cat' })
  return [
    item('income', 2000, { day: 15 }),
    item('fixed', 800, { day: 3 }),
    area,
    item('saving', 200, { day: 28 }),
  ]
}

describe('Kalender', () => {
  it('kennt Monatslaengen inklusive Schaltjahr', () => {
    expect(daysInMonth('2027-02')).toBe(28)
    expect(daysInMonth('2028-02')).toBe(29)
    expect(daysInMonth('2027-12')).toBe(31)
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
  })
  it('zaehlt Resttage am ersten und letzten Tag richtig', () => {
    expect(remainingDays('2027-03', '2027-03-01')).toBe(31)
    expect(remainingDays('2027-03', '2027-03-31')).toBe(1)
    expect(remainingDays('2027-03', '2027-04-01')).toBe(0)
    expect(remainingDays('2027-03', '2027-02-20')).toBe(31)
  })
  it('kappt Tage und kennt den Vormonat', () => {
    expect(itemDate({ day: 31, day_prev_month: false }, '2027-02')).toBe('2027-02-28')
    expect(itemDate({ day: 30, day_prev_month: true }, '2027-03')).toBe('2027-02-28')
    expect(itemDate({ day: null, day_prev_month: false }, '2027-03')).toBe('2027-03-01')
  })
  it('bietet Abschluss und naechsten Monat zur richtigen Zeit an', () => {
    expect(canClose('2027-03', '2027-03-30')).toBe(false)
    expect(canClose('2027-03', '2027-03-31')).toBe(true)
    expect(offerNextMonth('2027-03-24', false)).toBe(false)
    expect(offerNextMonth('2027-03-25', false)).toBe(true)
    expect(offerNextMonth('2027-03-31', true)).toBe(false)
  })
})

describe('Plan', () => {
  it('ohne Posten ist alles null', () => {
    expect(planTotals([])).toMatchObject({ income: 0, buffer: 0 })
    expect(plannedPerDay([], '2027-03')).toBe(0)
  })
  it('Puffer ist der Rest', () => {
    expect(planTotals(basic()).buffer).toBe(700)
    expect(plannedPerDay(basic(), '2027-03')).toBe(22.58)
  })
  it('zeigt einen negativen Puffer negativ und rundet ehrlich ab', () => {
    const items = [item('income', 100), item('fixed', 200)]
    expect(planTotals(items).buffer).toBe(-100)
    expect(plannedPerDay(items, '2027-03')).toBe(-3.23)
    expect(perDay(0.1, 3)).toBe(0.03)
    expect(perDay(5, 0)).toBeNull()
  })
  it('rechnet ohne Gleitkomma-Reste', () => {
    expect(planTotals([item('income', 0.1), item('income', 0.2)]).income).toBe(0.3)
  })
})

describe('Vorhaben mit Topf-Anteil', () => {
  it('belastet den Monat nur mit dem Rest', () => {
    expect(netAmount(item('project', 300, { pot_id: 't', pot_amount: 200 }))).toBe(100)
  })
  it('zaehlt voll, wenn es den Spartopf nicht mehr gibt', () => {
    expect(netAmount(item('project', 300, { pot_id: null, pot_amount: 200 }))).toBe(300)
  })
  it('wird nie negativ, wenn der Anteil groesser als das Vorhaben ist', () => {
    expect(netAmount(item('project', 100, { pot_id: 't', pot_amount: 250 }))).toBe(0)
    expect(planTotals([item('income', 500), item('project', 100, { pot_id: 't', pot_amount: 250 })]).buffer).toBe(500)
  })
})

describe('Haken', () => {
  const fixed = item('fixed', 50, { day: 10 })
  it('schlaegt ab dem Tag vor', () => {
    expect(suggestSettled(fixed, '2027-03', '2027-03-09')).toBe(false)
    expect(suggestSettled(fixed, '2027-03', '2027-03-10')).toBe(true)
  })
  it('hakt Bereiche und Vorhaben nie von selbst ab', () => {
    expect(suggestSettled(item('area', 1), '2027-03', '2027-03-31')).toBe(false)
    expect(suggestSettled(item('project', 1, { planned_date: '2027-03-01' }), '2027-03', '2027-03-31')).toBe(false)
  })
  it('laesst jeden Haken umstellen und merkt nur Abweichungen', () => {
    expect(isSettled({ ...fixed, settled: false }, '2027-03', '2027-03-20')).toBe(false)
    expect(isSettled({ ...fixed, settled: true }, '2027-03', '2027-03-01')).toBe(true)
    expect(overrideFor(fixed, '2027-03', '2027-03-01', false)).toBeNull()
    expect(overrideFor(fixed, '2027-03', '2027-03-01', true)).toBe(true)
    expect(overrideFor(fixed, '2027-03', '2027-03-20', false)).toBe(false)
  })
})

describe('Kontostand-Check', () => {
  it('zieht am Monatsanfang alles Offene ab und addiert Ausstehendes', () => {
    // 1000 + 2000 − 800 − 300 − 200
    const r = check(basic())
    expect(r.free).toBe(1700)
    expect(r.daysLeft).toBe(31)
    expect(r.perDay).toBe(54.83)
  })
  it('zieht Abgehaktes nicht mehr ab', () => {
    const r = check(basic(), { date: '2027-03-15' })
    // Einnahme (15.) und Fixkosten (3.) sind durch: 1000 − 300 − 200
    expect(r).toMatchObject({ pendingIncome: 0, openFixed: 0, free: 500 })
  })
  it('alles abgehakt: frei ist genau der Kontostand', () => {
    const items = basic().map((i) => ({ ...i, settled: true }))
    expect(check(items).free).toBe(1000)
  })
  it('rechnet am letzten Tag durch einen Tag', () => {
    const r = check(basic(), { date: '2027-03-31' })
    expect(r.daysLeft).toBe(1)
    expect(r.perDay).toBe(r.free)
  })
  it('zeigt ein Minus als Minus', () => {
    const r = check([item('fixed', 500, { settled: false })], { accounts: [giro(100)] })
    expect(r.free).toBe(-400)
    expect(r.perDay).toBeLessThan(0)
  })
  it('zieht den offenen Kreditkartensaldo ab und erlaubt ein Konto im Minus', () => {
    expect(checkBalance([giro(1000), card(250.5)])).toBe(749.5)
    expect(checkBalance([giro(-20), card(30)])).toBe(-50)
    expect(check([], { accounts: [giro(1000), card(250)] }).free).toBe(750)
  })
  it('ohne Konten und Plan bleibt null', () => {
    expect(check([], { accounts: [] }).free).toBe(0)
  })
})

describe('Einnahme vor Monatsbeginn', () => {
  const salary = item('income', 2000, { day: 28, day_prev_month: true, name: 'Gehalt', source_income_id: 'ri' })

  it('zaehlt im eigenen Monat als eingegangen', () => {
    const r = check([salary], { date: '2027-03-01' })
    expect(r.pendingIncome).toBe(0)
    expect(r.free).toBe(1000)
  })
  it('gehoert zum Folgemonat und wird im laufenden Monat abgezogen, sobald sie da ist', () => {
    const early = earlyIncomes('2027-03', [{ ...salary }], null)
    expect(early).toEqual([{ key: 'ri', name: 'Gehalt', amount: 2000, date: '2027-03-28' }])
    const before = check([salary], { date: '2027-03-27', early, accounts: [giro(300)] })
    expect(before.free).toBe(300)
    const after = check([salary], { date: '2027-03-28', early, accounts: [giro(2300)] })
    expect(after.earlyForNext).toBe(2000)
    expect(after.free).toBe(300)
  })
  it('laesst den Haken umstellen', () => {
    const early = earlyIncomes('2027-03', [salary], null)
    const r = check([], { date: '2027-03-29', early, earlyOverrides: { ri: false }, accounts: [giro(300)] })
    expect(r.free).toBe(300)
  })
  it('nimmt den Folgeplan, wenn es ihn gibt, und ignoriert Einmaliges sonst', () => {
    expect(earlyIncomes('2027-03', [{ ...salary, one_off: true }], null)).toEqual([])
    expect(earlyIncomes('2027-03', [salary], [{ ...salary, amount: 2100 }])[0].amount).toBe(2100)
    expect(earlyIncomes('2027-03', [salary], [])).toEqual([])
  })
})

describe('Prioritaeten und Buchungen', () => {
  const cats = [
    { id: 'cat', parent_id: null }, { id: 'sub', parent_id: 'cat' }, { id: 'x', parent_id: null },
  ]
  const tx = (amount: number, date: string, category_id: string | null = 'sub') =>
    ({ type: 'expense' as const, amount, date, category_id })

  it('rechnet Unterkategorien zum Lebensbereich, nur im Monat und bis zum Stichtag', () => {
    const t = trackedByArea(
      [tx(40, '2027-03-02'), tx(10, '2027-03-05', 'cat'), tx(99, '2027-03-20'), tx(7, '2027-02-28'),
        { type: 'income', amount: 5, date: '2027-03-02', category_id: 'cat' }, tx(3, '2027-03-02', null)],
      cats, '2027-03', '2027-03-10',
    )
    expect(t.get('cat')).toBe(50)
  })
  it('reserviert bis Monatsende, ausser abgehakt oder gebucht', () => {
    const area = item('area', 300, { id: 'a', category_id: 'cat' })
    expect(check([area], { date: '2027-03-31' }).openPriorities).toBe(300)
    expect(check([area], { tracked: new Map([['cat', 120]]) }).openPriorities).toBe(180)
    expect(check([area], { tracked: new Map([['cat', 500]]) }).openPriorities).toBe(0)
    expect(check([{ ...area, settled: true }]).openPriorities).toBe(0)
  })
  it('zaehlt ein erledigtes, gebuchtes Vorhaben nicht doppelt', () => {
    const area = item('area', 100, { id: 'a', category_id: 'cat' })
    const open = item('project', 50, { parent_id: 'a' })
    expect(areaState(area, [area, open], 50, '2027-03-10', '2027-03').open).toBe(100)
    const done = { ...open, done: true, actual_amount: 50 }
    expect(areaState(area, [area, done], 50, '2027-03-10', '2027-03').open).toBe(100)
  })
  it('haelt ein offenes Vorhaben reserviert, auch wenn der Bereich abgehakt ist', () => {
    const area = item('area', 100, { id: 'a', settled: true })
    const p = item('project', 80, { parent_id: 'a', pot_id: 't', pot_amount: 30 })
    expect(check([area, p]).openPriorities).toBe(50)
  })
})

describe('Monatsabschluss', () => {
  it('gibt nicht Ausgegebenes frei, offene Fixkosten und Sparen bleiben', () => {
    const items = [item('area', 300), item('fixed', 50, { settled: false }), item('saving', 20, { settled: false })]
    expect(check(items, { date: '2027-03-31', releasePriorities: true }).free).toBe(930)
  })
  it('trennt Mitgebrachtes vom Rest dieses Monats', () => {
    expect(carriedFrom(undefined)).toBe(0)
    expect(carriedFrom({ close_free: 500, close_pot_amount: 200 })).toBe(300)
    expect(carriedFrom({ close_free: -40, close_pot_amount: null })).toBe(-40)
    expect(closeSummary(450, 300, 200)).toMatchObject({ fromMonth: 150, bookable: 150 })
    expect(closeSummary(100, 300, 200)).toMatchObject({ fromMonth: -200, bookable: 0 })
    // Altes Minus ausgeglichen: gebucht werden kann nie mehr als frei ist.
    expect(closeSummary(60, -40, 0)).toMatchObject({ fromMonth: 100, bookable: 60 })
    expect(closeSummary(-10, 0, 0).bookable).toBe(0)
  })
})

describe('Vorschlag', () => {
  const income = (o: Partial<PfRecurringIncome> = {}): PfRecurringIncome => ({
    id: 'ri', owner_id: 'u', name: 'Gehalt', amount: 2000, start_month: '2026-01', end_month: null,
    category_id: null, active: true, created_at: '2026-01-01', ...o,
  })
  const fc = (o: Partial<PfFixedCost> = {}): PfFixedCost => ({
    id: 'fc', owner_id: 'u', name: 'Miete', amount: 500, cadence: 'monthly', due_month: null,
    start_month: null, amortize: true, category_id: 'wohnen', active: true, created_at: '2026-01-01', ...o,
  })
  const est: PfVariableEstimate = { id: 'es', owner_id: 'u', name: 'Leben', amount: 100, created_at: '2026-01-01' }
  const cat = (id: string, name: string, budget: number | null = null): PfCategory => ({
    id, owner_id: 'u', name, type: 'expense', color: '#000', parent_id: null, planning_bucket: null,
    monthly_budget: budget, warn_ratio: 0.8, created_at: '2026-01-01',
  })
  const templates = (o: Partial<Templates> = {}): Templates => ({
    incomes: [income()], fixedCosts: [fc()], estimates: [est],
    categories: [cat('wohnen', 'Wohnen', 900), cat('gastro', 'gastro', 80), cat('eigen', 'Eigenes', 40)], ...o,
  })

  it('fuellt den ersten Plan aus den Vorlagen und den Start-Bereichen', () => {
    const plan = proposeFirstPlan('2027-03', templates(), newId)
    const names = (k: PfPlanItemKind) => plan.filter((i) => i.kind === k).map((i) => i.name)
    expect(names('income')).toEqual(['Gehalt'])
    expect(plan.filter((i) => i.kind === 'fixed').map((i) => i.group_name)).toEqual(['Wohnen', 'Schätzposten'])
    expect(names('area')).toHaveLength(START_AREAS.length + 1)
    expect(plan.find((i) => i.category_id === 'gastro')?.amount).toBe(80)
    // "Wohnen" steckt in den Fixkosten und wird kein Bereich.
    expect(names('area')).not.toContain('Wohnen')
    expect(names('saving')).toHaveLength(1)
  })
  it('geht auch ganz ohne Vorlagen', () => {
    const plan = proposeFirstPlan('2027-03', { incomes: [], fixedCosts: [], estimates: [], categories: [] }, newId)
    expect(plan.filter((i) => i.kind === 'area')).toHaveLength(START_AREAS.length)
    expect(planTotals(plan).buffer).toBe(0)
  })

  const previous = (): PfPlanItem[] => [
    item('income', 2000, { source_income_id: 'ri', source_amount: 2000, day: 28, day_prev_month: true }),
    item('fixed', 480, { source_fixed_cost_id: 'fc', source_amount: 500 }),
    item('fixed', 50, { name: 'Einmalposten', one_off: true }),
    item('area', 300, { id: 'alt-bereich', name: 'Gastro', settled: true }),
    item('project', 90, { parent_id: 'alt-bereich', name: 'offen', planned_date: '2027-02-10' }),
    item('project', 40, { parent_id: 'alt-bereich', name: 'erledigt', done: true }),
    item('saving', 150, { day: 2, settled: true }),
  ]
  const same = () => templates({ estimates: [] })

  it('uebernimmt Anpassungen, aber keine erledigten Vorhaben und nichts Einmaliges', () => {
    const plan = proposeNextPlan('2027-03', previous(), [], same(), newId)
    expect(plan.map((i) => i.name).sort()).not.toContain('erledigt')
    expect(plan.some((i) => i.name === 'Einmalposten')).toBe(false)
    expect(plan.find((i) => i.source_fixed_cost_id === 'fc')?.amount).toBe(480)
    expect(plan.find((i) => i.kind === 'income')?.day_prev_month).toBe(true)
    const area = plan.find((i) => i.kind === 'area')!
    const project = plan.find((i) => i.kind === 'project')!
    expect(project.parent_id).toBe(area.id)
    expect(area.id).not.toBe('alt-bereich')
    expect(project.planned_date).toBeNull()
    expect(plan.every((i) => !('settled' in i) && !('done' in i))).toBe(true)
  })
  it('uebernimmt geaenderte, entfernte und neue Vorlagen', () => {
    const raised = proposeNextPlan('2027-03', previous(), [], templates({ estimates: [], fixedCosts: [fc({ amount: 550 })] }), newId)
    expect(raised.find((i) => i.source_fixed_cost_id === 'fc')?.amount).toBe(550)
    const gone = proposeNextPlan('2027-03', previous(), [], templates({ estimates: [], fixedCosts: [] }), newId)
    expect(gone.some((i) => i.source_fixed_cost_id === 'fc')).toBe(false)
    const added = proposeNextPlan('2027-03', previous(), [],
      templates({ estimates: [], fixedCosts: [fc(), fc({ id: 'neu', name: 'Strom', start_month: '2027-03' })] }), newId)
    expect(added.some((i) => i.name === 'Strom')).toBe(true)
  })
  it('bringt selbst Geloeschtes nicht zurueck', () => {
    const without = previous().filter((i) => i.source_fixed_cost_id !== 'fc')
    const plan = proposeNextPlan('2027-03', without, ['fc'], same(), newId)
    expect(plan.some((i) => i.source_fixed_cost_id === 'fc')).toBe(false)
  })
})

describe('Review-Faelle', () => {
  const base = {
    incomes: [] as PfRecurringIncome[], fixedCosts: [] as PfFixedCost[],
    estimates: [] as PfVariableEstimate[], categories: [] as PfCategory[],
  }
  const fc = (o: Partial<PfFixedCost> = {}): PfFixedCost => ({
    id: 'fc', owner_id: 'u', name: 'Vertrag', amount: 40, cadence: 'monthly', due_month: null,
    start_month: null, amortize: true, category_id: null, active: true, created_at: '2027-03-10', ...o,
  })
  const asItems = (drafts: ReturnType<typeof proposeNextPlan>) =>
    drafts.map((d) => item(d.kind, d.amount, d as Partial<PfPlanItem>))
  /** Plant mehrere Monate in Folge, jeweils aus dem Ergebnis des Vormonats. */
  const chain = (months: string[], t: (m: string) => Templates, start: PfPlanItem[] = []) => {
    let prev = start
    return months.map((m) => {
      prev = asItems(proposeNextPlan(m, prev, [], t(m), newId))
      return prev
    })
  }
  const sources = (items: PfPlanItem[]) => items.map((i) => i.source_fixed_cost_id).filter(Boolean)

  it('nimmt neu angelegte Vorlagen auf, auch wenn sie rueckwirkend zaehlen', () => {
    const [april, mai] = chain(['2027-04', '2027-05'], () => ({ ...base, fixedCosts: [fc()] }))
    expect(sources(april)).toEqual(['fc'])
    expect(sources(mai)).toEqual(['fc'])
  })
  it('nimmt eine wieder aktivierte Vorlage zurueck', () => {
    const [a, b, c] = chain(['2027-04', '2027-05', '2027-06'], (m) => ({
      ...base, fixedCosts: [fc({ active: m !== '2027-05' })],
    }))
    expect([sources(a), sources(b), sources(c)]).toEqual([['fc'], [], ['fc']])
  })
  it('laesst nicht verteilte Quartalskosten nur im Faelligkeitsmonat auftauchen, ohne Dublette', () => {
    const plans = chain(['2027-03', '2027-04', '2027-05', '2027-06', '2027-07'], () => ({
      ...base, fixedCosts: [fc({ cadence: 'quarterly', due_month: '2027-03', amortize: false })],
    }))
    expect(plans.map((p) => sources(p).length)).toEqual([1, 0, 0, 1, 0])
  })
  it('merkt sich Entferntes und vergisst es beim Wiederaufnehmen', () => {
    const t = { ...base, fixedCosts: [fc()] }
    const proposed = proposeNextPlan('2027-04', [], [], t, newId)
    const without = proposed.filter((d) => !d.source_fixed_cost_id)
    const dismissed = dismissedAfterEdit(proposed, without, [])
    expect(dismissed).toEqual(['fc'])
    expect(proposeNextPlan('2027-05', asItems(without), dismissed, t, newId).some((d) => d.source_fixed_cost_id)).toBe(false)
    expect(dismissedAfterEdit(without, proposed, dismissed)).toEqual([])
  })
  it('erzeugt aus einer Vorlage nach "nur dieser Monat" wieder einen Posten', () => {
    const prev = [item('fixed', 99, { source_fixed_cost_id: 'fc', source_amount: 40, one_off: true })]
    const next = proposeNextPlan('2027-04', prev, [], { ...base, fixedCosts: [fc()] }, newId)
    expect(next.filter((d) => d.kind === 'fixed').map((d) => [d.amount, d.one_off])).toEqual([[40, false]])
  })
  it('behaelt offene Vorhaben eines einmaligen Bereichs', () => {
    const prev = [item('area', 80, { id: 'b', one_off: true }), item('project', 200, { parent_id: 'b' })]
    const next = proposeNextPlan('2027-04', prev, [], base, newId)
    expect(next.find((d) => d.kind === 'area')?.amount).toBe(0)
    expect(next.find((d) => d.kind === 'project')?.amount).toBe(200)
  })
  it('laesst gebuchte Fixkosten nicht zusaetzlich das Bereichsbudget verbrauchen', () => {
    const cats = [{ id: 'h', parent_id: null }, { id: 'u', parent_id: 'h' }]
    const items = [
      item('area', 100, { category_id: 'h' }),
      item('fixed', 30, { category_id: 'u', day: 1 }),
    ]
    const r = computeCheck({
      month: '2027-03', items, date: '2027-03-05', accounts: [giro(1000)], early: [],
      earlyOverrides: {}, tracked: new Map([['h', 30]]),
      fixedPaid: fixedPaidByArea(items, cats, '2027-03', '2027-03-05'),
    })
    expect(r.free).toBe(900)
  })
  it('zaehlt ein Budget nicht doppelt, wenn Fixkosten in der Unterkategorie liegen', () => {
    const c = (id: string, name: string, budget: number | null, parent: string | null = null): PfCategory => ({
      id, owner_id: 'u', name, type: 'expense', color: '#000', parent_id: parent,
      planning_bucket: null, monthly_budget: budget, warn_ratio: 0.8, created_at: '2026-01-01',
    })
    const plan = proposeFirstPlan('2027-03', {
      ...base, fixedCosts: [fc({ category_id: 'miete' }), fc({ id: 'strom', category_id: 'hs' })],
      categories: [c('w', 'Wohnen', 600), c('miete', 'Miete', null, 'w'), c('h', 'Haushalt', 30), c('hs', 'Strom', null, 'h')],
    }, newId)
    // "Wohnen" gehoert zu den Fixkosten und wird kein zweites Mal Bereich;
    // beim Start-Bereich "Haushalt" ist das Budget schon aufgebraucht.
    expect(plan.some((i) => i.kind === 'area' && i.category_id === 'w')).toBe(false)
    expect(plan.find((i) => i.category_id === 'h')?.amount).toBe(0)
  })
  it('richtet das Gehalt fuer den Folgemonat nach der Vorlage, ueber den Jahreswechsel', () => {
    const current = [{ ...item('income', 2000, { day: 28, day_prev_month: true, source_income_id: 'ri' }), source_amount: 2000 }]
    const ri = (o: Partial<PfRecurringIncome>): PfRecurringIncome => ({
      id: 'ri', owner_id: 'u', name: 'Gehalt', amount: 2000, start_month: '2026-01', end_month: null,
      category_id: null, active: true, created_at: '2026-01-01', ...o,
    })
    expect(earlyIncomes('2026-12', current, null, [ri({})])[0].date).toBe('2026-12-28')
    expect(earlyIncomes('2026-12', current, null, [ri({ end_month: '2026-12' })])).toEqual([])
    expect(earlyIncomes('2026-12', current, null, [ri({ amount: 2100 })])[0].amount).toBe(2100)
  })
})

