import { useState } from 'react'
import { usePlan } from '../../context/PlanContext'
import { usePersonal } from '../../context/PersonalContext'
import { areaState, fixedPaidByArea, netAmount } from '../../lib/plan'
import type { MonthView } from '../../lib/planView'
import { dayText, signedMoney } from '../../lib/planText'
import { formatMoney, todayISO } from '../../lib/utils'
import { parseEuroInput } from '../../lib/amount'
import { formatAmountInput } from '../../lib/format'
import Sheet from '../ui/Sheet'
import ActionSheet from '../ui/ActionSheet'
import { Group, Row } from '../ui/List'
import { AmountRow, ToggleRow } from '../ui/Fields'
import { CheckCircle } from '../ui/CheckCircle'
import type { PfPlanItem } from '../../types'

interface Props {
  view: MonthView
  areaId: string
  onClose: () => void
  onEdit: () => void
}

/** Ein Lebensbereich im laufenden Monat: Betrag, Gebuchtes, Vorhaben. */
export default function AreaSheet({ view, areaId, onClose, onEdit }: Props) {
  const { finishProject } = usePlan()
  const { pots, categories, txError } = usePersonal()
  const [finishing, setFinishing] = useState<PfPlanItem | null>(null)
  const [reopen, setReopen] = useState<PfPlanItem | null>(null)

  const area = view.items.find((i) => i.id === areaId)
  if (!area) return null

  const today = todayISO()
  const state = areaState(
    area, view.items, view.tracked.get(area.category_id ?? '') ?? 0, today, view.month,
    fixedPaidByArea(view.items, categories, view.month, today).get(area.category_id ?? '') ?? 0,
  )
  const potName = (id: string | null) => pots.find((p) => p.id === id)?.name

  if (finishing) {
    return (
      <FinishProject
        project={finishing}
        potName={potName(finishing.pot_id)}
        onBack={() => setFinishing(null)}
        onSave={(actual, book) => finishProject(finishing.id, true, actual, book)}
      />
    )
  }

  return (
    <Sheet
      title={area.name}
      onClose={onClose}
      cancelLabel={null}
      confirm={{ label: 'Fertig', keepOpen: true, onConfirm: onClose }}
    >
      <div className="space-y-6 pb-2 pt-2">
        <Group>
          <Row title="Eingeplant" value={formatMoney(state.budget)} />
          {state.tracked > 0 && !txError && <Row title="Gebucht" value={formatMoney(state.tracked)} />}
          <Row title="Noch reserviert" value={signedMoney(state.open)} valueClass="font-semibold text-label" />
        </Group>

        {state.projects.length > 0 && (
          <Group header="Vorhaben" footer="Tippe auf den Kreis, wenn etwas erledigt ist.">
            {state.projects.map((p) => {
              const fromPot = Number(p.pot_amount ?? 0)
              const details = [
                p.planned_date ? dayText(p.planned_date) : null,
                fromPot > 0
                  ? `${formatMoney(Math.min(fromPot, Number(p.amount)))} aus ${potName(p.pot_id) ?? 'einem Spartopf'}`
                  : null,
                p.done ? `bezahlt: ${formatMoney(Number(p.actual_amount ?? p.amount))}` : null,
              ].filter(Boolean)
              return (
                <button
                  key={p.id}
                  type="button"
                  role="checkbox"
                  aria-checked={p.done}
                  onClick={() => (p.done ? setReopen(p) : setFinishing(p))}
                  className="flex min-h-[3.25rem] w-full items-center gap-3 px-4 py-2 text-left active:bg-fill/15"
                >
                  <CheckCircle checked={p.done} />
                  <span className="min-w-0 flex-1">
                    <span className={`block break-words text-body ${p.done ? 'text-label2 line-through' : ''}`}>
                      {p.name}
                    </span>
                    {details.length > 0 && <span className="block text-footnote text-label2">{details.join(' · ')}</span>}
                  </span>
                  <span className="flex-none text-body tabular-nums text-label2">{formatMoney(netAmount(p))}</span>
                </button>
              )
            })}
          </Group>
        )}

        <Group>
          <Row title="Betrag und Vorhaben ändern" titleClass="text-tint" onClick={onEdit} />
        </Group>
      </div>

      <ActionSheet
        open={reopen !== null}
        title={`„${reopen?.name ?? ''}“ wieder öffnen?`}
        message={
          reopen?.pot_booked_amount
            ? `${formatMoney(Number(reopen.pot_booked_amount))} gehen zurück in den Spartopf.`
            : undefined
        }
        onClose={() => setReopen(null)}
        actions={[{
          label: 'Wieder öffnen',
          onSelect: () => { if (reopen) void finishProject(reopen.id, false, null, false) },
        }]}
      />
    </Sheet>
  )
}

function FinishProject({
  project, potName, onBack, onSave,
}: {
  project: PfPlanItem
  potName: string | undefined
  onBack: () => void
  onSave: (actual: number, bookPot: boolean) => Promise<boolean>
}) {
  const [actual, setActual] = useState(formatAmountInput(Number(project.amount)))
  const fromPot = project.pot_id && potName ? Number(project.pot_amount ?? 0) : 0
  const [book, setBook] = useState(fromPot > 0)
  const [busy, setBusy] = useState(false)
  const value = parseEuroInput(actual, { allowZero: true })

  return (
    <Sheet
      title={project.name}
      onClose={onBack}
      onBack={onBack}
      confirm={{
        label: 'Erledigt',
        keepOpen: true,
        disabled: value === null || busy,
        onConfirm: async () => {
          setBusy(true)
          const ok = await onSave(value as number, book)
          setBusy(false)
          if (ok) onBack()
        },
      }}
    >
      <div className="space-y-6 pt-2">
        <Group header="Tatsächlich bezahlt">
          <AmountRow label="Betrag" value={actual} onChange={setActual} allowZero autoFocus />
        </Group>
        {fromPot > 0 && (
          <Group>
            <ToggleRow
              label="Vom Spartopf abziehen"
              hint={`${formatMoney(Math.min(fromPot, value ?? Number(project.amount)))} aus ${potName}`}
              checked={book}
              onChange={setBook}
            />
          </Group>
        )}
      </div>
    </Sheet>
  )
}
