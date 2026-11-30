import { supabase } from '../lib/supabase'
import { TABLE } from '../constants'
import { fetchAll } from '../lib/fetchAll'
import type { PfCheckAccount, PfPlan, PfPlanItem, PfPlanItemDraft } from '../types'

// Datenzugriff des Monatsplans. Wie ueberall: owner_id wird nie mitgeschickt,
// RLS filtert und der Spaltendefault setzt sie. Alles Zusammengesetzte laeuft
// ueber Datenbankfunktionen (supabase/schema-monatsplan.sql), damit nie ein
// halber Stand entsteht.

export const fetchPlans = () =>
  fetchAll<PfPlan>((from, to) =>
    supabase
      .from(TABLE.PF_MONTHLY_PLAN)
      .select('*', { count: 'exact' })
      .order('year_month', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to),
  )

export const fetchPlanItems = () =>
  fetchAll<PfPlanItem>((from, to) =>
    supabase
      .from(TABLE.PF_PLAN_ITEMS)
      .select('*', { count: 'exact' })
      .order('position', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to),
  )

export const savePlan = (
  month: string, baseRevision: number | null, items: PfPlanItemDraft[], dismissed: string[],
  plannedIncome: number, plannedExpense: number,
) =>
  supabase.rpc('pf_save_plan', {
    p_month: month,
    p_base_revision: baseRevision,
    p_items: items,
    p_dismissed: dismissed,
    p_planned_income: plannedIncome,
    p_planned_expense: plannedExpense,
  })

export interface CheckPayload {
  date: string
  accounts: PfCheckAccount[]
  early: Record<string, boolean>
  /** Haken (nur Einnahmen, Fixkosten, Sparen, Bereiche). */
  ticks: { id: string; settled: boolean | null }[]
  /** Nur Vorhaben, deren Zustand sich geaendert hat. */
  projects: { id: string; done: boolean }[]
}

export const saveCheck = (planId: string, p: CheckPayload) =>
  supabase.rpc('pf_save_check', {
    p_plan: planId,
    p_date: p.date,
    p_accounts: p.accounts,
    p_early: p.early,
    p_ticks: p.ticks,
    p_projects: p.projects,
  })

export const finishProject = (itemId: string, done: boolean, actual: number | null, bookPot: boolean) =>
  supabase.rpc('pf_finish_project', {
    p_item: itemId, p_done: done, p_actual: actual, p_book_pot: bookPot,
  })

/** Abschluss festhalten. Nur, solange nichts in einen Topf gebucht ist. */
export const saveClose = (planId: string, date: string, free: number, carried: number) =>
  supabase
    .from(TABLE.PF_MONTHLY_PLAN)
    .update({ close_date: date, close_free: free, close_carried: carried })
    .eq('id', planId)
    .is('close_pot_amount', null)
    .select('id')

export const bookClose = (planId: string, potId: string, amount: number) =>
  supabase.rpc('pf_book_close', { p_plan: planId, p_pot: potId, p_amount: amount })

export const undoClose = (planId: string, reopen: boolean) =>
  supabase.rpc('pf_undo_close', { p_plan: planId, p_reopen: reopen })
