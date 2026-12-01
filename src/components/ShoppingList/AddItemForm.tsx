import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useApp } from '../../context/AppContext'
import { PlusIcon } from '../ui/Icon'
import Sheet, { SheetHost } from '../ui/Sheet'
import { Group } from '../ui/List'
import { SelectRow, TextRow } from '../ui/Fields'

// Serienerfassung nach Apple-Muster:
// - Steht etwas im Feld: rechts "Hinzufuegen" (legt an, Sheet und Fokus
//   bleiben), links "Abbrechen" (fragt vor dem Verwerfen nach).
// - Ist das Feld leer: rechts "Fertig" (schliesst).
// - Return legt ebenfalls an und bleibt fuer den naechsten Artikel offen.
// Herunterziehen oder Tippen daneben fragt nach, wenn schon etwas dasteht.

export default function AddItemForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <SheetHost open={open}>
      <AddItemSheet onClose={onClose} />
    </SheetHost>
  )
}

function AddItemSheet({ onClose }: { onClose: () => void }) {
  const { addItem, stores, categories, addStore, addCategory, units } = useApp()
  const [name, setName]               = useState('')
  const [quantity, setQuantity]       = useState('')
  const [unit, setUnit]               = useState('')
  const [storeId, setStoreId]         = useState('')
  const [categoryId, setCategoryId]   = useState('')
  const [addingFor, setAddingFor]     = useState<'store' | 'category' | null>(null)
  const [newGroupName, setNewGroupName] = useState('')
  const [groupError, setGroupError]   = useState('')
  const [busy, setBusy]               = useState(false)
  const [justAdded, setJustAdded]     = useState(false)

  const nameRef        = useRef<HTMLInputElement>(null)
  const newStoreRef    = useRef<HTMLInputElement>(null)
  const newCategoryRef = useRef<HTMLInputElement>(null)
  // Doppel-Sperre. Als Ref, weil sie sofort greifen muss; `busy` ist nur fürs UI.
  const busyRef        = useRef(false)
  const flashTimer     = useRef<ReturnType<typeof setTimeout>>()
  // Return während eines laufenden Speicherns: vorgemerkt statt verschluckt.
  const queuedRef      = useRef(false)
  // Aktueller Stand der Felder, lesbar auch nach einem await.
  const draftRef       = useRef({ name, quantity, unit, categoryId })
  draftRef.current     = { name, quantity, unit, categoryId }

  // Faengt spaete Antworten ab, wenn das Sheet schon zu ist.
  const aliveRef = useRef(true)
  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      clearTimeout(flashTimer.current)
    }
  }, [])

  // Das Sheet bleibt nach dem Anlegen offen (wie Apple Erinnerungen), weil wir
  // meist mehrere Artikel am Stück eintragen. Das dreht das automatische
  // Schließen aus 925bce5 zurück. Dessen Grund bleibt gelöst: der Knopf sitzt
  // weiter oben und nicht unten hinter der Tastatur.
  //
  // iOS-Fokus: Safari öffnet die Tastatur oft nicht, wenn focus() erst nach
  // einem await kommt. Der Return-Weg braucht das nicht: preventDefault auf
  // Enter, kein blur(), und das Namensfeld wird nie disabled, readOnly oder neu
  // gemountet (auch nicht während busy). Auf diesem Weg gibt der Code den Fokus
  // also nie ab. Ob iOS die Tastatur wirklich oben lässt, zeigt nur das Gerät.
  const add = async () => {
    const trimmed = name.trim()
    if (!trimmed || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setJustAdded(false)
    clearTimeout(flashTimer.current)

    // Vor dem await leeren: wer schon den nächsten Artikel tippt, soll ihn
    // nicht durch die Server-Antwort verlieren. Der Laden bleibt gesetzt.
    setName(''); setQuantity(''); setUnit(''); setCategoryId('')

    const ok = await addItem({
      name:        trimmed,
      quantity:    quantity.trim() || null,
      unit:        unit || null,
      store_id:    storeId    || null,
      category_id: categoryId || null,
    })
    if (!aliveRef.current) return
    busyRef.current = false
    setBusy(false)

    const now = draftRef.current
    if (!ok) {
      queuedRef.current = false
      // Eingabe nur als Ganzes zurückholen, und nur in ein unberührtes Formular.
      // Sonst mischen sich alter und neuer Artikel; der Toast nennt den Namen.
      if (!now.name && !now.quantity && !now.unit && !now.categoryId) {
        setName(name); setQuantity(quantity); setUnit(unit); setCategoryId(categoryId)
      }
      return
    }
    setJustAdded(true)
    flashTimer.current = setTimeout(() => setJustAdded(false), 1200)
  }

  // Vorgemerktes Return nachholen. Als Effekt, damit add() die Felder und die
  // Artikelliste (für `position`) aus dem neuen Render sieht.
  useEffect(() => {
    if (busy || !queuedRef.current) return
    queuedRef.current = false
    void add()
  }, [busy])

  const hasInput = !!(name.trim() || quantity.trim())

  // Der Knopf oben rechts: "Hinzufügen", solange etwas dasteht, sonst "Fertig".
  const headerAction = () => {
    if (!hasInput) {
      onClose()
      return
    }
    nameRef.current?.focus()
    void add()
  }

  // Return in Name oder Menge (Hardware-Tastatur): anlegen und offen bleiben.
  // focus() läuft synchron im Tastendruck, also vor jedem await. Im Namensfeld
  // ändert es nichts, aus der Menge springt es zurück zum Namen.
  const handleReturn = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (!name.trim()) return
    nameRef.current?.focus()
    if (busyRef.current) { queuedRef.current = true; return }
    void add()
  }

  const startAddNew = (for_: 'store' | 'category') => {
    setAddingFor(for_)
    setNewGroupName('')
    setGroupError('')
    setTimeout(() => {
      if (for_ === 'store') newStoreRef.current?.focus()
      else newCategoryRef.current?.focus()
    }, 80)
  }

  const confirmNewGroup = async () => {
    const trimmed = newGroupName.trim()
    if (!trimmed) return
    const list = addingFor === 'store' ? stores : categories
    if (list.some((g) => g.name.toLowerCase() === trimmed.toLowerCase())) {
      setGroupError(addingFor === 'store' ? 'Laden bereits vorhanden' : 'Kategorie bereits vorhanden')
      return
    }
    setGroupError('')
    const created = addingFor === 'store' ? await addStore(trimmed) : await addCategory(trimmed)
    if (created) {
      if (addingFor === 'store') setStoreId(created.id)
      else setCategoryId(created.id)
    }
    setAddingFor(null)
    setNewGroupName('')
  }

  const chip = (active: boolean) =>
    'hit min-h-[2.25rem] flex-none rounded-full px-3.5 text-subhead ' +
    (active ? 'bg-tint font-semibold text-on-tint' : 'bg-fill/15 text-label')

  const groupChips = (
    for_: 'store' | 'category',
    list: { id: string; name: string }[],
    selected: string,
    select: (id: string) => void,
  ) => (
    <section>
      <h3 className="mb-1.5 px-4 text-footnote text-label2">{for_ === 'store' ? 'Laden' : 'Kategorie'}</h3>
      <div
        role="radiogroup"
        aria-label={for_ === 'store' ? 'Laden' : 'Kategorie'}
        className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1"
      >
        {[{ id: '', name: for_ === 'store' ? 'Keiner' : 'Keine' }, ...list].map((g) => (
          <button
            key={g.id}
            type="button"
            role="radio"
            aria-checked={selected === g.id}
            // Das Namensfeld behaelt den Fokus, die Tastatur bleibt offen.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => select(g.id)}
            className={chip(selected === g.id)}
          >
            {g.name}
          </button>
        ))}
        <button type="button" onClick={() => startAddNew(for_)} className={chip(false) + ' flex items-center gap-1 text-tint'}>
          <PlusIcon size={12} strokeWidth={2.5} />
          Neu
        </button>
      </div>
      {addingFor === for_ && (
        <div className="mt-2">
          <div className="flex items-center gap-2 rounded-xl bg-surface pl-4 pr-2">
            <input
              ref={for_ === 'store' ? newStoreRef : newCategoryRef}
              aria-label={for_ === 'store' ? 'Name des neuen Ladens' : 'Name der neuen Kategorie'}
              value={newGroupName}
              onChange={(e) => { setNewGroupName(e.target.value); setGroupError('') }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void confirmNewGroup() } }}
              placeholder={for_ === 'store' ? 'Neuer Laden' : 'Neue Kategorie'}
              className="min-w-0 flex-1 bg-transparent py-2.5 text-body placeholder:text-label2/70 focus:outline-none"
            />
            <button type="button" onClick={() => void confirmNewGroup()} className="min-h-[44px] px-2 text-body font-semibold text-tint">
              Anlegen
            </button>
          </div>
          {groupError && <p role="alert" className="mt-1 px-4 text-footnote text-negative">{groupError}</p>}
        </div>
      )}
    </section>
  )

  return (
    <Sheet
      title="Neue Artikel"
      onClose={onClose}
      cancelLabel={hasInput ? 'Abbrechen' : null}
      dirty={hasInput}
      confirm={{
        label: hasInput ? 'Hinzufügen' : 'Fertig',
        keepOpen: true,
        disabled: hasInput && (!name.trim() || busy),
        onConfirm: headerAction,
      }}
    >
      <div className="space-y-5 pt-2">
        <Group>
          <TextRow
            label="Artikelname"
            placeholder="Was wird gebraucht?"
            inputRef={nameRef}
            autoFocus
            value={name}
            onChange={(v) => { queuedRef.current = false; setName(v) }}
            onKeyDown={handleReturn}
            enterKeyHint="enter"
          />
        </Group>
        <div role="status" className="keyboard-tight !mt-1 h-5 px-4 text-footnote font-semibold text-positive">
          <AnimatePresence>
            {justAdded && (
              <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                ✓ Hinzugefügt
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <Group className="keyboard-pair !mt-1">
          <TextRow inline label="Menge" value={quantity} onChange={setQuantity} onKeyDown={handleReturn} inputMode="decimal" />
          <SelectRow label="Einheit" value={unit} onChange={setUnit}>
            <option value="">Keine</option>
            {units.map((u) => <option key={u} value={u}>{u}</option>)}
          </SelectRow>
        </Group>
        {groupChips('store', stores, storeId, setStoreId)}
        {groupChips('category', categories, categoryId, setCategoryId)}
      </div>
    </Sheet>
  )
}
