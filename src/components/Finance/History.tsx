import { useMemo } from 'react'
import { useApp } from '../../context/AppContext'
import { formatDate, formatMoney } from '../../lib/utils'
import { formatMonth } from '../../lib/format'
import { MoneyFlyIcon, SwapIcon } from '../ui/Icon'
import { SwipeRow } from '../ui/List'
import type { Expense, Person, Settlement } from '../../types'

export type HistoryRow =
  | { kind: 'expense';    data: Expense    }
  | { kind: 'settlement'; data: Settlement }

interface Props {
  onOpen: (row: HistoryRow, rect: DOMRect) => void
  onMenu: (row: HistoryRow, rect: DOMRect) => void
  onDelete: (row: HistoryRow) => void
}

export default function History({ onOpen, onMenu, onDelete }: Props) {
  const { expenses, settlements, nameA, nameB } = useApp()
  const nameOf = (p: Person) => (p === 'A' ? nameA : nameB)

  const months = useMemo(() => {
    const all: HistoryRow[] = [
      ...expenses.map((data) => ({ kind: 'expense' as const, data })),
      ...settlements.map((data) => ({ kind: 'settlement' as const, data })),
    ].sort(
      (a, b) =>
        b.data.date.localeCompare(a.data.date) ||
        b.data.created_at.localeCompare(a.data.created_at),
    )
    const out: { month: string; rows: HistoryRow[] }[] = []
    for (const row of all) {
      const month = row.data.date.slice(0, 7)
      const last = out[out.length - 1]
      if (last?.month === month) last.rows.push(row)
      else out.push({ month, rows: [row] })
    }
    return out
  }, [expenses, settlements])

  return (
    <div className="space-y-5">
      {months.map(({ month, rows }) => (
        <section key={month}>
          <h2 className="mb-1.5 px-4 text-footnote text-label2">{formatMonth(month)}</h2>
          <ul className="divide-y divide-sep overflow-hidden rounded-xl bg-surface">
            {rows.map((row) => {
              const isExpense = row.kind === 'expense'
              const title = isExpense
                ? row.data.description
                : `Ausgleich an ${nameOf(row.data.to_person)}`
              const sub = isExpense
                ? `${nameOf(row.data.paid_by)} hat bezahlt · ${
                    row.data.split === 'both' ? 'für beide' : 'für ' + nameOf(row.data.split)
                  }`
                : `von ${nameOf(row.data.from_person)}`
              return (
                <li key={row.kind + row.data.id}>
                  <SwipeRow onDelete={() => onDelete(row)} onLongPress={(rect) => onMenu(row, rect)}>
                    <button
                      type="button"
                      onClick={(e) => onOpen(row, e.currentTarget.getBoundingClientRect())}
                      className="flex min-h-[3.5rem] w-full items-center gap-3 px-4 py-2.5 text-left active:bg-fill/15"
                    >
                      <span
                        aria-hidden
                        className={`flex h-9 w-9 flex-none items-center justify-center rounded-full ${
                          isExpense ? 'bg-fill/15 text-label2' : 'bg-positive/15 text-positive'
                        }`}
                      >
                        {isExpense ? <MoneyFlyIcon size={18} /> : <SwapIcon size={18} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 break-words text-body text-label">{title}</span>
                        <span className="block text-footnote text-label2">
                          {formatDate(row.data.date)} · {sub}
                        </span>
                      </span>
                      <span className={`flex-none text-body tabular-nums ${isExpense ? 'text-label' : 'text-positive'}`}>
                        {formatMoney(Number(row.data.amount))}
                      </span>
                    </button>
                  </SwipeRow>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
