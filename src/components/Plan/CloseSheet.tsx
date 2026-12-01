// Monatsabschluss: was vom Puffer uebrig blieb. Es bleibt standardmaessig auf
// dem Konto; ein Tipp bucht es in einen Spartopf.

import HelpButton from '../Help/HelpButton'
import { useState } from 'react'
import { usePlan } from '../../context/PlanContext'
import { usePersonal } from '../../context/PersonalContext'
import type { MonthView } from '../../lib/planView'
import { lastDay, laterClose, shiftMonth } from '../../lib/plan'
import { parseEuroInput } from '../../lib/amount'
import { AmountRow } from '../ui/Fields'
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
  const { plans, saveClose, bookClose, undoClose } = usePlan()
  const { pots, txError } = usePersonal()
  const [busy, setBusy] = useState(false)
  const [askReopen, setAskReopen] = useState(false)
  // Nur beim allerersten Abschluss: wie viel davon in den Topf soll.
  const [ownText, setOwnText] = useState('')
  const { plan, close, carriedMonth, month } = view
  if (!plan || !close) {
    return (
      <Sheet title={`${monthName(month)} abschließen`} size="large" onClose={onClose}>
        <p role="status" className="py-8 text-center text-subhead text-label2">Der Stand wird geladen …</p>
      </Sheet>
    )
  }

  const closed = plan.close_date !== null
  const bookedPot = pots.find((p) => p.id === plan.close_pot_id)
  const booked = plan.close_pot_amount !== null
  // Spaetere Abschluesse bauen auf diesem auf — dann ist er nur noch zum Lesen.
  const later = laterClose(plans, month)
  // Ohne frueheren Stand weiss niemand, was schon vorher auf dem Konto lag.
  const unknown = close.carried === null
  const ownAmount = parseEuroInput(ownText)
  const ownTooHigh = ownAmount !== null && ownAmount > close.bookable
  const amount = unknown ? (ownAmount !== null && !ownTooHigh ? ownAmount : 0) : close.bookable
  const directly = carriedMonth === shiftMonth(month, -1)
  const headline = unknown
    ? 'Frei auf dem Konto'
    : close.fromMonth < 0
      ? directly || !carriedMonth
        ? `Im ${monthName(month)} mehr ausgegeben`
        : `Seit Ende ${monthName(carriedMonth)} mehr ausgegeben`
      : directly || !carriedMonth
        ? `Vom ${monthName(month)} übrig`
        : `Seit Ende ${monthName(carriedMonth)} übrig`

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
              disabled: busy || txError || later !== null,
              onConfirm: () =>
                run(() => saveClose(plan.id, todayISO(), close.free, close.carried, plan.checked_at)),
            }
      }
    >
      <div className="space-y-6 pt-2">
        <div className="-mb-4 flex justify-end">
          <HelpButton topic="abschluss" label="So geht’s" />
        </div>
        <section className="rounded-2xl bg-surface p-5 text-center" aria-live="polite">
          <p className="text-footnote text-label2">{headline}</p>
          <p className={`mt-1 text-amount font-bold tabular-nums tracking-tight ${close.fromMonth < 0 ? 'text-negative' : 'text-positive'}`}>
            {signedMoney(close.fromMonth)}
          </p>
          <p className="text-subhead text-label2">Puffer laut Plan: {signedMoney(close.plannedBuffer)}</p>
        </section>

        {!unknown && close.carried !== 0 && (
          <Group>
            <Row title="Frei auf dem Konto" value={signedMoney(close.free)} valueClass="text-label" />
            <Row
              title={carriedMonth ? `davon schon Ende ${monthName(carriedMonth)} da` : 'davon schon vorher da'}
              value={signedMoney(close.carried as number)}
            />
          </Group>
        )}

        {later && (
          <p className="px-4 text-footnote text-label2">
            {monthName(later)} ist schon abgeschlossen und baut hierauf auf. Zum Ändern zuerst
            dessen Abschluss zurücknehmen.
          </p>
        )}

        {!closed && !later && (
          <>
            <p className="px-4 text-footnote text-label2">
              Gerechnet mit dem Stand vom {dayText(plan.check_date as string)}. Nicht Ausgegebenes aus den
              Prioritäten zählt als übrig.
              {todayISO() <= lastDay(month) && ' Was heute noch abgeht, fehlt im Abschluss.'}
              {pots.length > 0 && ' Nach „Abschließen“ kannst du etwas in einen Spartopf legen.'}
            </p>
            <Group>
              <Row title="Kontostand oder Haken ändern" titleClass="text-tint" onClick={onRecheck} />
            </Group>
          </>
        )}

        {closed && booked && (
          <Group header="Gebucht">
            <Row title={bookedPot?.name ?? 'Spartopf'} value={formatMoney(Number(plan.close_pot_amount))} valueClass="text-label" />
            {!later && (
              <Row
                title="Zurück aufs Konto"
                titleClass="text-tint"
                onClick={() => void run(() => undoClose(plan.id, false))}
              />
            )}
          </Group>
        )}

        {closed && !later && !booked && close.bookable > 0 && pots.length > 0 && (
          <Group
            header="In einen Spartopf legen"
            footer={
              unknown
                ? 'Beim ersten Abschluss weiß die App nicht, was schon vorher auf dem Konto war. Trag selbst ein, wie viel in einen Spartopf soll. Ohne Eintrag bleibt alles auf dem Konto.'
                : `Ohne Auswahl bleibt alles auf dem Konto. Der Stand des Spartopfs steigt um ${formatMoney(close.bookable)}; das Geld überweist du selbst. Bleibt es auf einem gezählten Konto, lass den Topf beim Kontostand unter „Rücklagen“ eingeschaltet.`
            }
          >
            {unknown && (
              <AmountRow
                label="Betrag"
                value={ownText}
                onChange={setOwnText}
                error={ownTooHigh ? `Höchstens ${formatMoney(close.bookable)}` : null}
              />
            )}
            {pots.map((pot) => (
              <Row
                key={pot.id}
                title={pot.name}
                value={formatMoney(Number(pot.current_amount))}
                chevron={amount > 0}
                onClick={amount > 0 ? () => void run(() => bookClose(plan.id, pot.id, amount)) : undefined}
              />
            ))}
          </Group>
        )}

        {closed && !later && !booked && (close.bookable <= 0 || pots.length === 0) && (
          <p className="px-4 text-footnote text-label2">Der Stand bleibt, wie er ist.</p>
        )}

        {closed && !later && (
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
