// Die Rechnung hinter dem Rahmen, mit typischen iPhone-Faellen.
import { describe, expect, it } from 'vitest'
import { computeFrame, scrollNeeded } from './viewport'

const frame = (visualHeight: number, offsetTop = 0, layoutHeight = 844, scale = 1) =>
  computeFrame({ layoutHeight, visualHeight, offsetTop, scale })

describe('sichtbarer Ausschnitt', () => {
  it('ohne Tastatur: ganzer Bildschirm', () => {
    expect(frame(844)).toEqual({ top: 0, height: 844, keyboard: false })
  })
  it('mit Tastatur: niedriger', () => {
    expect(frame(464)).toEqual({ top: 0, height: 464, keyboard: true })
  })
  it('von iOS nach oben geschoben: Rahmen wandert mit', () => {
    expect(frame(464, 260)).toEqual({ top: 260, height: 464, keyboard: true })
  })
  it('auch ganz nach unten geschoben bleibt die Hoehe die sichtbare', () => {
    expect(frame(464, 380)).toEqual({ top: 380, height: 464, keyboard: true })
  })
  it('eine Adressleiste ist keine Tastatur', () => {
    expect(frame(760)?.keyboard).toBe(false)
  })
  it('beim Zoomen und ohne Messwert nichts nachfuehren', () => {
    expect(frame(400, 100, 844, 2)).toBeNull()
    expect(computeFrame({ layoutHeight: 844 })).toBeNull()
    expect(frame(0)).toBeNull()
  })
  it('rundet und wird nie negativ', () => {
    expect(frame(463.6, -3)).toEqual({ top: 0, height: 464, keyboard: true })
  })
})

describe('Feld ins Sichtfeld holen', () => {
  const box = { top: 100, bottom: 500 }
  it('bewegt nichts, wenn das Feld zu sehen ist', () => {
    expect(scrollNeeded({ top: 200, bottom: 244 }, box)).toBe(0)
  })
  it('scrollt nur so weit wie noetig', () => {
    expect(scrollNeeded({ top: 480, bottom: 524 }, box)).toBe(36)
    expect(scrollNeeded({ top: 80, bottom: 124 }, box)).toBe(-32)
  })
  it('schiebt den Anfang eines hohen Feldes nie oben hinaus', () => {
    expect(scrollNeeded({ top: 150, bottom: 700 }, box)).toBe(38)
  })
})
