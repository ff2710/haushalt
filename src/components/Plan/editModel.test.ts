// Regeln des Planen-Sheets. Namen erfunden.
import { describe, expect, it } from 'vitest'
import { areaConflict, isAbandoned, newItem } from './editModel'
import type { PfCategory } from '../../types'

const cats = [
  { id: 'g', name: 'Gastro', type: 'expense', parent_id: null },
  { id: 'h', name: 'Hobbys', type: 'expense', parent_id: null },
] as PfCategory[]
const area = (name: string, category_id: string | null = null) => newItem('area', 0, { name, category_id })

describe('leer verlassene Posten', () => {
  it('entfernt nur, was neu und ganz leer ist', () => {
    const empty = area('')
    expect(isAbandoned(empty, [empty], new Set())).toBe(true)
    expect(isAbandoned(empty, [empty], new Set([empty.id]))).toBe(false)
    const project = newItem('project', 1, { parent_id: empty.id })
    expect(isAbandoned(empty, [empty, project], new Set())).toBe(false)
    const named = area('Kino')
    expect(isAbandoned(named, [named], new Set())).toBe(false)
  })
})

describe('Kategorie je Bereich', () => {
  it('erlaubt verschiedene Kategorien', () => {
    expect(areaConflict([area('Essen', 'g'), area('Hobbys')], cats)).toBeNull()
  })
  it('meldet doppelte Namen', () => {
    expect(areaConflict([area('Kino'), area(' kino')], cats)).toMatch(/gleich/)
  })
  it('meldet dieselbe Kategorie, auch ueber den Namen', () => {
    expect(areaConflict([area('Essen', 'g'), area('Gastro')], cats)).toMatch(/dieselbe Kategorie/)
  })
})
