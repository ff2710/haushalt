// Monatsabschluss: was vom Puffer uebrig blieb. Es bleibt standardmaessig auf
// dem Konto; ein Tipp bucht es in einen Spartopf.

import { useState } from 'react'
import { usePlan } from '../../context/PlanContext'
import { usePersonal } from '../../context/PersonalContext'
import type { MonthView } from '../../lib/planView'
import { shiftMonth } from '../../lib/plan'
import { dayText, monthName, signedMoney } from '../../lib/planText'
import { formatMoney, todayISO } from '../../lib/utils'
import Sheet from '../ui/Sheet'
import ActionSheet from '../ui/ActionSheet'
import { Group, Row } from '../ui/List'

interface Props {
  view: MonthView
  /** Stand vom Monatsende neu eintragen. */
  onRecheck: () => void
  onClose: () => void
}

export default function CloseSheet({ view, onRecheck, onClose }: Props) {
  const { saveClose, bookClose, undoClose } = usePlan()
  const { pots, txError } = usePersonal()
  const [busy, setBusy] = useState(false)
  const [askReopen, setAskReopen] = useState(false)
  const { plan, close, month } = view
  if (!plan || !close) return null

  const closed = plan.close_date !== null
  const bookedPot = pots.find((p) => p.id === plan.close_pot_id)
  const booked = plan.close_pot_amount !== null

  const run = async (action: () => Promise<boolean>) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={`${monthName(month)} abschließen`}
      size="large"
      onClose={onClose}
      cancelLabel={closed ? null : 'Abbrechen'}
      confirm={
        closed
          ? { label: 'Fertig', keepOpen: true, onConfirm: onClose }
          : {
              label: 'Abschließen',
              keepOpen: true,
              disabled: busy || txError,
              onConfirm: () => run(() => saveClose(plan.id, todayISO(), close.free, close.carried)),
            }
      }
    >
      <div className="space-y-6 pt-2">
        <section className="rounded-2xl bg-surface p-5 text-center" aria-live="polite">
          <p className="text-footnote text-label2">
            {close.fromMonth >= 0 ? `Vom ${monthName(month)} übrig` : `Im ${monthName(month)} mehr ausgegeben`}
          </p>
          <p className={`mt-1 text-amount font-bold tabular-nums tracking-tight ${close.fromMonth < 0 ? 'text-negative' : 'text-positive'}`}>
            {signedMoney(close.fromMonth)}
          </p>
          <p className="text-subhead text-label2">Geplanter Puffer: {signedMoney(close.plannedBuffer)}</p>
        </section>

        <Group>
          <Row title="Frei auf dem Konto" value={signedMoney(close.free)} valueClass="text-label" />
          {close.carried !== 0 && (
            <Row title={`davon aus ${monthName(shiftMonth(month, -1))}`} value={signedMoney(close.carried)} />
          )}
        </Group>

        {!closed && (
          <>
            <p className="px-4 text-footnote text-label2">
              Gerechnet mit dem Stand vom {dayText(plan.check_date as string)}. Nicht Ausgegebenes aus den
              Prioritäten zählt als übrig. Nach „Abschließen“ kannst du es in einen Spartopf legen.
            </p>
            <Group>
              <Row title="Kontostand oder Haken ändern" titleClass="text-tint" onClick={onRecheck} />
            </Group>
          </>
        )}

        {closed && booked && (
          <Group header="Gebucht">
            <Row title={bookedPot?.name ?? 'Spartopf'} value={formatMoney(Number(plan.close_pot_amount))} valueClass="text-label" />
            <Row
              title="Zurück aufs Konto"
              titleClass="text-tint"
              onClick={() => void run(() => undoClose(plan.id, false))}
            />
          </Group>
        )}

        {closed && !booked && close.bookable > 0 && pots.length > 0 && (
          <Group
            header="In einen Spartopf legen"
            footer={`Ohne Auswahl bleibt alles auf dem Konto. Der Topfstand steigt um ${formatMoney(close.bookable)}; das Geld überweist du selbst.`}
          >
            {pots.map((pot) => (
              <Row
                key={pot.id}
                title={pot.name}
                value={formatMoney(Number(pot.current_amount))}
                chevron
                onClick={() => void run(() => bookClose(plan.id, pot.id, close.bookable))}
              />
            ))}
          </Group>
        )}

        {closed && !booked && (close.bookable <= 0 || pots.length === 0) && (
          <p className="px-4 text-footnote text-label2">Der Stand bleibt, wie er ist.</p>
        )}

        {closed && (
          <Group>
            <button type="button" onClick={() => setAskReopen(true)} className="min-h-[2.75rem] w-full text-body text-negative active:bg-fill/15">
              Abschluss zurücknehmen
            </button>
          </Group>
        )}
      </div>

      <ActionSheet
        open={askReopen}
        title="Abschluss zurücknehmen?"
        message={booked ? `${formatMoney(Number(plan.close_pot_amount))} werden wieder vom Spartopf abgezogen.` : undefined}
        onClose={() => setAskReopen(false)}
        actions={[{
          label: 'Zurücknehmen',
          destructive: true,
          onSelect: () => void run(() => undoClose(plan.id, true)),
        }]}
      />
    </Sheet>
  )
}
