import { PlusIcon } from './Icon'

// Das Muster fuers Hinzufuegen in Listen — app-weit dasselbe: ein kleiner,
// gefuellter grauer Kreis. Klein genug, um der Liste nicht die Aufmerksamkeit
// zu nehmen; die Trefferflaeche ist trotzdem 44x44 (`hit`).

interface Props {
  onClick: () => void
  /** Was hier entsteht — wird vorgelesen und als Tooltip gezeigt. */
  label: string
  /** Zurueckhaltende Variante fuer verschachtelte Aktionen (Unterkategorie). */
  subtle?: boolean
}

export default function AddButton({ onClick, label, subtle = false }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={
        'hit flex shrink-0 items-center justify-center rounded-full text-label2 transition-transform duration-150 active:scale-90 ' +
        (subtle ? 'h-8 w-8 bg-fill/10' : 'h-7 w-7 bg-fill/20')
      }
    >
      <PlusIcon size={subtle ? 16 : 15} strokeWidth={2.5} />
    </button>
  )
}
