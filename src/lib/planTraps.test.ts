// Drei Stolperfallen des Monatsplans. Alle Betraege sind erfunden.
import { describe, expect, it } from 'vitest'
import {
  availableFromTemplates, checkBalance, computeCheck, potReserves, proposeFirstPlan,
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
  it('laesst leere Toepfe weg', () => {
    expect(potReserves([pot('a', 0)], ['g'], [], {})).toEqual([])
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
