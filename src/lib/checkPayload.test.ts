// Was der Kontostand-Check speichert. Betraege erfunden.
import { describe, expect, it } from 'vitest'
import { checkDraft, type CheckDraftInput } from './checkPayload'
import type { PfPlanItem, PfPlanItemKind } from '../types'

let n = 0
const item = (kind: PfPlanItemKind, extra: Partial<PfPlanItem> = {}): PfPlanItem => ({
  id: `c${++n}`, owner_id: 'u', plan_id: 'p', kind, name: kind, amount: 10,
  day: null, day_prev_month: false, group_name: '', one_off: false, category_id: null,
  parent_id: null, pot_id: null, pot_amount: null, planned_date: null,
  source_fixed_cost_id: null, source_income_id: null, source_estimate_id: null, source_amount: null,
  settled: null, done: false, done_at: null, actual_amount: null, pot_booked_amount: null,
  pot_booked_pot_id: null, position: n, created_at: '2027-01-01', ...extra,
})
const early = { key: 'ri', name: 'Gehalt', amount: 100, date: '2027-03-28' }
const draft = (o: Partial<CheckDraftInput>) =>
  checkDraft({
    month: '2027-03', date: '2027-03-10', closing: false, items: [], early: [early],
    storedEarly: {}, touched: {}, touchedEarly: {}, ...o,
  })

describe('Kontostand speichern', () => {
  const due = item('fixed', { day: 3 })
  const later = item('fixed', { day: 20 })

  it('speichert Bestaetigtes und laesst Spaeteres offen', () => {
    const d = draft({ items: [due, later] })
    expect(d.ticks).toEqual([{ id: due.id, settled: true }])
    expect(d.early).toEqual({})
  })
  it('hakt sich am naechsten Tag weiter richtig vor, ohne erfundene Abweichungen', () => {
    // Dasselbe offene Sheet, ein spaeteres Datum, nichts angetippt.
    const d = draft({ items: [later], date: '2027-03-29' })
    expect(d.ticks).toEqual([{ id: later.id, settled: true }])
    expect(d.early).toEqual({ ri: true })
  })
  it('merkt jeden umgestellten Haken', () => {
    const d = draft({ items: [due, later], touched: { [due.id]: false, [later.id]: true }, touchedEarly: { ri: true } })
    expect(d.ticks).toEqual([{ id: due.id, settled: false }, { id: later.id, settled: true }])
    expect(d.early).toEqual({ ri: true })
    expect(draft({ date: '2027-03-29', touchedEarly: { ri: false } }).early).toEqual({ ri: false })
  })
  it('nimmt einen frueheren Haken auf offen zurueck', () => {
    const ticked = item('fixed', { day: 20, settled: true })
    expect(draft({ items: [ticked], touched: { [ticked.id]: false } }).ticks).toEqual([{ id: ticked.id, settled: null }])
  })
  it('ruehrt Vorhaben nur an, wenn sie angetippt wurden', () => {
    // Auf einem zweiten Geraet erledigt, waehrend das Sheet offen war.
    const elsewhere = item('project', { done: true })
    const open = item('project')
    expect(draft({ items: [elsewhere, open] }).projects).toEqual([])
    expect(draft({ items: [elsewhere, open], touched: { [open.id]: true } }).projects).toEqual([{ id: open.id, done: true }])
  })
  it('laesst beim Abschluss die Haken der Bereiche stehen', () => {
    const area = item('area', { settled: true })
    const d = draft({ items: [area], closing: true, date: '2027-03-31' })
    expect(d.ticks).toEqual([])
    expect(d.items[0].settled).toBe(true)
  })
})
