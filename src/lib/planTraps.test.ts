// Drei Stolperfallen des Monatsplans. Alle Betraege sind erfunden.
import { describe, expect, it } from 'vitest'
import {
  availableFromTemplates, checkBalance, computeCheck, earlyIncomes, potReserves, potsForCheck, proposeFirstPlan,
  proposeNextPlan, reservedAmount, suggestSettled, type Templates,
} from './plan'
import type { PfCheckAccount, PfFixedCost, PfPlanItem, PfPlanItemDraft, PfRecurringIncome } from '../types'

let n = 0
const newId = () => `t-${++n}`
const asItems = (drafts: PfPlanItemDraft[]) =>
  drafts.map((d) => ({
    ...d, owner_id: 'u', plan_id: 'p', settled: null, done: false, done_at: null,
    actual_amount: null, pot_booked_amount: null, pot_booked_pot_id: null, created_at: '2026-01-01',
  })) as PfPlanItem[]

const fc = {
  id: 'fc', owner_id: 'u', name: 'Miete', amount: 500, cadence: 'monthly', due_month: null,
  amortize: false, active: true, category_id: null, created_at: '2026-01-01',
} as unknown as PfFixedCost
const ri = {
  id: 'ri', owner_id: 'u', name: 'Gehalt', amount: 2000, start_month: '2026-01', end_month: null,
  category_id: null, active: true, created_at: '2026-01-01',
} as PfRecurringIncome
const templates: Templates = { incomes: [ri], fixedCosts: [fc], estimates: [], categories: [] }

describe('Betrag nur in diesem Monat', () => {
  const march = () => proposeFirstPlan('2027-03', templates, newId)
  const changed = (source_amount: number | null) =>
    asItems(march().map((d) => (d.source_fixed_cost_id ? { ...d, amount: 530, source_amount } : d)))
  const rent = (plan: PfPlanItemDraft[]) => plan.find((d) => d.source_fixed_cost_id === 'fc')!

  it('bleibt ohne Schalter in den folgenden Plaenen', () => {
    expect(rent(proposeNextPlan('2027-04', changed(500), [], templates, newId)).amount).toBe(530)
  })
  it('nimmt mit Schalter wieder den Betrag der Vorlage und merkt ihn sich', () => {
    const april = proposeNextPlan('2027-04', changed(null), [], templates, newId)
    expect(rent(april)).toMatchObject({ amount: 500, source_amount: 500 })
  })
  it('behaelt dabei Tag und Gruppe', () => {
    const prev = changed(null).map((i) => (i.source_fixed_cost_id ? { ...i, day: 3, group_name: 'Wohnen' } : i))
    expect(rent(proposeNextPlan('2027-04', prev, [], templates, newId))).toMatchObject({ day: 3, group_name: 'Wohnen' })
  })
  it('behandelt das alte "nur dieser Monat" eines Vorlagen-Postens genauso', () => {
    const prev = changed(500).map((i) => (i.source_fixed_cost_id ? { ...i, day: 3, one_off: true } : i))
    expect(rent(proposeNextPlan('2027-04', prev, [], templates, newId))).toMatchObject({ amount: 500, day: 3, one_off: false })
    const salary = asItems(march()).map((i) =>
      i.kind === 'income' ? { ...i, amount: 2300, one_off: true, day: 28, day_prev_month: true } : i)
    expect(earlyIncomes('2027-03', salary, null, [ri])[0].amount).toBe(2000)
  })
  it('bietet Entferntes zum Wiederaufnehmen an, Vorhandenes nicht', () => {
    const without = march().filter((d) => !d.source_fixed_cost_id)
    expect(availableFromTemplates('2027-03', without, templates, newId).map((d) => d.name)).toEqual(['Miete'])
    expect(availableFromTemplates('2027-03', march(), templates, newId)).toEqual([])
  })
})

describe('Ohne Tag', () => {
  it('erfindet beim Vorschlag keinen Tag', () => {
    expect(proposeFirstPlan('2027-03', templates, newId).map((d) => d.day).filter((d) => d !== null)).toEqual([])
  })
  it('laesst Ausgaben offen und erwartet Einnahmen nicht zusaetzlich', () => {
    const of = (kind: PfPlanItem['kind']) =>
      suggestSettled({ kind, day: null, day_prev_month: false, settled: null, done: false }, '2027-03', '2027-03-20')
    expect([of('fixed'), of('saving'), of('income')]).toEqual([false, false, true])
  })
})

