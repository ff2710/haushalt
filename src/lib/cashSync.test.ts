// Bargeld-Orte nach einem teilweise gelungenen Speichern. Betraege erfunden.
import { describe, expect, it } from 'vitest'
import { planPlaceSync } from './cashSync'

const saved = [{ id: 'a', name: 'Geldbeutel', amount: 80, position: 0 }]

describe('Bargeld-Orte abgleichen', () => {
  it('schreibt nichts, wenn nichts geaendert ist', () => {
    expect(planPlaceSync(saved, [{ id: 'a', name: 'Geldbeutel', amount: 80 }])).toEqual({ remove: [], add: [], update: [] })
  })
  it('nimmt eine schon gespeicherte Aenderung wieder zurueck', () => {
    expect(planPlaceSync(saved, [{ id: 'a', name: 'Geldbeutel', amount: 50 }]).update).toEqual([
      { id: 'a', name: 'Geldbeutel', amount: 50, position: 0 },
    ])
  })
  it('loescht einen schon angelegten, dann entfernten Ort', () => {
    expect(planPlaceSync(saved, []).remove).toEqual(['a'])
  })
  it('legt Neues an und benennt Namenloses', () => {
    expect(planPlaceSync(saved, [{ id: 'a', name: 'Geldbeutel', amount: 80 }, { name: ' ', amount: 5 }]).add).toEqual([
      { index: 1, name: 'Ort 2', amount: 5, position: 1 },
    ])
  })
})
