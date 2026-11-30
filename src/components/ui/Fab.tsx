import { PlusIcon } from './Icon'

/** Hinzufuegen in der Daumenzone — in beiden Gemeinsam-Tabs gleich. */
export default function Fab({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="absolute bottom-4 right-4 z-10 flex h-14 w-14 items-center justify-center rounded-full bg-tint text-on-tint shadow-float transition-transform active:scale-90"
    >
      <PlusIcon size={26} />
    </button>
  )
}
