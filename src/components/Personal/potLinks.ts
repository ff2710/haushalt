// Was am Spartopf haengt. Ist er verknuepft, wird vor dem Loeschen gefragt:
// die Verknuepfungen lassen sich nicht zurueckholen.

import { usePlan } from '../../context/PlanContext'

export function usePotConsequences() {
  const { plans, items } = usePlan()
  /** null = nichts verknuepft, dann genuegt Rueckgaengig. */
  return (potId: string): string | null => {
    const parts = [
      items.some((i) => i.pot_id === potId && !i.done)
        ? 'Vorhaben mit Anteil aus diesem Topf belasten ihren Monat dann voll.'
        : '',
      items.some((i) => i.pot_booked_pot_id === potId)
        ? 'Bei erledigten Vorhaben lässt sich der Abzug nicht mehr zurückbuchen.'
        : '',
      plans.some((p) => p.close_pot_id === potId)
        ? 'Monatsabschlüsse verlieren die Zuordnung zu ihrer Buchung.'
        : '',
    ].filter(Boolean)
    return parts.length > 0 ? parts.join(' ') : null
  }
}
