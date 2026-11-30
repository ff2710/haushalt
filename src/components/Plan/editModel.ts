// Das Arbeitsmodell des Planen-Sheets.

import { toDraft } from '../../lib/plan'
import { parseEuroInput } from '../../lib/amount'
import { formatAmountInput } from '../../lib/format'
import type { PfCategory, PfPlanItemDraft, PfPlanItemKind } from '../../types'

/** Ein Posten im Editor: der Betrag bleibt bis zum Speichern Text. */
export type EditItem = Omit<PfPlanItemDraft, 'amount' | 'pot_amount'> & {
  amountText: string
  potText: string
}

export const amountOf = (text: string) => parseEuroInput(text, { allowZero: true }) ?? 0

export const toNumbers = (i: EditItem): PfPlanItemDraft => {
  const { amountText, potText, ...rest } = i
  return {
    ...rest,
    amount: amountOf(amountText),
    pot_amount: rest.pot_id ? amountOf(potText) : null,
  }
}

export const toEdit = (d: PfPlanItemDraft): EditItem => {
  const { amount, pot_amount, ...rest } = d
  return {
    ...rest,
    // Ein leeres Feld liest sich besser als "0,00".
    amountText: amount ? formatAmountInput(amount) : '',
    potText: pot_amount ? formatAmountInput(pot_amount) : '',
  }
}

export const newItem = (kind: PfPlanItemKind, position: number, extra: Partial<EditItem> = {}): EditItem => ({
  ...toEdit(toDraft({
    id: crypto.randomUUID(), kind, name: '', amount: 0, day: kind === 'area' || kind === 'project' ? null : 1,
    day_prev_month: false, group_name: '', one_off: false, category_id: null, parent_id: null,
    pot_id: null, pot_amount: null, planned_date: null, source_fixed_cost_id: null,
    source_income_id: null, source_estimate_id: null, source_amount: null, position,
  })),
  ...extra,
})

/** Gerade erst angelegt und leer geblieben — so etwas entsteht gar nicht erst.
 *  Was schon im Plan stand oder Vorhaben traegt, verschwindet nie nebenbei. */
export const isAbandoned = (item: EditItem, items: EditItem[], startIds: ReadonlySet<string>) =>
  !startIds.has(item.id) && !item.name.trim() && !item.amountText.trim() &&
  !items.some((i) => i.parent_id === item.id)

const key = (name: string) => name.trim().toLowerCase()

/** Die Kategorie, deren Buchungen gegen diesen Bereich zaehlen: die gewaehlte,
 *  sonst eine gleichnamige Ausgaben-Hauptkategorie. null = wird neu angelegt. */
export const areaCategory = (area: EditItem, categories: PfCategory[]) =>
  area.category_id ??
  categories.find((c) => c.type === 'expense' && !c.parent_id && key(c.name) === key(area.name))?.id ??
  null

/** Zwei Bereiche duerfen nie dieselben Buchungen zaehlen. */
export function areaConflict(items: EditItem[], categories: PfCategory[]): string | null {
  const names = new Set<string>()
  const counted = new Map<string, string>()
  for (const area of items.filter((i) => i.kind === 'area')) {
    if (names.has(key(area.name))) return 'Zwei Lebensbereiche heißen gleich.'
    names.add(key(area.name))
    const category = areaCategory(area, categories)
    if (!category) continue
    const other = counted.get(category)
    if (other !== undefined)
      return `„${other}“ und „${area.name.trim()}“ zählen dieselbe Kategorie.`
    counted.set(category, area.name.trim())
  }
  return null
}
