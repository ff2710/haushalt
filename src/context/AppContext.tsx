import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { supabase } from '../lib/supabase'
import { toastEmitter } from '../lib/toastEmitter'
import { useAuth } from './AuthContext'
import { REALTIME_CHANNEL, DEFAULT_UNITS } from '../constants'
import { pending } from '../lib/pending'
import { writeTracker } from '../lib/writeTracker'
import { usePending } from '../lib/usePending'
import { formatQuantity, quantityNumber } from '../lib/format'
import * as shoppingService from '../services/shoppingService'
import * as financeService from '../services/financeService'
import type {
  Category,
  Expense,
  Profile,
  Settings,
  Settlement,
  ShoppingItem,
  Store,
} from '../types'

const dbErr = (msg: string) => toastEmitter.emit(msg)

interface AppContextValue {
  loading:     boolean
  /** true = beim Laden fehlte etwas; Listen koennen unvollstaendig sein. */
  loadError:   boolean
  reload:      () => Promise<void>
  settings:    Settings | null
  myRole:      'A' | 'B' | null
  nameA:       string
  nameB:       string
  profileA:    Profile | null
  profileB:    Profile | null
  stores:      Store[]
  categories:  Category[]
  items:       ShoppingItem[]
  expenses:    Expense[]
  settlements: Settlement[]
  units:       string[]

  linkCurrentUser:  () => Promise<void>

  // Schreibfunktionen melden zurueck, ob gespeichert wurde. Bei false steht
  // der Grund schon als Hinweis da, und die Anzeige ist zurueckgerollt.
  addUnit:    (name: string) => Promise<boolean>
  removeUnit: (name: string) => Promise<void>

  addStore:    (name: string) => Promise<Store | null>
  deleteStore: (id: string) => Promise<void>

  addCategory:    (name: string) => Promise<Category | null>
  deleteCategory: (id: string) => Promise<void>

  addItem:      (data: Partial<ShoppingItem> & { name: string }) => Promise<boolean>
  updateItem:   (id: string, patch: Partial<ShoppingItem>) => Promise<boolean>
  /* (dritter Parameter von updateItem ist intern, siehe undoDone) */
  reorderItems: (ordered: ShoppingItem[]) => Promise<void>
  /** "Anteil erhalten": verringert die Menge bzw. hakt ab, mit Rueckgaengig. */
  receivePart:  (item: ShoppingItem, got: number) => Promise<boolean>

  addExpense:    (data: Omit<Expense, 'id' | 'created_at'>) => Promise<boolean>
  updateExpense: (id: string, data: Partial<Omit<Expense, 'id' | 'created_at'>>) => Promise<boolean>

  addSettlement: (data: Omit<Settlement, 'id' | 'created_at'>) => Promise<boolean>

  // Loeschen immer mit Rueckgaengig (lib/pending.ts).
  removeItem:       (item: ShoppingItem) => void
  removeExpense:    (expense: Expense) => void
  removeSettlement: (settlement: Settlement) => void

  resetHousehold: () => Promise<boolean>
}

const AppContext = createContext<AppContextValue | undefined>(undefined)

function upsert<T extends { id: string }>(arr: T[], row: T): T[] {
  const idx = arr.findIndex((x) => x.id === row.id)
  if (idx === -1) return [...arr, row]
  const copy = arr.slice()
  copy[idx] = row
  return copy
}

function removeById<T extends { id: string }>(arr: T[], id: string): T[] {
  return arr.filter((x) => x.id !== id)
}

/** Setzt genau die Felder aus `patch` auf den Stand `before` zurueck. */
function revert<T extends object>(current: T, before: T, patch: Partial<T>): T {
  const out = { ...current }
  for (const key of Object.keys(patch) as (keyof T)[]) out[key] = before[key]
  return out
}

const byPosition = (a: { position: number }, b: { position: number }) =>
  a.position - b.position

const byDateDesc = (
  a: { date: string; created_at: string },
  b: { date: string; created_at: string },
) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)

