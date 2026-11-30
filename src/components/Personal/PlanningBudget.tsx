import { useState } from 'react'
import { usePersonal } from '../../context/PersonalContext'
import { formatMoney, todayISO } from '../../lib/utils'
import { formatMonth } from '../../lib/format'
import { monthlyContribution, recurringAmountForMonth } from '../../lib/forecast'
import { deleteWithUndo } from '../../lib/deleteWithUndo'
import { Group, Row, SwipeRow } from '../ui/List'
import AddButton from '../ui/AddButton'
import FixedCostSheet, { CADENCES } from './FixedCostSheet'
import IncomeSheet from './IncomeSheet'
import EstimateSheet from './EstimateSheet'
import type { PfFixedCost, PfRecurringIncome, PfVariableEstimate } from '../../types'

const cadenceLabel = (c: string) => CADENCES.find((x) => x.id === c)?.label ?? c

// Einnahmen und Fixkosten: die Vorlagen, aus denen ein neuer Monatsplan
// entsteht.

/** null = zu, 'new' = neuer Eintrag. */
type Editing<T> = T | 'new' | null
const row = <T,>(e: Editing<T>) => (e === 'new' ? null : e)

export default function PlanningBudget() {
  const { fixedCosts, incomes, estimates, deleteFixedCost, deleteIncome, deleteEstimate } = usePersonal()

  const [fixed, setFixed] = useState<Editing<PfFixedCost>>(null)
  const [income, setIncome] = useState<Editing<PfRecurringIncome>>(null)
  const [estimate, setEstimate] = useState<Editing<PfVariableEstimate>>(null)

  const month = todayISO().slice(0, 7)
  const empty = (text: string) => <Row title={text} titleClass="text-label2" />

  return (
    <div className="space-y-6">
      <p className="px-4 text-footnote text-label2">
        Daraus wird ein neuer Monatsplan vorausgefüllt. Bestehende Pläne änderst du im Plan selbst.
      </p>

      <Group header="Einnahmen" action={<AddButton label="Einnahme hinzufügen" onClick={() => setIncome('new')} />}>
        {incomes.length === 0 ? empty('Noch keine Einnahmen') : incomes.map((i) => (
          <SwipeRow
            key={i.id}
            onDelete={() => deleteWithUndo(i.id, `Einnahme „${i.name}“ gelöscht`, () => deleteIncome(i.id))}
          >
            <Row
              title={i.name || 'Ohne Namen'}
              subtitle={[
                `Ab ${formatMonth(i.start_month)}`,
                i.end_month ? `bis ${formatMonth(i.end_month)}` : '',
                recurringAmountForMonth(i, month) > 0 ? '' : '· zählt diesen Monat nicht',
              ].filter(Boolean).join(' ')}
              value={formatMoney(Number(i.amount))}
              valueClass="text-label"
              chevron
              onClick={() => setIncome(i)}
            />
          </SwipeRow>
        ))}
      </Group>

      <Group header="Fixkosten" action={<AddButton label="Fixkosten hinzufügen" onClick={() => setFixed('new')} />}>
        {fixedCosts.length === 0 ? empty('Noch keine Fixkosten') : fixedCosts.map((f) => {
          const monthly = monthlyContribution(f, month)
          return (
            <SwipeRow
              key={f.id}
              onDelete={() => deleteWithUndo(f.id, `„${f.name}“ gelöscht`, () => deleteFixedCost(f.id))}
            >
              <Row
                title={f.name}
                subtitle={[
                  cadenceLabel(f.cadence),
                  f.cadence !== 'monthly' && f.due_month ? `fällig ${formatMonth(f.due_month)}` : '',
                  f.cadence !== 'monthly' && monthly > 0 ? `${formatMoney(monthly)} diesen Monat` : '',
                  f.active ? '' : 'pausiert',
                ].filter(Boolean).join(' · ')}
                value={formatMoney(Number(f.amount))}
                valueClass="text-label"
                chevron
                onClick={() => setFixed(f)}
              />
            </SwipeRow>
          )
        })}
      </Group>

      <Group header="Schätzposten" action={<AddButton label="Schätzposten hinzufügen" onClick={() => setEstimate('new')} />}>
        {estimates.length === 0 ? empty('Noch keine Schätzposten') : estimates.map((e) => (
          <SwipeRow
            key={e.id}
            onDelete={() => deleteWithUndo(e.id, `„${e.name}“ gelöscht`, () => deleteEstimate(e.id))}
          >
            <Row title={e.name} value={formatMoney(Number(e.amount))} valueClass="text-label" chevron onClick={() => setEstimate(e)} />
          </SwipeRow>
        ))}
      </Group>

      <FixedCostSheet open={fixed !== null} onClose={() => setFixed(null)} fixedCost={row(fixed)} />
      <IncomeSheet open={income !== null} onClose={() => setIncome(null)} income={row(income)} />
      <EstimateSheet open={estimate !== null} onClose={() => setEstimate(null)} estimate={row(estimate)} />
    </div>
  )
}
