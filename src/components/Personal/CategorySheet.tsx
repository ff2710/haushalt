import { useMemo, useState } from 'react'
import Sheet, { SheetHost, useDirty } from '../ui/Sheet'
import ActionSheet from '../ui/ActionSheet'
import { Group } from '../ui/List'
import { AmountRow, DeleteRow, SelectRow, TextRow } from '../ui/Fields'
import { isBadEuroInput, parseEuroInput } from '../../lib/amount'
import { formatAmountInput, plural } from '../../lib/format'
import { usePersonal } from '../../context/PersonalContext'
import { usePlan } from '../../context/PlanContext'
import { PF_CATEGORY_COLORS } from '../../constants'
import { categoryColorMap } from '../../lib/categoryColors'
import type { PfCategory, PfCategoryType, PfPlanningBucket } from '../../types'

const BUCKETS: [PfPlanningBucket, string][] = [
  ['fix', 'Fixkosten'],
  ['freizeit', 'Freizeit'],
  ['sparen', 'Sparen'],
]

interface Props {
  open: boolean
  onClose: () => void
  /** null = neu anlegen. */
  category: PfCategory | null
  /** Bindend beim Anlegen — kommt aus dem Abschnitt, aus dem heraus geklickt
   *  wurde. Beim Bearbeiten steht die Art ohnehin schon fest. */
  type: PfCategoryType
  /** Bindend beim Anlegen: null = Hauptkategorie, sonst die Elternkategorie. */
  parentId: string | null
}

/**
 * Kategorien anlegen und bearbeiten.
 *
 * Beim Anlegen gibt es bewusst KEINE Auswahl fuer Art und Einordnung: wer auf
 * „+ Ausgaben-Kategorie" tippt, will eine Ausgaben-Hauptkategorie, und wer das
 * Plus an „Freizeit" antippt, will eine Unterkategorie darunter. Beides noch
 * einmal zur Wahl zu stellen waere nur eine Gelegenheit, es falsch zu machen.
 *
 * Bleibt genau ein Feld, das immer noetig ist — der Name — und die Farbe bei
 * Hauptkategorien. Verschoben wird nur beim Bearbeiten, wo es auch gebraucht
 * wird (versehentlich falsch einsortiert).
 */
export default function CategorySheet({ open, ...props }: Props) {
  return (
    <SheetHost open={open}>
      <Form {...props} />
    </SheetHost>
  )
}

const WARN_STEPS = [0.5, 0.7, 0.8, 0.9]

