// Zentrale, robuste Betrags-Erkennung fuer ALLE manuellen Eingabepfade und den
// CSV-Import. Versteht deutsche UND englische Schreibweise inkl. Tausendertrenner.
// Gibt null zurueck, wenn kein gueltiger Betrag erkennbar ist.
//
//   "1.234,56" -> 1234.56   "1,234.56" -> 1234.56   "-42,90" -> -42.9
//   "1.500"    -> 1500       "12,50"    -> 12.5       "1.5"    -> 1.5
//
// Port aus dem Finanztracker (docs/finanztracker-reference/src/lib/amount.ts),
// unveraendert uebernommen.
//
// Hinweis: Diese Funktion darf ein negatives Ergebnis liefern (z. B. aus einer
// Bank-CSV). Das Vorzeichen wird beim Anlegen einer Transaktion in Richtung
// (`type`) uebersetzt; in der Datenbank landet der Betrag immer positiv.
export function parseAmount(raw: string): number | null {
  const s = String(raw).trim().replace(/[^\d.,-]/g, '')
  if (!s) return null

  const commas = (s.match(/,/g) || []).length
  const dots = (s.match(/\./g) || []).length
  let normalized: string

  if (commas && dots) {
    // Beide vorhanden: der zuletzt stehende Trenner ist der Dezimaltrenner.
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      normalized = s.replace(/\./g, '').replace(',', '.') // deutsch
    } else {
      normalized = s.replace(/,/g, '') // englisch
    }
  } else if (commas || dots) {
    // Nur EIN Trennzeichen-Typ — mehrdeutig ("1.500" = 1500 oder 1,5?).
    const sep = commas ? ',' : '.'
    const parts = s.split(sep)
    if (parts.length > 2) {
      normalized = parts.join('') // mehrfach -> Tausendertrenner
    } else if (parts[1].length === 3) {
      normalized = parts[0] + parts[1] // 3 Stellen dahinter -> Tausender
    } else {
      normalized = parts[0] + '.' + parts[1] // sonst Dezimaltrenner
    }
  } else {
    normalized = s
  }

  const n = Number(normalized)
  return Number.isFinite(n) ? n : null
}

// Strenge Variante fuer von Hand getippte Euro-Betraege. parseAmount ist fuer
// Bank-Exporte grosszuegig und wuerde hier raten ("0,500" -> 500, "12abc" -> 12).
// Akzeptiert werden nur eindeutige Schreibweisen mit hoechstens zwei
// Nachkommastellen: "1234,50", "1234.5", "1.234,50", "1.234". Alles andere
// sowie 0 und Negatives ergibt null — lieber nachfragen als falsch speichern.
const PLAIN_EURO = /^(\d+([.,]\d{0,2})?|[.,]\d{1,2})$/
const GROUPED_EURO = /^[1-9]\d{0,2}(\.\d{3})+(,\d{0,2})?$/

export function parseEuroInput(raw: string, opts: { allowZero?: boolean } = {}): number | null {
  // Nur am Rand bereinigen: mitten in der Zahl wuerde aus "12 50" still 1250.
  const s = raw.trim().replace(/^€\s*|\s*€$/g, '')
  if (!PLAIN_EURO.test(s) && !GROUPED_EURO.test(s)) return null
  const n = parseAmount(s)
  if (n === null) return null
  return n > 0 || (opts.allowZero && n === 0) ? n : null
}

/** Etwas getippt, aber kein gueltiger Betrag. Leer ist hier KEIN Fehler. */
export function isBadEuroInput(raw: string, opts: { allowZero?: boolean } = {}): boolean {
  return raw.trim() !== '' && parseEuroInput(raw, opts) === null
}

/** Prozentwert 0–100, hoechstens zwei Nachkommastellen. */
export function parsePercentInput(raw: string): number | null {
  const s = raw.trim().replace(/\s*%$/, '')
  if (!/^(\d{1,3}([.,]\d{0,2})?|[.,]\d{1,2})$/.test(s)) return null
  const n = Number(s.replace(',', '.'))
  return n <= 100 ? n : null
}
