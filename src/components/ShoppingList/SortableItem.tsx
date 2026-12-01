import type React from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useApp } from '../../context/AppContext'
import { formatQuantity } from '../../lib/format'
import { GripIcon } from '../ui/Icon'
import { SwipeRow } from '../ui/List'
import type { ShoppingItem } from '../../types'

export function ItemText({ item }: { item: ShoppingItem }) {
  const qty = formatQuantity(item.quantity, item.unit)
  return (
    <>
      <span
        className={`line-clamp-2 min-w-0 flex-1 break-words text-body ${
          item.is_done ? 'text-label2 line-through' : 'text-label'
        }`}
      >
        {item.name}
      </span>
      {qty && <span className="flex-none text-subhead tabular-nums text-label2">{qty}</span>}
    </>
  )
}

export function CheckCircle({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
        checked ? 'border-tint bg-tint text-on-tint' : 'border-label3'
      }`}
    >
      {checked && (
        <svg width="12" height="10" viewBox="0 0 10 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="1,4 4,7 9,1" />
        </svg>
      )}
    </span>
  )
}

interface Props {
  item: ShoppingItem
  /** "Reihenfolge bearbeiten": Griffe statt Wischen und Antippen. */
  reordering: boolean
  /** Verschieben durch Halten und Ziehen ist gerade sinnvoll. */
  canDrag: boolean
  /** Irgendein Artikel haengt gerade am Finger. */
  dragging: boolean
  onOpen: (item: ShoppingItem) => void
  onMenu: (item: ShoppingItem, rect: DOMRect) => void
}

export default function SortableItem({ item, reordering, canDrag, dragging, onOpen, onMenu }: Props) {
  const { updateItem, removeItem } = useApp()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id, disabled: !canDrag })

  // Nur Finger und Maus: die Tastatur-Ausloeser lagen sonst auf demselben
  // Knopf wie "Bearbeiten" und wuerden Enter abfangen. Per Tastatur geht es
  // ueber "Reihenfolge bearbeiten".
  const hold = !reordering && canDrag
    ? {
        onTouchStart: listeners?.onTouchStart as React.TouchEventHandler | undefined,
        onMouseDown: listeners?.onMouseDown as React.MouseEventHandler | undefined,
      }
    : {}

  const row = (
    <div {...hold} className="flex min-h-[3.25rem] items-center pr-4">
      {/* Die ganze 44-pt-Flaeche hakt ab, nicht nur der Kreis. */}
      <button
        type="button"
        role="checkbox"
        aria-checked={item.is_done}
        aria-label={`${item.name} eingekauft`}
        onClick={() => void updateItem(item.id, { is_done: !item.is_done })}
        className="flex min-h-[3.25rem] w-14 flex-none items-center justify-center"
      >
        <CheckCircle checked={item.is_done} />
      </button>
      <button
        type="button"
        disabled={reordering}
        onClick={() => onOpen(item)}
        className="flex min-h-[3.25rem] min-w-0 flex-1 items-center gap-3 py-2 text-left"
      >
        <ItemText item={item} />
      </button>
      {reordering && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`${item.name} verschieben`}
          className="-mr-3 flex h-11 w-11 flex-none cursor-grab touch-none items-center justify-center text-label2 active:cursor-grabbing"
        >
          <GripIcon size={14} />
        </button>
      )}
    </div>
  )

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0 : 1 }}
    >
      {reordering ? (
        <div className="bg-surface">{row}</div>
      ) : (
        <SwipeRow
          onDelete={() => removeItem(item)}
          // Beim Verschieben uebernimmt das Halten auch das Menue.
          onLongPress={canDrag ? undefined : (rect) => onMenu(item, rect)}
          onSecondaryClick={(rect) => onMenu(item, rect)}
          // Solange ein Artikel gezogen wird, wischt und loescht nichts.
          disabled={dragging}
        >
          {row}
        </SwipeRow>
      )}
    </div>
  )
}
