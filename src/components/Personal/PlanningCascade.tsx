import { useMemo, useState, type ReactNode } from 'react'
import { usePersonal } from '../../context/PersonalContext'
import { usePlan } from '../../context/PlanContext'
import { formatMoney, todayISO } from '../../lib/utils'
import { formatMonth } from '../../lib/format'
import { computeForecast } from '../../lib/forecast'
import { expenseTotalsByMonth } from '../../lib/balances'
import { runCascade, type CascadeStepResult } from '../../lib/cascade'
import { planTotals } from '../../lib/plan'
import { deleteWithUndo } from '../../lib/deleteWithUndo'
import { Group, Row, SwipeRow } from '../ui/List'
import AddButton from '../ui/AddButton'
import EmptyState from '../ui/EmptyState'
import { Bar } from './planningShared'
import StepSheet from './StepSheet'
import type { PfAllocationStep } from '../../types'

// Die Verteilung: die Sparsumme aus dem Monatsplan, der Reihe nach auf Stufen
// verteilt. Ohne Plan rechnet sie mit der Prognose. Rein rechnerisch — hier
// wird nichts gebucht. Was eine Stufe nicht bekommt, bleibt sichtbar offen.

const KIND_HINT: Record<string, string> = {
  fixed: 'Fester Betrag',
  percent: 'Anteil',
  debts: 'Auf die Schulden',
  pots: 'Auf die Spartöpfe',
  rest: 'Was übrig bleibt',
}

export default function PlanningCascade() {
  const { fixedCosts, incomes, estimates, pots, debts, allocationSteps, transactions, deleteStep } =
    usePersonal()
  const { planFor, itemsFor, status, loading: planLoading, reload } = usePlan()

  const month = todayISO().slice(0, 7)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<PfAllocationStep | null>(null)
  const planned = status === 'ready' && planFor(month) ? planTotals(itemsFor(month)).savings : null

  const expenseTotals = useMemo(() => expenseTotalsByMonth(transactions), [transactions])

  const forecast = useMemo(
    () =>
      computeForecast(
        {
          fixedCosts,
          recurringIncomes: incomes,
          variableEstimates: estimates,
          monthlyExpenseTotals: expenseTotals,
        },
        month,
      ),
    [fixedCosts, incomes, estimates, expenseTotals, month],
  )

  const available = planned ?? forecast.leftover
  const result = useMemo(
    () => runCascade(available, allocationSteps, pots, debts),
    [available, allocationSteps, pots, debts],
  )

  const open = (step: PfAllocationStep | null) => {
    setEditing(step)
    setSheetOpen(true)
  }

  /** Die Engine arbeitet mit einer Minimalform der Stufe; zum Bearbeiten
   *  braucht es die vollstaendige Zeile aus dem Context. */
  const fullStep = (id: string) => allocationSteps.find((s) => s.id === id) ?? null

  const stepLine = (r: CascadeStepResult) => {
    const full = fullStep(r.step.id)
    const details = [
      r.short ? `${formatMoney((r.needed ?? 0) - r.allocated)} fehlen` : null,
      KIND_HINT[r.step.kind],
      r.step.kind === 'percent' && r.step.percent != null ? `${String(r.step.percent).replace('.', ',')} %` : null,
    ].filter(Boolean)
    return stepRow(
      r.step.id, r.step.name,
      <>
        {r.needed !== null && r.needed > 0 && (
          <span className="my-1 block" aria-hidden>
            <Bar ratio={r.allocated / r.needed} className={r.short ? 'bg-warning' : 'bg-tint'} />
          </span>
        )}
        <span className={r.short ? 'text-warning' : ''}>{details.join(' · ')}</span>
        {/* Bei Toepfen und Schulden zeigt sich erst hier, wer was bekommt. */}
        {r.shares.map((sh) => (
          <span key={sh.id} className="mt-0.5 flex justify-between gap-3">
            <span className="min-w-0 truncate">{sh.name}</span>
            <span className="flex-none tabular-nums">
              {formatMoney(sh.allocated)}
              {sh.remainingAfter > 0 && ` · noch ${formatMoney(sh.remainingAfter)}`}
            </span>
          </span>
        ))}
      </>,
      formatMoney(r.allocated), full,
    )
  }

  const stepRow = (
    id: string, name: string, subtitle: ReactNode, value: string | undefined,
    step: PfAllocationStep | null,
  ) => (
    <SwipeRow
      key={id}
      onDelete={() => deleteWithUndo(id, `Stufe „${name}“ gelöscht`, () => deleteStep(id))}
    >
      <Row title={name} subtitle={subtitle} value={value} valueClass="text-label" chevron onClick={() => open(step)} />
    </SwipeRow>
  )

  const paused = allocationSteps.filter((s) => !s.active)

  // Solange offen ist, ob es einen Plan gibt, wird nichts verteilt: die
  // Prognose saehe wie dessen Sparbetrag aus.
  if (planLoading) {
    return <p role="status" className="py-10 text-center text-subhead text-label2">Lädt …</p>
  }
  if (status === 'error') {
    return (
      <EmptyState
        title="Plan nicht geladen"
        text="Ohne den Plan ist offen, wie viel zu verteilen ist."
        action={{ label: 'Erneut laden', onClick: () => void reload() }}
      />
    )
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-surface p-5 text-center">
        <p className="text-footnote text-label2">
          {planned !== null ? `Sparen laut Plan ${formatMonth(month)}` : 'Voraussichtlich übrig'}
        </p>
        <p className={`mt-1 text-amount font-bold tabular-nums tracking-tight ${result.input > 0 ? 'text-label' : 'text-label2'}`}>
          {formatMoney(result.input)}
        </p>
        <p className="mt-1 text-footnote text-label2">
          {planned !== null
            ? planned > 0
              ? 'Den Betrag änderst du im Plan unter „Sparen“.'
              : 'Im Plan ist unter „Sparen“ noch nichts eingetragen.'
            : `Einnahmen ${formatMoney(forecast.expectedIncome)} − Fixkosten ${formatMoney(forecast.fixedMonthly)} − Schätzposten ${formatMoney(forecast.variableEstimate)}. Mit einem Monatsplan zählt dessen Sparbetrag.`}
        </p>
      </section>

      <Group
        header="Der Reihe nach"
        action={<AddButton label="Stufe hinzufügen" onClick={() => open(null)} />}
        footer="Eine Vorschau, keine Buchung. Spartöpfe und Schulden bleiben, wie du sie eingetragen hast."
      >
        {allocationSteps.length === paused.length ? (
          <Row title="Keine aktive Stufe" titleClass="text-label2" />
        ) : (
          result.steps.map(stepLine)
        )}
      </Group>

      {paused.length > 0 && (
        <Group header="Pausiert">
          {paused.map((s) => stepRow(s.id, s.name, KIND_HINT[s.kind], undefined, s))}
        </Group>
      )}

      <Group>
        <Row title="Übrig nach allen Stufen" value={formatMoney(result.leftover)} valueClass="text-label" />
        {result.shortfall > 0 && (
          <Row title="Insgesamt zu wenig" value={formatMoney(result.shortfall)} valueClass="text-warning" />
        )}
      </Group>

      <StepSheet open={sheetOpen} onClose={() => setSheetOpen(false)} step={editing} />
    </div>
  )
}
