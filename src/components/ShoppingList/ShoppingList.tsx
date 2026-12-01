import { useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { useApp } from '../../context/AppContext'
import type { ShoppingItem, ViewMode, ItemSort } from '../../types'
import { isStringList, oneOf, useStored } from '../../lib/useStored'
import { formatQuantity, plural, quantityNumber } from '../../lib/format'
import AddItemForm from './AddItemForm'
import ItemSheet from './ItemSheet'
import GroupSheet from './GroupSheet'
import SortableItem, { ItemText } from './SortableItem'
import { CheckCircle } from '../ui/CheckCircle'
import { activation, wasHeldOnly } from './dragRules'
import { toastEmitter } from '../../lib/toastEmitter'
import Page from '../ui/Page'
import Fab from '../ui/Fab'
import Menu, { type MenuEntry } from '../ui/Menu'
import { SheetHost } from '../ui/Sheet'
import EmptyState from '../ui/EmptyState'
import SettingsButton from '../ui/SettingsButton'
import { SkeletonBlock } from '../ui/Skeleton'
import { BasketIcon, ChevronRightIcon, MoreIcon } from '../ui/Icon'

interface Group {
  key:   string
  title: string
  items: ShoppingItem[]
}

const SORTS: { value: ItemSort; label: string }[] = [
  { value: 'custom',  label: 'Manuell' },
  { value: 'created', label: 'Datum' },
  { value: 'alpha',   label: 'Name' },
]

const MODES: { value: ViewMode; label: string }[] = [
  { value: 'all',      label: 'Keine' },
  { value: 'store',    label: 'Laden' },
  { value: 'category', label: 'Kategorie' },
]

export default function ShoppingList() {
  const {
    loading, loadError, reload,
    items, stores, categories,
    reorderItems, updateItem, removeItem,
  } = useApp()

  // Ansichtseinstellungen bleiben je Geraet erhalten.
  const [mode, setMode] = useStored<ViewMode>('einkauf.gruppierung', 'all', oneOf('all', 'store', 'category'))
  const [sort, setSort] = useStored<ItemSort>('einkauf.sortierung', 'custom', oneOf('custom', 'created', 'alpha'))
  const [collapsed, setCollapsed] = useStored<string[]>('einkauf.eingeklappt', [], isStringList)

  const [adding, setAdding]       = useState(false)
  const [reordering, setReorder]  = useState(false)
  const [newGroup, setNewGroup]   = useState<'store' | 'category' | null>(null)
  const [editing, setEditing]     = useState<{ item: ShoppingItem; partial: boolean } | null>(null)
  const [viewMenu, setViewMenu]   = useState<DOMRect | null>(null)
  const [rowMenu, setRowMenu]     = useState<{ item: ShoppingItem; rect: DOMRect } | null>(null)
  const [activeId, setActiveId]   = useState<string | null>(null)
  // Erst wenn der Finger wirklich gezogen hat, darf die Liste selbst scrollen.
  // Sonst reichte beim Halten am Rand ein Zittern von einem Pixel, und sie
  // schob den Artikel quer durch die gemeinsame Liste.
  const movedRef = useRef(false)
  const [moved, setMoved] = useState(false)

  // Von Hand verschieben ergibt Sinn bei manueller Reihenfolge — oder, in
  // jeder Sortierung, um einen Artikel in eine andere Gruppe zu ziehen.
  const canDrag = reordering || sort === 'custom' || mode !== 'all'

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: activation(reordering) }),
    useSensor(TouchSensor, { activationConstraint: activation(reordering) }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const sorted = useMemo(() => {
    const arr = [...items]
    if (sort === 'alpha')   return arr.sort((a, b) => a.name.localeCompare(b.name, 'de'))
    if (sort === 'created') return arr.sort((a, b) => a.created_at.localeCompare(b.created_at))
    return arr.sort((a, b) => a.position - b.position)
  }, [items, sort])

  const groups: Group[] = useMemo(() => {
    if (mode === 'all') {
      return [{ key: 'all', title: '', items: sorted }]
    }
    if (mode === 'store') {
      const result: Group[] = stores.map((s) => ({
        key: s.id, title: s.name,
        items: sorted.filter((i) => i.store_id === s.id),
      }))
      const orphans = sorted.filter((i) => !i.store_id || !stores.some((s) => s.id === i.store_id))
      if (orphans.length) result.push({ key: 'none', title: 'Ohne Laden', items: orphans })
      return result.filter((g) => g.items.length > 0)
    }
    const result: Group[] = categories.map((c) => ({
      key: c.id, title: c.name,
      items: sorted.filter((i) => i.category_id === c.id),
    }))
    const orphans = sorted.filter(
      (i) => !i.category_id || !categories.some((c) => c.id === i.category_id)
    )
    if (orphans.length) result.push({ key: 'none', title: 'Ohne Kategorie', items: orphans })
    return result.filter((g) => g.items.length > 0)
  }, [mode, sorted, stores, categories])

  const activeItem = activeId ? items.find((i) => i.id === activeId) ?? null : null

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null)
    const { active, over } = event
    // Nur gehalten, nicht gezogen: das Menue zum Artikel.
    if (!reordering && !movedRef.current && wasHeldOnly(event.delta)) {
      const item = items.find((i) => i.id === active.id)
      const rect = active.rect.current.initial
      if (item && rect) setRowMenu({ item, rect: rect as DOMRect })
      return
    }
    if (!over) return
    const activeIdStr = active.id as string
    const overId      = over.id  as string

    const sourceGroup = groups.find((g) => g.items.some((i) => i.id === activeIdStr))
    const targetGroup = groups.find((g) => g.items.some((i) => i.id === overId))
    if (!sourceGroup || !targetGroup) return

    if (mode !== 'all' && sourceGroup.key !== targetGroup.key) {
      const newId = targetGroup.key === 'none' ? null : targetGroup.key
      updateItem(activeIdStr, mode === 'store' ? { store_id: newId } : { category_id: newId })
      return
    }
    if (activeIdStr === overId) return
    if (sort !== 'custom' && !reordering) {
      toastEmitter.emit('Zum Umsortieren oben rechts „Manuell“ wählen.')
      return
    }

    const ids      = sourceGroup.items.map((i) => i.id)
    const oldIndex = ids.indexOf(activeIdStr)
    const newIndex = ids.indexOf(overId)
    if (oldIndex === -1 || newIndex === -1) return

    const newOrderIds = arrayMove(ids, oldIndex, newIndex)
    const groupSet    = new Set(ids)
    let qi = 0
    const byId    = new Map(sorted.map((i) => [i.id, i]))
    const newFull = sorted.map((it) =>
      groupSet.has(it.id) ? byId.get(newOrderIds[qi++])! : it
    )
    reorderItems(newFull)
  }

  const viewEntries: MenuEntry[] = [
    { header: 'Sortieren nach' },
    ...SORTS.map((s) => ({
      label: s.label,
      checked: sort === s.value,
      onSelect: () => { setSort(s.value); if (s.value !== 'custom') setReorder(false) },
    })),
    'separator',
    { header: 'Gruppieren nach' },
    ...MODES.map((m) => ({ label: m.label, checked: mode === m.value, onSelect: () => setMode(m.value) })),
    'separator',
    {
      label: 'Reihenfolge bearbeiten',
      disabled: items.length < 2,
      // Von Hand sortieren geht nur in der manuellen Reihenfolge.
      onSelect: () => { setSort('custom'); setReorder(true) },
    },
    { label: 'Neuer Laden …', onSelect: () => setNewGroup('store') },
    { label: 'Neue Kategorie …', onSelect: () => setNewGroup('category') },
  ]

  const rowEntries: MenuEntry[] = rowMenu
    ? [
        { label: 'Bearbeiten', onSelect: () => setEditing({ item: rowMenu.item, partial: false }) },
        ...(quantityNumber(rowMenu.item.quantity) !== null
          ? [{ label: 'Anteil erhalten', onSelect: () => setEditing({ item: rowMenu.item, partial: true }) }]
          : []),
        'separator' as const,
        { label: 'Artikel löschen', destructive: true, onSelect: () => removeItem(rowMenu.item) },
      ]
    : []

  const actions = reordering ? (
    <button type="button" onClick={() => setReorder(false)} className="min-h-[44px] px-1 text-body font-semibold text-tint">
      Fertig
    </button>
  ) : (
    <>
      <button
        type="button"
        aria-label="Darstellung und Sortierung"
        aria-haspopup="menu"
        onClick={(e) => setViewMenu(e.currentTarget.getBoundingClientRect())}
        className="flex h-11 w-11 items-center justify-center text-tint active:opacity-60"
      >
        <MoreIcon size={26} />
      </button>
      <SettingsButton />
    </>
  )

  const open = items.filter((i) => !i.is_done).length
  const rows = (list: ShoppingItem[]) => (
    <SortableContext items={list.map((i) => i.id)} strategy={verticalListSortingStrategy}>
      <div className="divide-y divide-sep">
        {list.map((item) => (
          <SortableItem
            key={item.id}
            item={item}
            reordering={reordering}
            canDrag={canDrag}
            dragging={activeId !== null}
            onOpen={(it) => setEditing({ item: it, partial: false })}
            onMenu={(it, rect) => setRowMenu({ item: it, rect })}
          />
        ))}
      </div>
    </SortableContext>
  )

  return (
    <div className="relative h-full">
      <Page
        title="Einkauf"
        subtitle={loading ? undefined : plural(open, 'Artikel offen', 'Artikel offen')}
        actions={actions}
        fab
      >
        {loading ? (
          <div className="space-y-2" aria-label="Lädt">
            <SkeletonBlock className="h-14 w-full" />
            <SkeletonBlock className="h-14 w-full" />
            <SkeletonBlock className="h-14 w-full" />
          </div>
        ) : items.length === 0 ? (
          loadError ? (
            <EmptyState title="Liste nicht geladen" text="Prüf deine Verbindung." action={{ label: 'Erneut laden', onClick: () => void reload() }} />
          ) : (
            <EmptyState
              icon={<BasketIcon size={44} />}
              title="Alles eingekauft"
              action={{ label: 'Artikel hinzufügen', onClick: () => setAdding(true) }}
            />
          )
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            autoScroll={reordering || moved}
            onDragStart={(e: DragStartEvent) => {
              movedRef.current = false
              setMoved(false)
              setActiveId(e.active.id as string)
            }}
            onDragMove={({ delta }) => {
              if (!movedRef.current && !wasHeldOnly(delta)) {
                movedRef.current = true
                setMoved(true)
              }
            }}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveId(null)}
          >
            <div className="space-y-5">
              {groups.map((group) => {
                const isCollapsed = !!group.title && collapsed.includes(group.key) && !reordering
                return (
                  <section key={group.key}>
                    {group.title && (
                      <h2>
                        <button
                          type="button"
                          aria-expanded={!isCollapsed}
                          onClick={() =>
                            setCollapsed(
                              isCollapsed
                                ? collapsed.filter((k) => k !== group.key)
                                : [...collapsed, group.key],
                            )
                          }
                          className="flex min-h-[2.75rem] w-full items-center gap-2 px-4 text-left"
                        >
                          <span className="min-w-0 truncate text-body font-semibold text-label">{group.title}</span>
                          <span className="text-footnote tabular-nums text-label2">{group.items.length}</span>
                          <motion.span animate={{ rotate: isCollapsed ? 0 : 90 }} className="ml-auto text-label2" aria-hidden>
                            <ChevronRightIcon size={15} strokeWidth={2.5} />
                          </motion.span>
                        </button>
                      </h2>
                    )}
                    <AnimatePresence initial={false}>
                      {!isCollapsed && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.22 }}
                          className="overflow-hidden rounded-xl bg-surface"
                        >
                          {rows(group.items)}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </section>
                )
              })}
            </div>
            {!reordering && sort === 'custom' && items.length > 1 && (
              <p className="mt-3 px-4 text-footnote text-label2">
                Zum Verschieben einen Artikel kurz gedrückt halten und ziehen.
              </p>
            )}
            <DragOverlay dropAnimation={{ duration: 180, easing: 'ease' }}>
              {activeItem ? (
                // Sichtbar angehoben: so merkt man, dass sich jetzt ziehen laesst.
                <div className="flex min-h-[3.25rem] scale-[1.03] items-center rounded-xl bg-surface pr-4 shadow-float ring-1 ring-sep">
                  <span className="flex w-14 flex-none justify-center"><CheckCircle checked={activeItem.is_done} /></span>
                  <span className="flex min-w-0 flex-1 items-center gap-3"><ItemText item={activeItem} /></span>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </Page>

      {!reordering && <Fab label="Artikel hinzufügen" onClick={() => setAdding(true)} />}

      <Menu anchor={viewMenu} label="Darstellung" entries={viewEntries} onClose={() => setViewMenu(null)} />
      <Menu
        anchor={rowMenu?.rect ?? null}
        label={rowMenu ? `${rowMenu.item.name}, ${formatQuantity(rowMenu.item.quantity, rowMenu.item.unit)}` : 'Artikel'}
        entries={rowEntries}
        onClose={() => setRowMenu(null)}
      />

      <AddItemForm open={adding} onClose={() => setAdding(false)} />
      <SheetHost open={editing !== null}>
        {editing && (
          <ItemSheet item={editing.item} focusPartial={editing.partial} onClose={() => setEditing(null)} />
        )}
      </SheetHost>
      <SheetHost open={newGroup !== null}>
        {newGroup && <GroupSheet kind={newGroup} onClose={() => setNewGroup(null)} />}
      </SheetHost>
    </div>
  )
}
