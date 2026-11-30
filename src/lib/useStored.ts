import { useCallback, useState } from 'react'

/**
 * Wie useState, aber je Geraet gemerkt — fuer Ansichtseinstellungen
 * (Sortierung, Gruppierung), nie fuer Daten. `isValid` verwirft Unsinn.
 */
export function useStored<T>(key: string, initial: T, isValid: (v: unknown) => v is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      const parsed: unknown = raw === null ? undefined : JSON.parse(raw)
      return isValid(parsed) ? parsed : initial
    } catch {
      return initial // z. B. Safari im privaten Modus
    }
  })
  const set = useCallback(
    (next: T) => {
      setValue(next)
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        /* dann gilt die Wahl nur bis zum Neuladen */
      }
    },
    [key],
  )
  return [value, set] as const
}

export const oneOf =
  <T extends string>(...values: T[]) =>
  (v: unknown): v is T =>
    values.includes(v as T)

export const isStringList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string')
