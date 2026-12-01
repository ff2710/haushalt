import { useMemo, useState } from 'react'
import { usePersonal } from '../../context/PersonalContext'
import { ChevronRightIcon } from '../ui/Icon'
import AddButton from '../ui/AddButton'
import { formatMoney } from '../../lib/utils'
import { plural } from '../../lib/format'
import { budgetStatus } from '../../lib/budget'
import { categoryColorMap } from '../../lib/categoryColors'
import { orderedCategories } from '../../lib/categoryTree'
import CategorySheet from './CategorySheet'
import { EmptyRow, SectionHead, card, rowCls, sep } from './planningShared'
import type { PfCategory, PfCategoryType } from '../../types'

// Die Struktur, auf der Monatsplan, Budgets, Analyse und die 50/30/20-Ziele
// aufsetzen.

export default function PlanningCategories() {
  const { categories, monthTransactions, txError } = usePersonal()

  const [catOpen, setCatOpen] = useState(false)
  const [catEdit, setCatEdit] = useState<PfCategory | null>(null)
  const [catType, setCatType] = useState<PfCategoryType>('expense')
  const [catParent, setCatParent] = useState<string | null>(null)

  const colors = useMemo(() => categoryColorMap(categories), [categories])

  const openCategory = (cat: PfCategory | null, type: PfCategoryType, parentId: string | null) => {
    setCatEdit(cat)
    setCatType(type)
    setCatParent(parentId)
    setCatOpen(true)
  }

  const spentByCategory = useMemo(() => {
    const m = new Map<string, number>()
    const parentOf = new Map(categories.map((c) => [c.id, c.parent_id]))
    const add = (id: string, amount: number) => m.set(id, Math.round(((m.get(id) ?? 0) + amount) * 100) / 100)
    for (const t of monthTransactions) {
      if (t.type !== 'expense' || !t.category_id) continue
      add(t.category_id, Number(t.amount))
      // Wie im Monatsplan zaehlt eine Unterkategorie zu ihrer Hauptkategorie.
      const parent = parentOf.get(t.category_id)
      if (parent) add(parent, Number(t.amount))
    }
    return m
  }, [monthTransactions, categories])

  const catRows = useMemo(
    () => ({
      expense: orderedCategories(categories.filter((c) => c.type === 'expense')),
      income:  orderedCategories(categories.filter((c) => c.type === 'income')),
    }),
    [categories],
  )

  return (
    <div className="space-y-6">
      {/* ── Kategorien ────────────────────────────────────────────────────── */}
      {/* Erst hier entsteht die Struktur, auf der Budgets und die Analyse-
          Ansicht aufsetzen: Hauptkategorien mit je einer Ebene Unterkategorien. */}
      {(['expense', 'income'] as PfCategoryType[]).map((t) => {
        const rows = catRows[t]
        return (
          <section key={t}>
            <SectionHead title={t === 'expense' ? 'Ausgaben-Kategorien' : 'Einnahme-Kategorien'} add={{
              label: t === 'expense' ? 'Ausgaben-Kategorie hinzufügen' : 'Einnahme-Kategorie hinzufügen',
              onClick: () => openCategory(null, t, null),
            }} />
            <div className={card}>
              {rows.length === 0
                ? <EmptyRow>Noch keine Kategorien</EmptyRow>
                : rows.map(({ category: c, depth, children }, i) => (
                    <div key={c.id}>
                      {i > 0 && sep}
                      <div className="flex items-center">
                        <button
                          onClick={() => openCategory(c, t, c.parent_id)}
                          className={`${rowCls} min-w-0 flex-1 transition-colors duration-100 active:bg-fill/15`}
                          style={depth === 1 ? { paddingLeft: 34 } : undefined}
                        >
                          <span className="flex min-w-0 flex-1 items-center gap-2.5">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full ring-1 ring-sep"
                              style={{ backgroundColor: colors.get(c.id) ?? c.color }}
                            />
                            <span className="min-w-0 flex-1">
                              <span
                                className={
                                  'block truncate ' +
                                  (depth === 1
                                    ? 'text-subhead text-label2'
                                    : 'text-body font-medium text-label')
                                }
                              >
                                {c.name}
                              </span>
                              {depth === 0 && children.length > 0 && (
                                <span className="mt-0.5 block text-caption text-label2">
                                  {plural(children.length, 'Unterkategorie', 'Unterkategorien')}
                                </span>
                              )}
                              {c.monthly_budget != null && (
                                <BudgetLine category={c} spent={spentByCategory.get(c.id) ?? 0} unknown={txError} />
                              )}
                            </span>
                          </span>
                          <ChevronRightIcon size={14} strokeWidth={2.5} className="shrink-0 text-label3" />
                        </button>
                        {/* Nur an Hauptkategorien: eine Ebene tiefer geht nicht. */}
                        {depth === 0 && (
                          <span className="mr-1.5">
                            <AddButton
                              subtle
                              onClick={() => openCategory(null, t, c.id)}
                              label={`Unterkategorie unter ${c.name} anlegen`}
                            />
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
            </div>
          </section>
        )
      })}

      <CategorySheet
        open={catOpen}
        onClose={() => setCatOpen(false)}
        category={catEdit}
        type={catType}
        parentId={catParent}
      />
    </div>
  )
}

/** Budgetstand direkt in der Kategorie-Zeile; geaendert wird im selben Sheet. */
function BudgetLine({ category, spent, unknown }: { category: PfCategory; spent: number; unknown: boolean }) {
  const budget = Number(category.monthly_budget)
  const { level, ratio, overBy } = budgetStatus(spent, budget, Number(category.warn_ratio))
  if (unknown) {
    return <span className="mt-0.5 block text-caption text-label2">Budget {formatMoney(budget)}</span>
  }
  return (
    <>
      <span className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-fill/10" aria-hidden>
        <span
          className={'block h-full rounded-full ' + (level === 'over' ? 'bg-negative' : level === 'warn' ? 'bg-warning' : 'bg-tint')}
          style={{ width: `${Math.min(100, ratio * 100)}%` }}
        />
      </span>
      <span className={'mt-1 block text-caption ' + (level === 'over' ? 'text-negative' : level === 'warn' ? 'text-warning' : 'text-label2')}>
        {formatMoney(spent)} von {formatMoney(budget)}
        {level === 'over' ? ` · ${formatMoney(overBy)} drüber` : level === 'warn' ? ' · fast ausgeschöpft' : ''}
      </span>
    </>
  )
}
