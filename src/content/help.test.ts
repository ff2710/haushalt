// Die Hilfetexte muessen in sich stimmig bleiben.
import { describe, expect, it } from 'vitest'
import { FAQ, HELP, type HelpId } from './help'

describe('Hilfetexte', () => {
  const ids = Object.keys(HELP) as HelpId[]
  it('verweisen nur auf vorhandene, andere Themen', () => {
    for (const id of ids)
      for (const other of HELP[id].related) {
        expect(ids).toContain(other)
        expect(other).not.toBe(id)
      }
  })
  it('sind ausgefuellt', () => {
    for (const id of ids) {
      expect(HELP[id].title && HELP[id].what).toBeTruthy()
      expect(HELP[id].daily.length).toBeGreaterThan(0)
    }
    expect(FAQ.every((f) => f.question && f.answer)).toBe(true)
  })
})
