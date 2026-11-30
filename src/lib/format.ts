// Anzeigeformate an einer Stelle. Gespeichert wird weiter ISO bzw. Zahl —
// hier entsteht nur, was man liest.

const MONTHS = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
]

/** '2027-03' -> 'März 2027'. Unbekanntes bleibt, wie es ist. */
export function formatMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return MONTHS[m - 1] ? `${MONTHS[m - 1]} ${y}` : ym
}

/** Zahl fuer ein Eingabefeld: 1234.5 -> '1234,50'. */
export function formatAmountInput(value: number | null | undefined): string {
  return value == null ? '' : Number(value).toFixed(2).replace('.', ',')
}

/** Mengen werden als Text gespeichert; angezeigt wird mit Dezimalkomma. */
export function formatQuantity(quantity: string | null, unit: string | null): string {
  const q = (quantity ?? '').replace(/^(\d+)\.(\d{1,2})$/, '$1,$2')
  return [q, unit].filter(Boolean).join(' ')
}

export function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('de-DE')} ${n === 1 ? one : many}`
}

/**
 * Menge als Zahl — nur wenn sie eindeutig ist. "2x500" oder "1.000" (tausend
 * oder eins?) ergeben null: dann gibt es kein "Anteil erhalten".
 */
export function quantityNumber(raw: string | null | undefined): number | null {
  const s = (raw ?? '').trim()
  if (!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(s) || /^[1-9]\d{0,2}\.\d{3}$/.test(s)) return null
  const n = Number(s.replace(',', '.'))
  return n > 0 ? n : null
}
