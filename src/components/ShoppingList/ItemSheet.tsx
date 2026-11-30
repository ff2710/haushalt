import { useState } from 'react'
import { useApp } from '../../context/AppContext'
import { formatQuantity, quantityNumber } from '../../lib/format'
import Sheet, { useDirty } from '../ui/Sheet'
import { Group } from '../ui/List'
import { SelectRow, TextRow } from '../ui/Fields'
import type { ShoppingItem } from '../../types'

/** Bearbeiten eines Artikels: Name, Menge, Zuordnung, Anteil erhalten, Loeschen. */
export default function ItemSheet({
  item, focusPartial = false, onClose,
}: {
  item: ShoppingItem
  /** Aus dem Kontextmenue "Anteil erhalten" geoeffnet. */
  focusPartial?: boolean
  onClose: () => void
}) {
  const { updateItem, receivePart, removeItem, stores, categories, units } = useApp()
  const [name, setName]         = useState(item.name)
  const [quantity, setQuantity] = useState(formatQuantity(item.quantity, null))
  const [unit, setUnit]         = useState(item.unit ?? '')
  const [storeId, setStore]     = useState(item.store_id ?? '')
  const [categoryId, setCat]    = useState(item.category_id ?? '')
  const [got, setGot]           = useState('')
  const dirty = useDirty([name, quantity, unit, storeId, categoryId])

  const total = quantityNumber(item.quantity)
  const gotValue = quantityNumber(got)
  // Abziehen schliesst das Sheet — ungesicherte Aenderungen gingen verloren.
  const gotValid = gotValue !== null && !dirty

  // Nur Geaendertes schreiben: was die andere Person inzwischen an anderen
  // Feldern geaendert hat, bleibt stehen.
  const save = () => {
    const patch: Partial<ShoppingItem> = {}
    if (name.trim() !== item.name) patch.name = name.trim()
    if (quantity.trim() !== formatQuantity(item.quantity, null)) patch.quantity = quantity.trim() || null
    if ((unit || null) !== item.unit) patch.unit = unit || null
    if ((storeId || null) !== item.store_id) patch.store_id = storeId || null
    if ((categoryId || null) !== item.category_id) patch.category_id = categoryId || null
    return Object.keys(patch).length === 0 ? true : updateItem(item.id, patch)
  }

  const book = () => {
    if (!gotValid || gotValue === null) return
    void receivePart(item, gotValue)
    onClose()
  }

  const unitOptions = unit && !units.includes(unit) ? [unit, ...units] : units

  return (
    <Sheet
      title="Artikel"
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: 'Sichern', disabled: !name.trim(), onConfirm: save }}
    >
      <div className="space-y-6 pt-2">
        <Group>
          <TextRow label="Name" value={name} onChange={setName} enterKeyHint="done" />
        </Group>
        <Group>
          <TextRow inline label="Menge" value={quantity} onChange={setQuantity} inputMode="decimal" />
          <SelectRow label="Einheit" value={unit} onChange={setUnit}>
            <option value="">Keine</option>
            {unitOptions.map((u) => <option key={u} value={u}>{u}</option>)}
          </SelectRow>
        </Group>
        <Group>
          <SelectRow label="Laden" value={storeId} onChange={setStore}>
            <option value="">Ohne Laden</option>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </SelectRow>
          <SelectRow label="Kategorie" value={categoryId} onChange={setCat}>
            <option value="">Ohne Kategorie</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectRow>
        </Group>

        {total !== null && (
          <Group
            header="Anteil erhalten"
            footer={
              dirty
                ? 'Erst oben sichern, dann abziehen.'
                : `Von ${formatQuantity(item.quantity, item.unit)}. Der Rest bleibt auf der Liste.`
            }
          >
            <div className="flex min-h-[2.75rem] items-center gap-3 px-4">
              <input
                aria-label="Erhaltene Menge"
                autoFocus={focusPartial}
                inputMode="decimal"
                value={got}
                placeholder="Erhaltene Menge"
                onChange={(e) => setGot(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return
                  e.preventDefault()
                  book()
                }}
                className="min-w-0 flex-1 bg-transparent py-2.5 text-body placeholder:text-label2/70 focus:outline-none"
              />
              {item.unit && <span className="text-body text-label2">{item.unit}</span>}
              <button type="button" onClick={book} disabled={!gotValid} className="min-h-[44px] pl-2 text-body font-semibold text-tint disabled:opacity-35">
                Abziehen
              </button>
            </div>
          </Group>
        )}

        <Group>
          <button
            type="button"
            onClick={() => {
              removeItem(item)
              onClose()
            }}
            className="min-h-[2.75rem] w-full text-body text-negative active:bg-fill/15"
          >
            Artikel löschen
          </button>
        </Group>
      </div>
    </Sheet>
  )
}
