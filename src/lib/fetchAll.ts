// Laedt eine Abfrage VOLLSTAENDIG.
//
// PostgREST deckelt Antworten serverseitig und meldet dabei keinen Fehler
// (siehe CLAUDE.md). Wer aus so einer Antwort Geldsummen bildet, zeigt still
// falsche Zahlen. Deshalb: seitenweise laden und gegen `count: 'exact'`
// pruefen. Passt es nicht, gibt es einen Fehler statt einer Teilliste.

const PAGE_SIZE = 500
const MAX_ROWS = 500_000

export interface PageResult {
  data: unknown[] | null
  error: { message: string; code?: string } | null
  count?: number | null
}

export interface AllResult<T> {
  data: T[] | null
  error: { message: string; code?: string } | null
}

async function loadOnce<T>(
  page: (from: number, to: number) => PromiseLike<PageResult>,
): Promise<AllResult<T>> {
  const rows: T[] = []
  let expected: number | null = null

  for (;;) {
    const { data, error, count } = await page(rows.length, rows.length + PAGE_SIZE - 1)
    if (error) return { data: null, error }
    if (expected === null) expected = count ?? null

    const batch = (data ?? []) as T[]
    rows.push(...batch)

    // Weiterblaettern um die TATSAECHLICH gelieferte Zahl: liegt das
    // Server-Limit unter PAGE_SIZE, bricht eine kurze Seite sonst zu frueh ab.
    if (batch.length === 0) break
    if (expected === null ? batch.length < PAGE_SIZE : rows.length >= expected) break
    if (rows.length > MAX_ROWS) {
      return { data: null, error: { message: `mehr als ${MAX_ROWS} Zeilen` } }
    }
  }

  // Wird zwischen zwei Seiten geloescht UND eingefuegt, kann die Zahl stimmen,
  // obwohl eine Zeile doppelt ist und eine fehlt.
  const ids = rows.map((r) => (r as { id?: unknown } | null)?.id).filter((id) => id !== undefined)
  if (new Set(ids).size !== ids.length) {
    return { data: null, error: { message: 'Zeilen doppelt geliefert' } }
  }

  if (expected !== null && rows.length !== expected) {
    return { data: null, error: { message: `${rows.length} statt ${expected} Zeilen` } }
  }
  return { data: rows, error: null }
}

/**
 * `page` muss fest sortieren (zuletzt nach einer eindeutigen Spalte) und mit
 * `{ count: 'exact' }` selektieren. Schreibt waehrenddessen jemand, passt die
 * Gegenprobe nicht — dann genau ein zweiter Versuch.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<PageResult>,
): Promise<AllResult<T>> {
  const first = await loadOnce<T>(page)
  return first.error ? loadOnce<T>(page) : first
}
