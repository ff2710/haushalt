import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'
import { usePersonal } from './PersonalContext'
import { toastEmitter } from '../lib/toastEmitter'
import { writeTracker } from '../lib/writeTracker'
import { isMissingSchema } from '../lib/backup'
import { REALTIME_CHANNEL_PLAN, TABLE, PF_CATEGORY_COLORS } from '../constants'
import { planTotals } from '../lib/plan'
import * as planService from '../services/planService'
import type { PfPlan, PfPlanItem, PfPlanItemDraft } from '../types'

// Zustand des Monatsplans. Nach jedem Schreiben wird neu geladen: die Server-
// funktionen aendern mehrere Zeilen (auch Spartoepfe) auf einmal.

export type PlanStatus = 'ready' | 'missing-schema' | 'error'

interface PlanContextValue {
  loading: boolean
  status: PlanStatus
  plans: PfPlan[]
  items: PfPlanItem[]
  planFor: (month: string) => PfPlan | undefined
  itemsFor: (month: string) => PfPlanItem[]
  reload: () => Promise<void>

  /** Legt dabei fehlende Lebensbereich-Kategorien an. */
  /** `baseRevision`: Stand beim Oeffnen des Editors; null = neuer Plan. */
  savePlan: (month: string, baseRevision: number | null, drafts: PfPlanItemDraft[], dismissed: string[]) => Promise<boolean>
  saveCheck: (planId: string, payload: planService.CheckPayload) => Promise<boolean>
  finishProject: (itemId: string, done: boolean, actual: number | null, bookPot: boolean) => Promise<boolean>
  saveClose: (
    planId: string, date: string, free: number, carried: number | null, checkedAt: string | null,
  ) => Promise<boolean>
  bookClose: (planId: string, potId: string, amount: number) => Promise<boolean>
  undoClose: (planId: string, reopen: boolean) => Promise<boolean>
}

const PlanContext = createContext<PlanContextValue | undefined>(undefined)

type DbError = { code?: string; message?: string } | null

/** Verstaendliche Meldung zu den Regeln der Datenbankfunktionen. */
function explain(error: DbError, fallback: string): string {
  if (error?.message?.includes('one_area_per_category'))
    return 'Zwei Bereiche zählen dieselbe Kategorie. Wähl bei einem eine andere.'
  if (error?.message?.includes('plan_changed') || error?.code === '23505')
    return 'Der Plan wurde inzwischen geändert. Schließ das Fenster und öffne es neu.'
  if (error?.message?.includes('close_later'))
    return 'Ein späterer Monat ist schon abgeschlossen. Nimm zuerst dessen Abschluss zurück.'
  if (error?.message?.includes('month_closed'))
    return 'Der Monat ist abgeschlossen. Nimm zuerst den Abschluss zurück.'
  if (error?.message?.includes('project_booked'))
    return 'Ein Vorhaben mit Abbuchung vom Spartopf lässt sich nicht entfernen. Öffne es zuerst wieder.'
  if (error?.message?.includes('pot_too_low')) return 'Im Spartopf ist dafür nicht genug.'
  if (error?.message?.includes('close_not_bookable'))
    return 'Dieser Abschluss ist schon gebucht oder hat sich geändert.'
  if (isMissingSchema(error?.code)) return 'Die Datenbank ist noch nicht für den Monatsplan vorbereitet.'
  return fallback
}