describe('Ruecklagen', () => {
  const pot = (id: string, amount: number, account_id: string | null = null) =>
    ({ id, name: id, current_amount: amount, account_id })
  const giro: PfCheckAccount = { account_id: 'g', name: 'Giro', amount: 1000, is_credit: false }
  const free = (accounts: PfCheckAccount[]) =>
    computeCheck({
      month: '2027-03', items: [], date: '2027-03-10', accounts, early: [], earlyOverrides: {}, tracked: new Map(),
    })

  it('zieht Topfgeld vom Freien ab, nicht vom Kontostand', () => {
    const r = free([giro, ...potReserves([pot('a', 300, 'g')], ['g'], [], {})])
    expect(r).toMatchObject({ balance: 1000, reserved: 300, free: 700 })
  })
  it('richtet sich bei verknuepftem Konto danach, ob es gezaehlt wird', () => {
    const r = potReserves([pot('a', 300, 'tagesgeld')], ['g'], [], {})
    expect(r[0]).toMatchObject({ counted: false, amount: 0 })
  })
  it('reserviert einen Topf ohne Konto, bis jemand ihn ausschaltet', () => {
    expect(potReserves([pot('a', 300)], ['g'], [], {})[0].counted).toBe(true)
    const off = potReserves([pot('a', 300)], ['g'], [], { a: false })
    expect(potReserves([pot('a', 350)], ['g'], [[giro], off], {})[0].counted).toBe(false)
  })
  it('haelt auch leere Toepfe fest, ohne etwas abzuziehen', () => {
    expect(potReserves([pot('a', 0)], ['g'], [], {})[0]).toMatchObject({ pot: true, amount: 0 })
  })
  it('merkt sich ein Abweichen vom verknuepften Konto, in beide Richtungen', () => {
    for (const [account, choice] of [['tagesgeld', true], ['g', false]] as const) {
      const first = potReserves([pot('a', 300, account)], ['g'], [], { a: choice })
      expect(first[0]).toMatchObject({ counted: choice, override: true })
      const second = potReserves([pot('a', 300, account)], ['g'], [first], {})
      expect(second[0]).toMatchObject({ counted: choice, override: true })
    }
  })
  it('behaelt die eigene Wahl, auch wenn das Konto einmal mitgezaehlt wird', () => {
    const p = pot('a', 300, 'tagesgeld')
    const first = potReserves([p], ['g'], [], { a: true })
    const once = potReserves([p], ['g', 'tagesgeld'], [first], {})
    expect(potReserves([p], ['g'], [once, first], {})[0].counted).toBe(true)
  })
  it('vergisst die Wahl beim Umhaengen an ein anderes Konto oder beim Zurueckschalten', () => {
    const off = potReserves([pot('a', 300, 'g')], ['g', 'h'], [], { a: false })
    expect(potReserves([pot('a', 300, 'h')], ['g', 'h'], [off], {})[0].counted).toBe(true)
    const back = potReserves([pot('a', 300, 'g')], ['g'], [off], { a: true })
    expect(back[0].override).toBeUndefined()
  })
  it('rechnet beim Wiederoeffnen eines Vorhabens den Abzug in den Topf zurueck', () => {
    const items = [{ id: 'v', plan_id: 'p', pot_booked_amount: 300, pot_booked_pot_id: 'a', done_at: '2027-03-05T10:00:00Z' }]
    const [adjusted] = potsForCheck([pot('a', 0, 'g')], items, new Set(['v']))
    expect(adjusted.current_amount).toBe(300)
    // 1000 auf dem Konto, Vorhaben 500 davon 300 aus dem Topf: frei sind 500.
    const open = { kind: 'project', amount: 500, pot_id: 'a', pot_amount: 300, done: false } as PfPlanItem
    const r = computeCheck({
      month: '2027-03', items: [{ ...asItems([])[0], ...open, id: 'v', parent_id: 'b' }, { id: 'b', kind: 'area', amount: 0, category_id: null } as PfPlanItem],
      date: '2027-03-10', accounts: [giro, ...potReserves([adjusted], ['g'], [], {})],
      early: [], earlyOverrides: {}, tracked: new Map(),
    })
    expect(r.free).toBe(500)
  })
  it('nimmt beim Monatsendstand spaetere Abbuchungen des Folgemonats zurueck, eigene nicht', () => {
    const booked = (id: string, plan_id: string, done_at: string) =>
      ({ id, plan_id, pot_booked_amount: 100, pot_booked_pot_id: 'a', done_at })
    const items = [
      booked('neu', 'april', '2027-04-02T10:00:00Z'),
      booked('frueh', 'april', '2027-03-30T10:00:00Z'),
      booked('eigen', 'maerz', '2027-04-02T10:00:00Z'),
    ]
    const [p] = potsForCheck([pot('a', 200)], items, new Set(), new Set(['april']), '2027-03-31')
    expect(p.current_amount).toBe(300)
  })
  it('zieht auch ein nicht neu geladenes Geraet ab (Eintrag wie eine Kreditkarte)', () => {
    const [entry] = potReserves([pot('a', 300)], ['g'], [], {})
    expect(entry.is_credit).toBe(true)
    expect(checkBalance([giro, entry])).toBe(1000)
    expect(reservedAmount([giro, entry])).toBe(300)
  })
  it('laesst in den Topf Gelegtes nicht noch einmal frei werden', () => {
    const before = free([giro, ...potReserves([pot('a', 300, 'g')], ['g'], [], {})]).free
    const after = free([giro, ...potReserves([pot('a', 300 + before, 'g')], ['g'], [], {})]).free
    expect(after).toBe(0)
  })
})
