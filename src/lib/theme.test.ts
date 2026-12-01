import { describe, expect, it } from 'vitest'
import { isThemeChoice, resolveTheme } from './theme'

describe('Darstellung', () => {
  it('folgt bei Automatisch dem Geraet', () => {
    expect(resolveTheme('auto', true)).toBe('dark')
    expect(resolveTheme('auto', false)).toBe('light')
  })
  it('bleibt bei eigener Wahl dabei', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
  it('verwirft Unsinn', () => {
    expect(isThemeChoice('blau')).toBe(false)
    expect(isThemeChoice(null)).toBe(false)
  })
})