export function PlanProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const { categories, addCategory, reload: reloadPersonal } = usePersonal()
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<PlanStatus>('ready')
  const [plans, setPlans] = useState<PfPlan[]>([])
  const [items, setItems] = useState<PfPlanItem[]>([])
  const loadSeq = useRef(0)
  /** Erst nach einem erfolgreichen Laden darf ein Fehler still bleiben —
   *  sonst saehe ein Fehlschlag wie "noch kein Plan" aus. */
  const loadedRef = useRef(false)

  const load = useCallback(async (silent = false) => {
    const seq = ++loadSeq.current
    const unchanged = writeTracker.watch()
    const [planRes, itemRes] = await Promise.all([
      planService.fetchPlans(),
      planService.fetchPlanItems(),
    ])
    if (seq !== loadSeq.current) return
    // Waehrenddessen geschrieben: das Ergebnis waere aelter als die Anzeige.
    if (silent && !unchanged()) {
      setTimeout(() => void load(true), 800)
      return
    }
    const error = planRes.error ?? itemRes.error
    if (error) {
      // Beim stillen Nachladen bleibt der bisherige Stand stehen.
      if (!silent || !loadedRef.current)
        setStatus(isMissingSchema(error.code) ? 'missing-schema' : 'error')
    } else {
      loadedRef.current = true
      setPlans(planRes.data ?? [])
      setItems(itemRes.data ?? [])
      setStatus('ready')
    }
    setLoading(false)
  }, [])

  // An der Person haengen, nicht am Sitzungs-Objekt (siehe PersonalContext):
  // sonst laedt jede Rueckkehr in die App sichtbar neu.
  const userId = session?.user.id
  useEffect(() => {
    if (!userId) return
    void load()
    let timer: ReturnType<typeof setTimeout> | undefined
    const soon = () => {
      writeTracker.touch()
      clearTimeout(timer)
      timer = setTimeout(() => void load(true), 300)
    }
    const channel = supabase
      .channel(REALTIME_CHANNEL_PLAN)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE.PF_MONTHLY_PLAN }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE.PF_PLAN_ITEMS }, soon)
      .subscribe()
    const refresh = () => {
      if (document.visibilityState === 'visible') void load(true)
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
      void supabase.removeChannel(channel)
    }
  }, [userId, load])

  /** Fuehrt einen Schreibvorgang aus und holt danach den echten Stand. */
  const write = useCallback(
    async (run: () => PromiseLike<{ error: DbError }>, fallback: string) => {
      const { error } = await run()
      if (error) toastEmitter.emit(explain(error, fallback))
      await Promise.all([load(true), reloadPersonal()])
      return !error
    },
    [load, reloadPersonal],
  )

  const savePlan = useCallback(
    async (month: string, baseRevision: number | null, drafts: PfPlanItemDraft[], dismissed: string[]) => {
      // Lebensbereiche sind Ausgaben-Hauptkategorien — fehlende jetzt anlegen.
      // Vorhandene gleichen Namens werden wiederverwendet.
      const mains = categories.filter((c) => c.type === 'expense' && !c.parent_id)
      const ids = new Map(mains.map((c) => [c.name.trim().toLowerCase(), c.id]))
      const resolved: PfPlanItemDraft[] = []
      for (const d of drafts) {
        if (d.kind !== 'area' || d.category_id) {
          resolved.push(d)
          continue
        }
        const key = d.name.trim().toLowerCase()
        let id = ids.get(key)
        if (!id) {
          const created = await addCategory({
            name: d.name.trim(),
            type: 'expense',
            color: PF_CATEGORY_COLORS[ids.size % PF_CATEGORY_COLORS.length],
            parent_id: null,
            planning_bucket: null,
            monthly_budget: null,
            warn_ratio: 0.8,
          })
          if (!created) return false
          id = created.id
          ids.set(key, id)
        }
        resolved.push({ ...d, category_id: id })
      }
      const t = planTotals(resolved)
      const expense = Math.round((t.fixed + t.priorities + t.savings) * 100) / 100
      return write(
        () => planService.savePlan(month, baseRevision, resolved, dismissed, t.income, expense),
        'Der Plan konnte nicht gespeichert werden.',
      )
    },
    [categories, addCategory, write],
  )

  const value = useMemo<PlanContextValue>(() => {
    const planFor = (month: string) => plans.find((p) => p.year_month === month)
    return {
      loading,
      status,
      plans,
      items,
      planFor,
      itemsFor: (month) => {
        const plan = planFor(month)
        return plan ? items.filter((i) => i.plan_id === plan.id) : []
      },
      reload: () => {
        setLoading(true)
        return load()
      },
      savePlan,
      saveCheck: (id, payload) =>
        write(() => planService.saveCheck(id, payload), 'Der Kontostand konnte nicht gespeichert werden.'),
      finishProject: (id, done, actual, bookPot) =>
        write(() => planService.finishProject(id, done, actual, bookPot), 'Das Vorhaben konnte nicht geändert werden.'),
      saveClose: (id, date, free, carried, checkedAt) =>
        write(
          () => planService.saveClose(id, date, free, carried, checkedAt),
          'Der Abschluss konnte nicht gespeichert werden.',
        ),
      bookClose: (id, potId, amount) =>
        write(() => planService.bookClose(id, potId, amount), 'In den Spartopf konnte nicht gebucht werden.'),
      undoClose: (id, reopen) =>
        write(() => planService.undoClose(id, reopen), 'Das ließ sich nicht zurücknehmen.'),
    }
  }, [loading, status, plans, items, load, savePlan, write])

  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePlan() {
  const ctx = useContext(PlanContext)
  if (!ctx) throw new Error('usePlan muss innerhalb von PlanProvider verwendet werden')
  return ctx
}
