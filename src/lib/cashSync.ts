// Abgleich der Bargeld-Orte: was ist zu loeschen, anzulegen, zu aendern?
// Verglichen wird mit dem Stand, der WIRKLICH gespeichert ist — nach einem nur
// teilweise gelungenen Speichern ist das nicht mehr der vom Oeffnen.

export interface SavedPlace {
  id: string
  name: string
  amount: number
  position: number
}

export interface PlaceDraft {
  id?: string
  name: string
  amount: number
}

export interface PlaceSync {
  remove: string[]
  add: { index: number; name: string; amount: number; position: number }[]
  update: SavedPlace[]
}

export function planPlaceSync(saved: SavedPlace[], drafts: PlaceDraft[]): PlaceSync {
  const kept = new Set(drafts.map((d) => d.id))
  const result: PlaceSync = {
    remove: saved.filter((s) => !kept.has(s.id)).map((s) => s.id),
    add: [],
    update: [],
  }
  drafts.forEach((draft, position) => {
    const name = draft.name.trim() || `Ort ${position + 1}`
    const before = saved.find((s) => s.id === draft.id)
    if (!before) {
      result.add.push({ index: position, name, amount: draft.amount, position })
    } else if (before.name !== name || Number(before.amount) !== draft.amount || before.position !== position) {
      result.update.push({ id: before.id, name, amount: draft.amount, position })
    }
  })
  return result
}