export function AppProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()

  const [loading, setLoading]         = useState(true)
  const [loadError, setLoadError]     = useState(false)
  const [settings, setSettings]       = useState<Settings | null>(null)
  const [profileA, setProfileA]       = useState<Profile | null>(null)
  const [profileB, setProfileB]       = useState<Profile | null>(null)
  const [stores, setStores]           = useState<Store[]>([])
  const [categories, setCategories]   = useState<Category[]>([])
  const [items, setItems]             = useState<ShoppingItem[]>([])
  const [expenses, setExpenses]       = useState<Expense[]>([])
  const [settlements, setSettlements] = useState<Settlement[]>([])
  const [units, setUnits]             = useState<string[]>([...DEFAULT_UNITS])

  const myRole = useMemo<'A' | 'B' | null>(() => {
    if (!session || !settings) return null
    if (settings.person_a_id === session.user.id) return 'A'
    if (settings.person_b_id === session.user.id) return 'B'
    return null
  }, [session, settings])

  const nameA = useMemo(
    () => profileA?.name ?? settings?.person_a ?? 'Person A',
    [profileA, settings],
  )
  const nameB = useMemo(
    () => profileB?.name ?? settings?.person_b ?? 'Person B',
    [profileB, settings],
  )

  const loadProfilesForSettings = useCallback(async (s: Settings) => {
    const ids = [s.person_a_id, s.person_b_id].filter(Boolean) as string[]
    if (ids.length === 0) return
    const { data } = await shoppingService.fetchProfiles(ids)
    if (!data) return
    setProfileA(data.find((p: Profile) => p.id === s.person_a_id) ?? null)
    setProfileB(data.find((p: Profile) => p.id === s.person_b_id) ?? null)
  }, [])

  const loadUnitsFromDB = useCallback(async () => {
    const { data } = await shoppingService.fetchUnits()
    if (data && data.length > 0) setUnits(data.map((u: { name: string }) => u.name))
  }, [])

  /** true, sobald der erste Ladevorgang durch ist. */
  const loadedRef = useRef(false)
  const loadSeq = useRef(0)
  /** Ein Laden mit Ladebild ist noch nicht beendet. */
  const showingLoad = useRef(false)

  /** `silent`: Nachladen im Hintergrund — ohne Ladebild und ohne Meldung;
   *  schlaegt es fehl, bleibt der bisherige Stand stehen. Hat sich waehrend
   *  des Ladens etwas geaendert, wird das Ergebnis verworfen und neu geladen. */
  const loadAll = useCallback(async (silent = false) => {
    const seq = ++loadSeq.current
    if (!silent) {
      showingLoad.current = true
      setLoading(true)
    }
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        const unchanged = writeTracker.watch()
        const [expensesRes, settlementsRes, initial] = await Promise.all([
          financeService.fetchExpenses(),
          financeService.fetchSettlements(),
          shoppingService.fetchInitialData(),
        ])
        if (seq !== loadSeq.current) return
        const clean = unchanged()
        if (silent && !clean) {
          await new Promise((r) => setTimeout(r, 800))
          continue
        }

        const { settings: s, stores: st, categories: cat, items: it, units: un } = initial
        const failed = [s, st, cat, it, un, expensesRes, settlementsRes].some((r) => r.error)
        if (silent && failed) {
          // Hat dieser Aufruf ein sichtbares Laden abgeloest, muss er dessen
          // Ladebild beenden — als Fehler, nicht als Erfolg.
          if (showingLoad.current) {
            showingLoad.current = false
            setLoadError(true)
            setLoading(false)
          }
          return
        }

        if (s.data)   setSettings(s.data as Settings)
        if (st.data)  setStores(st.data as Store[])
        if (cat.data) setCategories(cat.data as Category[])
        if (it.data)  setItems(it.data as ShoppingItem[])
        if (expensesRes.data)    setExpenses([...expensesRes.data].sort(byDateDesc))
        if (settlementsRes.data) setSettlements([...settlementsRes.data].sort(byDateDesc))
        if (un.data && un.data.length > 0) setUnits(un.data.map((u: { name: string }) => u.name))
        if (s.data) await loadProfilesForSettings(s.data as Settings)

        showingLoad.current = false
        setLoadError(failed)
        setLoading(false)
        loadedRef.current = true
        // Beim ersten Laden zeigen wir, was da ist, und holen Verpasstes nach.
        if (!clean) setTimeout(() => void loadAll(true), 800)
        return
      }
    } catch {
      if (!silent || showingLoad.current) {
        showingLoad.current = false
        setLoadError(true)
        setLoading(false)
      }
    }
  }, [loadProfilesForSettings])

  // Zurueck in der App oder wieder online: still nachladen. Waehrend die App
  // im Hintergrund war, koennen Realtime-Ereignisse verloren gegangen sein.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible' && loadedRef.current) void loadAll(true)
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [loadAll])

  const itemsRef = useRef<ShoppingItem[]>([])
  itemsRef.current = items

  const channelReady = useRef(false)
  useEffect(() => {
    void loadAll()
    if (channelReady.current) return
    channelReady.current = true

    const channel = supabase.channel(REALTIME_CHANNEL)

    channel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, (p) => {
        writeTracker.touch()
        if (p.eventType === 'DELETE') return
        const s = p.new as Settings
        setSettings(s)
        void loadProfilesForSettings(s)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (p) => {
        writeTracker.touch()
        if (p.eventType === 'DELETE') return
        const prof = p.new as Profile
        setProfileA((prev) => (prev?.id === prof.id ? prof : prev))
        setProfileB((prev) => (prev?.id === prof.id ? prof : prev))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stores' }, (p) => {
        writeTracker.touch()
        if (p.eventType === 'DELETE') setStores((a) => removeById(a, (p.old as Store).id))
        else setStores((a) => upsert(a, p.new as Store).sort(byPosition))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, (p) => {
        writeTracker.touch()
        if (p.eventType === 'DELETE') setCategories((a) => removeById(a, (p.old as Category).id))
        else setCategories((a) => upsert(a, p.new as Category).sort(byPosition))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_items' }, (p) => {
        writeTracker.touch()
        if (p.eventType === 'DELETE') setItems((a) => removeById(a, (p.old as ShoppingItem).id))
        else setItems((a) => upsert(a, p.new as ShoppingItem).sort(byPosition))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, (p) => {
        writeTracker.touch()
        if (p.eventType === 'DELETE') setExpenses((a) => removeById(a, (p.old as Expense).id))
        else setExpenses((a) => upsert(a, p.new as Expense).sort(byDateDesc))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settlements' }, (p) => {
        writeTracker.touch()
        if (p.eventType === 'DELETE') setSettlements((a) => removeById(a, (p.old as Settlement).id))
        else setSettlements((a) => upsert(a, p.new as Settlement).sort(byDateDesc))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'units' }, () => {
        writeTracker.touch()
        void loadUnitsFromDB()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
      channelReady.current = false
    }
  }, [loadAll, loadUnitsFromDB, loadProfilesForSettings])

  const linkCurrentUser = async () => {
    if (!session) return
    const uid = session.user.id

    if (!settings) {
      const { data } = await shoppingService.createSettingsRow(uid)
      if (data) {
        setSettings(data as Settings)
        await loadProfilesForSettings(data as Settings)
      }
    } else if (!settings.person_a_id) {
      const { data } = await shoppingService.linkUserToSettings(uid, 'a')
      if (data) {
        setSettings(data as Settings)
        await loadProfilesForSettings(data as Settings)
      }
    } else if (!settings.person_b_id) {
      const { data } = await shoppingService.linkUserToSettings(uid, 'b')
      if (data) {
        setSettings(data as Settings)
        await loadProfilesForSettings(data as Settings)
      }
    }
  }

  // ----- Einheiten -----
  const addUnit = async (name: string) => {
    const t = name.trim()
    if (!t || units.includes(t)) return false
    setUnits((prev) => [...prev, t])
    const { error } = await shoppingService.addUnit(t, units.length)
    if (error) {
      setUnits((prev) => prev.filter((u) => u !== t))
      dbErr('Einheit konnte nicht gespeichert werden.')
    }
    return !error
  }

  const removeUnit = async (name: string) => {
    setUnits((prev) => prev.filter((u) => u !== name))
    const { error } = await shoppingService.deleteUnit(name)
    if (error) {
      setUnits((prev) => [...prev, name])
      dbErr('Einheit konnte nicht gelöscht werden.')
    }
  }

  // ----- Läden -----
  const addStore = async (name: string): Promise<Store | null> => {
    const position = (stores.at(-1)?.position ?? 0) + 1
    const { data, error } = await shoppingService.addStore(name, position)
    if (error) { dbErr('Laden konnte nicht gespeichert werden.'); return null }
    if (data) {
      setStores((a) => upsert(a, data as Store).sort(byPosition))
      return data as Store
    }
    return null
  }

  const deleteStore = async (id: string) => {
    const prev = stores.find((s) => s.id === id)
    setStores((a) => removeById(a, id))
    const { error } = await shoppingService.deleteStore(id)
    if (error) {
      if (prev) setStores((a) => upsert(a, prev).sort(byPosition))
      dbErr('Laden konnte nicht gelöscht werden.')
    }
  }

  // ----- Kategorien -----
  const addCategory = async (name: string): Promise<Category | null> => {
    const position = (categories.at(-1)?.position ?? 0) + 1
    const { data, error } = await shoppingService.addCategory(name, position)
    if (error) { dbErr('Kategorie konnte nicht gespeichert werden.'); return null }
    if (data) {
      setCategories((a) => upsert(a, data as Category).sort(byPosition))
      return data as Category
    }
    return null
  }

  const deleteCategory = async (id: string) => {
    const prev = categories.find((c) => c.id === id)
    setCategories((a) => removeById(a, id))
    const { error } = await shoppingService.deleteCategory(id)
    if (error) {
      if (prev) setCategories((a) => upsert(a, prev).sort(byPosition))
      dbErr('Kategorie konnte nicht gelöscht werden.')
    }
  }

  // ----- Einkaufsartikel -----
  // true = gespeichert. Das Formular bestätigt nur dann und stellt sonst die Eingabe wieder her.
  const addItem = async (data: Partial<ShoppingItem> & { name: string }) => {
    const position = (items.at(-1)?.position ?? 0) + 1
    const payload = {
      name:        data.name,
      quantity:    data.quantity ?? null,
      unit:        data.unit ?? null,
      store_id:    data.store_id ?? null,
      category_id: data.category_id ?? null,
      is_done:     false,
      position,
    }
    const { data: row, error } = await shoppingService.addShoppingItem(payload)
    if (error) { dbErr(`„${data.name}“ konnte nicht hinzugefügt werden.`); return false }
    if (row) setItems((a) => upsert(a, row as ShoppingItem).sort(byPosition))
    return true
  }

  /** Laufende "abgehakt"-Speicherungen: vor dem Entfernen abwarten. */
  const savingDone = useRef(new Map<string, Promise<boolean>>())
  /** Widerspruch, der nicht gespeichert werden konnte: diese Artikel werden
   *  nicht automatisch entfernt, bis jemand sie neu abhakt. */
  const keepIds = useRef(new Set<string>())
  /** Gerade im Entfernen — nicht noch einmal vormerken. */
  const removingDone = useRef(new Set<string>())

  // Optimistisch, aber ehrlich: schlaegt das Speichern fehl, gehen genau die
  // geaenderten Felder auf den vorherigen Stand zurueck.
  const updateItem = useCallback(async (id: string, patch: Partial<ShoppingItem>, onRevert?: () => void) => {
    const before = itemsRef.current.find((x) => x.id === id)
    if (patch.is_done !== undefined && !onRevert) keepIds.current.delete(id)
    setItems((a) => a.map((x) => (x.id === id ? { ...x, ...patch } : x)).sort(byPosition))
    const save = (async () => {
      const { error } = await shoppingService.updateShoppingItem(id, patch)
      if (error) {
        dbErr(`Änderung an „${before?.name ?? 'Artikel'}“ wurde nicht gespeichert.`)
        onRevert?.()
        if (before) setItems((a) => a.map((x) => (x.id === id ? revert(x, before, patch) : x)).sort(byPosition))
      }
      return !error
    })()
    if (patch.is_done === true) savingDone.current.set(id, save)
    return save
  }, [])

  /** Rueckgaengig fuers Abhaken. Scheitert es, bleibt der Artikel trotzdem
   *  stehen — wer widersprochen hat, verliert ihn nicht. */
  const undoDone = useCallback(
    (id: string, restore: Partial<ShoppingItem>) =>
      updateItem(id, restore, () => keepIds.current.add(id)),
    [updateItem],
  )

  /** Manuelles Loeschen. */
  const deleteItem = useCallback(async (id: string) => {
    const before = itemsRef.current.find((x) => x.id === id)
    setItems((a) => removeById(a, id))
    const { error } = await shoppingService.deleteShoppingItem(id)
    if (error) {
      if (before) setItems((a) => upsert(a, before).sort(byPosition))
      dbErr(`„${before?.name ?? 'Artikel'}“ konnte nicht gelöscht werden.`)
    }
  }, [])

  const reloadRef = useRef<() => void>(() => {})
  reloadRef.current = () => void loadAll(true)

  /** Automatisches Entfernen von Abgehaktem. */
  const deleteDoneItem = useCallback(async (id: string) => {
    removingDone.current.add(id)
    try {
      const saved = await (savingDone.current.get(id) ?? true)
      if (!saved) return
      const before = itemsRef.current.find((x) => x.id === id)
      setItems((a) => removeById(a, id))
      const { data, error } = await shoppingService.deleteDoneShoppingItem(id)
      if (error) {
        keepIds.current.add(id)
        if (before) setItems((a) => upsert(a, before).sort(byPosition))
        dbErr(`„${before?.name ?? 'Artikel'}“ konnte nicht entfernt werden.`)
      } else if (!data || data.length === 0) {
        // Inzwischen wieder offen (oder schon weg): Stand neu holen.
        reloadRef.current()
      }
    } finally {
      removingDone.current.delete(id)
      savingDone.current.delete(id)
    }
  }, [])

  const reorderItems = async (ordered: ShoppingItem[]) => {
    const withPos = ordered.map((it, i) => ({ ...it, position: i }))
    setItems((a) => {
      const map = new Map(withPos.map((x) => [x.id, x]))
      return a.map((x) => map.get(x.id) ?? x).sort(byPosition)
    })
    const results = await shoppingService.reorderShoppingItems(
      withPos.map((it) => ({ id: it.id, position: it.position }))
    )
    if (results.some((r) => r.error)) {
      dbErr('Reihenfolge konnte nicht gespeichert werden.')
      void loadAll(true)
    }
  }

  // ----- Abgehaktes -----
  // Abgehakte Artikel verschwinden nach kurzer Zeit. Das steuert diese Stelle,
  // nicht eine Ansicht — ein Tab-Wechsel aendert daran nichts.
  useEffect(() => {
    for (const it of items) {
      const key = 'done:' + it.id
      if (
        it.is_done && !pending.has(key) &&
        !keepIds.current.has(it.id) && !removingDone.current.has(it.id)
      ) {
        pending.schedule({
          key,
          label: `„${it.name}“ eingekauft`,
          commit: () => deleteDoneItem(it.id),
          undo: () => undoDone(it.id, { is_done: false }),
        })
      }
    }
    for (const key of pending.keys()) {
      if (!key.startsWith('done:')) continue
      if (!items.some((i) => 'done:' + i.id === key && i.is_done)) pending.cancel(key)
    }
  }, [items, deleteDoneItem, undoDone])

  const receivePart = async (shown: ShoppingItem, got: number) => {
    // Mit dem AKTUELLEN Stand rechnen, nicht mit dem beim Oeffnen kopierten:
    // die andere Person kann inzwischen selbst etwas abgezogen haben.
    const item = itemsRef.current.find((x) => x.id === shown.id)
    const total = item && !item.is_done ? quantityNumber(item.quantity) : null
    if (!item || total === null) {
      dbErr(`„${shown.name}“ wurde inzwischen geändert. Schau kurz in die Liste.`)
      return false
    }
    const remaining = Math.round((total - got) * 1000) / 1000
    const done = remaining <= 0
    const label = `„${item.name}“ erhalten (${formatQuantity(String(got), item.unit)})`
    const restore: Partial<ShoppingItem> = done
      ? { is_done: false, quantity: item.quantity }
      : { quantity: item.quantity }
    const key = (done ? 'done:' : 'part:') + item.id
    // Vor dem Schreiben anmelden, damit der Effekt oben keinen zweiten,
    // schlechter beschrifteten Vorgang anlegt.
    pending.schedule({
      key,
      label,
      commit: () => (done ? deleteDoneItem(item.id) : undefined),
      undo: () => (done ? undoDone(item.id, restore) : updateItem(item.id, restore)),
    })
    const ok = await updateItem(
      item.id,
      done ? { is_done: true } : { quantity: String(remaining).replace('.', ',') },
    )
    if (!ok) pending.cancel(key)
    return ok
  }

  // ----- Ausgaben -----
  const addExpense = async (data: Omit<Expense, 'id' | 'created_at'>) => {
    const { data: row, error } = await financeService.addExpense(data)
    if (error) { dbErr('Ausgabe konnte nicht gespeichert werden.'); return false }
    if (row) setExpenses((a) => upsert(a, row as Expense).sort(byDateDesc))
    return true
  }

  // Nicht optimistisch: das Sheet bleibt offen, bis die Antwort da ist.
  const updateExpense = async (id: string, data: Partial<Omit<Expense, 'id' | 'created_at'>>) => {
    const { error } = await financeService.updateExpense(id, data)
    if (error) { dbErr('Ausgabe konnte nicht gespeichert werden.'); return false }
    setExpenses((a) => a.map((x) => (x.id === id ? { ...x, ...data } : x)).sort(byDateDesc))
    return true
  }

  const deleteExpense = async (row: Expense) => {
    setExpenses((a) => removeById(a, row.id))
    const { error } = await financeService.deleteExpense(row.id)
    if (error) {
      setExpenses((a) => upsert(a, row).sort(byDateDesc))
      dbErr(`„${row.description}“ konnte nicht gelöscht werden.`)
    }
  }

  // ----- Ausgleich -----
  const addSettlement = async (data: Omit<Settlement, 'id' | 'created_at'>) => {
    const { data: row, error } = await financeService.addSettlement(data)
    if (error) { dbErr('Ausgleich konnte nicht gespeichert werden.'); return false }
    if (row) setSettlements((a) => upsert(a, row as Settlement).sort(byDateDesc))
    return true
  }

  const deleteSettlement = async (row: Settlement) => {
    setSettlements((a) => removeById(a, row.id))
    const { error } = await financeService.deleteSettlement(row.id)
    if (error) {
      setSettlements((a) => upsert(a, row).sort(byDateDesc))
      dbErr('Ausgleich konnte nicht gelöscht werden.')
    }
  }

  // ----- Loeschen mit Rueckgaengig -----
  const removeItem = (item: ShoppingItem) => {
    pending.cancel('done:' + item.id)
    pending.cancel('part:' + item.id)
    pending.schedule({
      key: 'item:' + item.id,
      label: `„${item.name}“ gelöscht`,
      hide: [item.id],
      commit: () => deleteItem(item.id),
    })
  }

  const removeExpense = (expense: Expense) =>
    pending.schedule({
      key: 'expense:' + expense.id,
      label: `„${expense.description}“ gelöscht`,
      hide: [expense.id],
      commit: () => deleteExpense(expense),
    })

  const removeSettlement = (settlement: Settlement) =>
    pending.schedule({
      key: 'settlement:' + settlement.id,
      label: 'Ausgleich gelöscht',
      hide: [settlement.id],
      commit: () => deleteSettlement(settlement),
    })

  // ----- Reset -----
  const resetHousehold = async () => {
    // Nichts Ausstehendes darf nach dem Zuruecksetzen noch schreiben.
    for (const key of pending.keys()) pending.cancel(key)
    const results = await shoppingService.deleteAllHouseholdData()
    if (results.some((r) => r.error)) {
      dbErr('Zurücksetzen ist nur teilweise gelungen. Der Stand wird neu geladen.')
      await loadAll(true)
      return false
    }
    setItems([])
    setExpenses([])
    setSettlements([])
    setStores([])
    setCategories([])
    setUnits([...DEFAULT_UNITS])
    return true
  }

  // Zur Loeschung vorgemerkte Zeilen sind ueberall unsichtbar — Liste und
  // Saldo zeigen damit immer denselben Stand.
  const { hidden } = usePending()
  const visibleItems = useMemo(() => items.filter((x) => !hidden.has(x.id)), [items, hidden])
  const visibleExpenses = useMemo(() => expenses.filter((x) => !hidden.has(x.id)), [expenses, hidden])
  const visibleSettlements = useMemo(
    () => settlements.filter((x) => !hidden.has(x.id)),
    [settlements, hidden],
  )

  const value: AppContextValue = {
    loading,
    loadError,
    reload: () => loadAll(),
    settings,
    myRole,
    nameA,
    nameB,
    profileA,
    profileB,
    stores,
    categories,
    items: visibleItems,
    expenses: visibleExpenses,
    settlements: visibleSettlements,
    units,
    linkCurrentUser,
    addUnit,
    removeUnit,
    addStore,
    deleteStore,
    addCategory,
    deleteCategory,
    addItem,
    updateItem,
    reorderItems,
    receivePart,
    addExpense,
    updateExpense,
    addSettlement,
    removeItem,
    removeExpense,
    removeSettlement,
    resetHousehold,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp muss innerhalb von AppProvider verwendet werden')
  return ctx
}