function Form({ onClose, category, type, parentId }: Omit<Props, 'open'>) {
  const { categories, transactions, txError, addCategory, updateCategory, deleteCategory } = usePersonal()
  const { items: planItems } = usePlan()

  const [name, setName] = useState(category?.name ?? '')
  const [color, setColor] = useState<string>(category?.color ?? PF_CATEGORY_COLORS[0])
  const [parent, setParentId] = useState<string | null>(category ? category.parent_id : parentId)
  const [bucket, setBucket] = useState<PfPlanningBucket | null>(category?.planning_bucket ?? null)
  const [budgetRaw, setBudget] = useState(() => formatAmountInput(category?.monthly_budget || null))
  const [warnRatio, setWarn] = useState(Number(category?.warn_ratio ?? 0.8))
  const [askDelete, setAskDelete] = useState(false)
  const dirty = useDirty([name, color, parent, bucket, budgetRaw, warnRatio])

  // Beim Bearbeiten gilt die Art der Kategorie, beim Anlegen die des Abschnitts.
  const effectiveType = category?.type ?? type
  const budget = parseEuroInput(budgetRaw)

  const children = useMemo(
    () => (category ? categories.filter((c) => c.parent_id === category.id) : []),
    [categories, category],
  )
  const hasChildren = children.length > 0

  const parentCategory = parent ? (categories.find((c) => c.id === parent) ?? null) : null

  // Ziele zum Verschieben: nur Hauptkategorien derselben Art, nie man selbst.
  const moveTargets = useMemo(
    () =>
      categories.filter(
        (c) => c.parent_id === null && c.type === effectiveType && c.id !== category?.id,
      ),
    [categories, effectiveType, category],
  )

  // Vorschau der abgeleiteten Farbe: dieselbe Funktion, die auch Sankey und
  // Donut benutzen — was hier zu sehen ist, steht spaeter so im Diagramm.
  const derivedColor = useMemo(() => {
    if (!parentCategory) return null
    const siblings = categories.filter(
      (c) => c.parent_id === parentCategory.id && c.id !== category?.id,
    )
    const own = {
      id: category?.id ?? '__neu',
      name: name.trim() || 'Neu',
      color,
      parent_id: parentCategory.id,
    }
    return categoryColorMap([parentCategory, ...siblings, own]).get(own.id) ?? parentCategory.color
  }, [parentCategory, categories, category, name, color])

  const trimmed = name.trim()

  // Doppelte Namen faengt der Unique-Index ohnehin ab; hier vorab gemeldet,
  // damit man es sieht, bevor man auf Speichern drueckt.
  //
  // Bewusst strenger als die Datenbank: die vergleicht Gross-/Kleinschreibung
  // mit, "Auto" neben "auto" waere dort also erlaubt. Zwei Kategorien, die sich
  // nur darin unterscheiden, sind in einer Liste aber nicht auseinanderzuhalten.
  const duplicate = categories.some(
    (c) =>
      c.id !== category?.id &&
      c.type === effectiveType &&
      c.parent_id === parent &&
      c.name.toLowerCase() === trimmed.toLowerCase(),
  )

  // Ein Budget von 0 waere sofort ueberschritten; leer heisst "kein Budget".
  const valid = trimmed.length > 0 && !duplicate && !isBadEuroInput(budgetRaw)

  const save = async () => {
    const payload = {
      name: trimmed,
      type: effectiveType,
      // Unterkategorien tragen die abgeleitete Farbe des Elternteils. Der Wert
      // wird trotzdem gespeichert, damit eine spaeter hochgestufte Kategorie
      // (Elternteil geloescht) nicht farblos dasteht.
      color: parentCategory ? (derivedColor ?? parentCategory.color) : color,
      parent_id: parent,
      // Die Gruppe haengt an der Hauptkategorie. Eine Unterkategorie erbt sie
      // ueber ihr Elternteil und traegt deshalb selbst keine.
      planning_bucket: parentCategory ? null : bucket,
      monthly_budget: effectiveType === 'expense' ? budget : null,
      warn_ratio: warnRatio,
    }
    return category ? updateCategory(category.id, payload) : !!(await addCategory(payload))
  }

  const used = category && !txError
    ? transactions.filter((t) => t.category_id === category.id).length
    : null
  const inPlans = !!category && planItems.some((i) => i.kind === 'area' && i.category_id === category.id)
  const consequences = [
    used === null
      ? 'Gebuchtes bleibt erhalten, verliert aber die Kategorie.'
      : used > 0
        ? `${plural(used, 'Buchung bleibt erhalten, verliert', 'Buchungen bleiben erhalten, verlieren')} aber die Kategorie.`
        : 'Auf diese Kategorie ist nichts gebucht.',
    inPlans
      ? 'Im Monatsplan bleibt der Bereich mit seinem Betrag, aber Gebuchtes zählt nicht mehr dagegen. Beim nächsten Sichern des Plans entsteht wieder eine Kategorie mit seinem Namen.'
      : '',
    category?.monthly_budget != null ? 'Das Monatsbudget geht verloren.' : '',
    'Fixkosten und Einnahmen behalten ihre Beträge.',
    hasChildren
      ? `${plural(children.length, 'Unterkategorie wird zur Hauptkategorie', 'Unterkategorien werden zu Hauptkategorien')} ohne Gruppe und zählen dann nicht mehr in 50/30/20.`
      : '',
  ].filter(Boolean).join(' ')

  const kindLabel = effectiveType === 'expense' ? 'Ausgaben' : 'Einnahme'
  const title = category
    ? category.parent_id
      ? 'Unterkategorie bearbeiten'
      : 'Kategorie bearbeiten'
    : parentCategory
      ? 'Neue Unterkategorie'
      : `Neue ${kindLabel}-Kategorie`

  return (
    <Sheet
      title={title}
      size="large"
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: 'Sichern', disabled: !valid, onConfirm: save }}
    >
      <div className="space-y-6 pt-2">
        <Group
          footer={
            duplicate
              ? parentCategory
                ? `Unter „${parentCategory.name}“ gibt es diesen Namen schon.`
                : 'Diesen Namen gibt es als Hauptkategorie schon.'
              : parentCategory
                ? `Unterkategorie von „${parentCategory.name}“. Gruppe, Art und Farbe kommen von dort.`
                : undefined
          }
        >
          <TextRow label="Name" autoFocus={!category} value={name} onChange={setName} />
          {/* Verschoben wird nur beim Bearbeiten — beim Anlegen steht die
              Einordnung durch den Kontext fest. */}
          {category && !hasChildren && moveTargets.length > 0 && (
            <SelectRow label="Einordnung" value={parent ?? ''} onChange={(v) => setParentId(v || null)}>
              <option value="">Eigenständig</option>
              {moveTargets.map((c) => <option key={c.id} value={c.id}>unter {c.name}</option>)}
            </SelectRow>
          )}
        </Group>

        {effectiveType === 'expense' && (
          <>
            <Group footer="Gruppe für die 50/30/20-Ziele. „Sparen“ zählt als gespartes Geld, nicht als Ausgabe.">
              {!parentCategory && (
                <SelectRow label="Gruppe" value={bucket ?? ''} onChange={(v) => setBucket((v || null) as PfPlanningBucket | null)}>
                  <option value="">Keine</option>
                  {BUCKETS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </SelectRow>
              )}
              <AmountRow label="Monatsbudget" placeholder="ohne" value={budgetRaw} onChange={setBudget} />
              {budget !== null && (
                <SelectRow label="Warnen ab" value={String(warnRatio)} onChange={(v) => setWarn(Number(v))}>
                  {[...new Set([...WARN_STEPS, warnRatio])].sort().map((w) => (
                    <option key={w} value={w}>{Math.round(w * 100)} %</option>
                  ))}
                </SelectRow>
              )}
            </Group>
          </>
        )}

        {!parentCategory && (
          <Group header="Farbe">
            <div role="radiogroup" aria-label="Farbe" className="flex flex-wrap gap-3 p-4">
              {PF_CATEGORY_COLORS.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={`Farbe ${i + 1}`}
                  onClick={() => setColor(c)}
                  style={{ backgroundColor: c }}
                  className={'hit h-8 w-8 rounded-full ' + (color === c ? 'ring-2 ring-tint ring-offset-2 ring-offset-surface' : 'ring-1 ring-sep')}
                />
              ))}
            </div>
          </Group>
        )}

        {category && (
          <Group>
            <DeleteRow label="Kategorie löschen" onClick={() => setAskDelete(true)} />
          </Group>
        )}
      </div>

      <ActionSheet
        open={askDelete}
        title={`Kategorie „${category?.name}“ löschen?`}
        message={consequences}
        onClose={() => setAskDelete(false)}
        actions={[{
          label: 'Kategorie löschen',
          destructive: true,
          onSelect: () => {
            if (category) void deleteCategory(category.id).then((ok) => { if (ok) onClose() })
          },
        }]}
      />
    </Sheet>
  )
}
