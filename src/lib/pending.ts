// App-weite ausstehende Aktionen ("Rueckgaengig").
//
// Lebt bewusst ausserhalb jeder Ansicht: ein Tab-Wechsel darf weder das
// Rueckgaengig verschwinden lassen noch einen Timer abbrechen.
//
// Zwei Regeln:
// - Solange eine Loeschung aussteht, sind ihre ids in `hidden`. Die Contexts
//   filtern danach — Listen und Salden zeigen so immer denselben Stand.
// - Geht die App in den Hintergrund, wird alles Ausstehende sofort
//   ausgefuehrt. Wird die Seite dabei beendet, kann die Anfrage abbrechen —
//   dann taucht der Eintrag wieder auf (die sichere Richtung).

import { UNDO_DELAY_MS } from '../constants'

export interface PendingAction {
  /** Eindeutig je Vorgang, z. B. 'expense:<id>'. */
  key: string
  label: string
  /** Wird ausgefuehrt, wenn niemand widerspricht. Muss die Zeile synchron
   *  (optimistisch) aus dem Zustand nehmen, damit nichts aufblitzt. */
  commit: () => unknown
  /** Nur noetig, wenn schon etwas geschrieben wurde (Abhaken). */
  undo?: () => unknown
  /** ids, die bis zur Ausfuehrung ausgeblendet werden. */
  hide?: string[]
}

export interface PendingSnapshot {
  hidden: ReadonlySet<string>
  /** Die juengste Aktion — sie zeigt der Toast. */
  top: PendingAction | null
}

const entries = new Map<string, { action: PendingAction; timer: ReturnType<typeof setTimeout> }>()
const listeners = new Set<() => void>()
let snapshot: PendingSnapshot = { hidden: new Set(), top: null }

function publish() {
  const actions = [...entries.values()].map((e) => e.action)
  snapshot = {
    hidden: new Set(actions.flatMap((a) => a.hide ?? [])),
    top: actions[actions.length - 1] ?? null,
  }
  listeners.forEach((l) => l())
}

function take(key: string): PendingAction | null {
  const entry = entries.get(key)
  if (!entry) return null
  clearTimeout(entry.timer)
  entries.delete(key)
  return entry.action
}

export const pending = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  getSnapshot: () => snapshot,
  has: (key: string) => entries.has(key),
  keys: () => [...entries.keys()],

  schedule(action: PendingAction, delay: number = UNDO_DELAY_MS) {
    take(action.key)
    entries.set(action.key, {
      action,
      timer: setTimeout(() => void pending.commit(action.key), delay),
    })
    publish()
  },

  commit(key: string): unknown {
    const action = take(key)
    if (!action) return
    // Erst ausfuehren (nimmt die Zeile optimistisch heraus), dann die
    // Ausblendung aufheben.
    const result = action.commit()
    publish()
    return result
  },

  undo(key: string) {
    const action = take(key)
    if (!action) return
    void action.undo?.()
    publish()
  },

  /** Verwerfen, ohne etwas auszufuehren (z. B. von aussen erledigt). */
  cancel(key: string) {
    if (take(key)) publish()
  },

  /** Alles Ausstehende jetzt ausfuehren; erfuellt, wenn es geschrieben ist. */
  flush() {
    return Promise.all([...entries.keys()].map((key) => pending.commit(key)))
  },
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void pending.flush()
  })
  window.addEventListener('pagehide', () => void pending.flush())
}
