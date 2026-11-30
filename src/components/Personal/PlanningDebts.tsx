import { useMemo, useState } from 'react'
import { usePersonal } from '../../context/PersonalContext'
import { formatMoney, todayISO } from '../../lib/utils'
import { formatMonth } from '../../lib/format'
import { indexToMonth, monthIndex } from '../../lib/forecast'
import { monthsToClear } from '../../lib/cascade'
import { deleteWithUndo } from '../../lib/deleteWithUndo'
import { Group, Row, SwipeRow } from '../ui/List'
import AddButton from '../ui/AddButton'
import EmptyState from '../ui/EmptyState'
import { Bar } from './planningShared'
import DebtSheet from './DebtSheet'
import type { PfDebt } from '../../types'

// Schuldentilgung als Fortschritt. Die Frage "wann bin ich durch?" beantwortet
// eine Hochrechnung.

const monthAfter = (offset: number) =>
  formatMonth(indexToMonth(monthIndex(todayISO().slice(0, 7)) + offset))

export default function PlanningDebts() {
  const { debts, deleteDebt } = usePersonal()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<PfDebt | null>(null)

  const show = (debt: PfDebt | null) => {
    setEditing(debt)
    setOpen(true)
  }

  const summary = useMemo(() => {
    const active = debts.filter((d) => d.active)
    const open = active.reduce(
      (s, d) => s + Math.max(0, Number(d.initial_amount) - Number(d.paid_amount)),
      0,
    )
    const rate = active.reduce((s, d) => s + Number(d.monthly_rate ?? 0), 0)
    return { open, rate, months: monthsToClear(open, rate) }
  }, [debts])

  return (
    <>
      {debts.length === 0 ? (
        <EmptyState
          title="Keine Schulden"
          text="Wenn du etwas abbezahlst, siehst du hier, wann du durch bist."
          action={{ label: 'Schuld eintragen', onClick: () => show(null) }}
        />
      ) : (
        <Group
          header={summary.open > 0 ? `Noch offen ${formatMoney(summary.open)}` : 'Alles getilgt'}
          action={<AddButton label="Schuld hinzufügen" onClick={() => show(null)} />}
          footer={
            summary.open > 0 && summary.rate > 0 && summary.months !== null
              ? `Bei ${formatMoney(summary.rate)} im Monat schuldenfrei im ${monthAfter(summary.months)}, wenn die Raten so bleiben.`
              : undefined
          }
        >
          {debts.map((d) => {
            const initial = Number(d.initial_amount)
            const paid = Number(d.paid_amount)
            const rest = Math.max(0, initial - paid)
            const rate = Number(d.monthly_rate ?? 0)
            const months = monthsToClear(rest, rate)
            const details = [
              !d.active ? 'Pausiert' : null,
              `${formatMoney(paid)} von ${formatMoney(initial)} getilgt`,
              rest > 0 && rate > 0 && months !== null ? `fertig im ${monthAfter(months)}` : null,
              d.note || null,
            ].filter(Boolean)
            return (
              <SwipeRow
                key={d.id}
                onDelete={() => deleteWithUndo(d.id, `Schuld „${d.creditor}“ gelöscht`, () => deleteDebt(d.id))}
              >
                <Row
                  title={d.creditor}
                  value={rest <= 0 ? 'Getilgt' : formatMoney(rest)}
                  valueClass={rest <= 0 ? 'text-positive' : 'text-label'}
                  subtitle={
                    <>
                      <span className="my-1 block" aria-hidden>
                        <Bar ratio={initial > 0 ? paid / initial : 0} className={rest <= 0 ? 'bg-positive' : 'bg-tint'} />
                      </span>
                      {details.join(' · ')}
                    </>
                  }
                  chevron
                  onClick={() => show(d)}
                />
              </SwipeRow>
            )
          })}
        </Group>
      )}

      <DebtSheet open={open} onClose={() => setOpen(false)} debt={editing} />
    </>
  )
}
