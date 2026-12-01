// Kontostand-Check: Staende eintragen, abhaken, was schon durch ist. Oben
// steht sofort, was wirklich noch frei ist.
//
// mode 'close': derselbe Check als Stand am Monatsende. Nicht Ausgegebenes
// aus den Prioritaeten ist dann nicht mehr reserviert.

import HelpButton from '../Help/HelpButton'
import { useState } from 'react'
import { usePlan } from '../../context/PlanContext'
import { usePersonal } from '../../context/PersonalContext'
import type { MonthView } from '../../lib/planView'
import {
  computeCheck, fixedPaidByArea, lastDay, netAmount, itemDate, potReserves, potsForCheck, shiftMonth, trackedByArea,
} from '../../lib/plan'
import { dayText, monthName, signedMoney } from '../../lib/planText'
import { parseEuroInput } from '../../lib/amount'
import { checkDraft } from '../../lib/checkPayload'
import { formatMoney, todayISO } from '../../lib/utils'
import Sheet, { useDirty } from '../ui/Sheet'
import { Group } from '../ui/List'
import { AmountRow, ToggleRow } from '../ui/Fields'
import { CheckCircle } from '../ui/CheckCircle'
import type { PfAccount, PfCheckAccount, PfPlanItem } from '../../types'

interface Props {
  view: MonthView
  mode: 'check' | 'close'
  onSaved?: () => void
  onClose: () => void
}

interface Entry {
  text: string
  negative: boolean
}

export default function CheckSheet({ view, mode, onSaved, onClose }: Props) {
  const { plans, items: allItems, saveCheck } = usePlan()
  const { accounts, pots, transactions, categories, txError, potError } = usePersonal()
  const plan = view.plan!
  const { month } = view
  const closing = mode === 'close'
  // Zum Abschluss zaehlt der Stand vom Monatsletzten — nie ein spaeterer, in
  // dem schon der neue Monat steckt.
  const date = closing ? lastDay(month) : todayISO()

  // Das Gemeinschaftskonto zaehlt nicht: der eigene Anteil steckt in den
  // Fixkosten.
  const candidates = accounts.filter((a) => !a.is_shared_ref)
  const primary =
    candidates.find((a) => a.is_hub) ?? candidates.find((a) => a.type === 'giro') ?? candidates[0]

  const [selected, setSelected] = useState<string[]>(() => {
    // Wie beim letzten Mal; sonst nur das Hauptkonto.
    const last = [...plans]
      .filter((p) => p.year_month <= month && p.check_accounts.length > 0)
      .sort((a, b) => b.year_month.localeCompare(a.year_month))[0]
    const ids = (last?.check_accounts ?? []).map((a) => a.account_id).filter((id) => candidates.some((c) => c.id === id))
    return ids.length > 0 ? ids : primary ? [primary.id] : []
  })
  // Nie vorbelegt: ein alter Stand zusammen mit neuem Zeitstempel zaehlte
  // alles Zwischenzeitliche als schon enthalten.
  const [entries, setEntries] = useState<Record<string, Entry>>({})
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [touchedEarly, setTouchedEarly] = useState<Record<string, boolean>>({})
  const [touchedPots, setTouchedPots] = useState<Record<string, boolean>>({})
  const dirty = useDirty([selected, entries, touched, touchedEarly, touchedPots])

  // Ueber Mitternacht offen: die Staende sind von gestern.
  const [openedOn] = useState(todayISO)
  const outdated = !closing && todayISO() !== openedOn

  const entryOf = (id: string): Entry => entries[id] ?? { text: '', negative: false }
  const setEntry = (id: string, patch: Partial<Entry>) =>
    setEntries((e) => ({ ...e, [id]: { ...entryOf(id), ...patch } }))

  const chosen = candidates.filter((a) => selected.includes(a.id))
  const values: (PfCheckAccount | null)[] = chosen.map((a) => {
    const entry = entryOf(a.id)
    const amount = parseEuroInput(entry.text, { allowZero: true })
    if (amount === null) return null
    const credit = a.type === 'kreditkarte'
    return {
      account_id: a.id,
      name: a.name,
      amount: !credit && entry.negative ? -amount : amount,
      is_credit: credit,
    }
  })
  const complete = chosen.length > 0 && values.every((v) => v !== null)
  const potsThen = potsForCheck(
    pots,
    allItems,
    new Set(view.items.filter((i) => i.done && touched[i.id] === false).map((i) => i.id)),
    closing ? new Set(plans.filter((p) => p.year_month > month).map((p) => p.id)) : undefined,
    date,
  )
  const reserves = potReserves(
    potsThen,
    chosen.map((a) => a.id),
    plans
      .filter((p) => p.year_month <= month)
      .sort((a, b) => b.year_month.localeCompare(a.year_month))
      .map((p) => p.check_accounts),
    touchedPots,
  )
  const snapshot = [...(values as PfCheckAccount[]), ...reserves]
  const potAmount = (id: string) => Number(potsThen.find((p) => p.id === id)?.current_amount ?? 0)
  const reserveRows = reserves.filter((r) => potAmount(r.account_id) > 0)

  // Dieselbe Rechnung fuer Vorschau und Speichern.
  const draft = checkDraft({
    month, date, closing,
    items: view.items,
    early: view.early,
    storedEarly: plan.check_early,
    touched,
    touchedEarly,
  })

  const result = complete
    ? computeCheck({
        month,
        items: draft.items,
        date,
        accounts: snapshot,
        early: view.early,
        earlyOverrides: draft.early,
        tracked: trackedByArea(transactions, categories, month, date),
        fixedPaid: fixedPaidByArea(draft.items, categories, month, date),
        releasePriorities: closing,
      })
    : null

  const save = async () => {
    if (!closing && todayISO() !== openedOn) return false
    const ok = await saveCheck(plan.id, {
      date,
      accounts: snapshot,
      early: draft.early,
      ticks: draft.ticks,
      projects: draft.projects,
    })
    if (ok) onSaved?.()
    return ok
  }

  const tickRow = (
    key: string, name: string, sub: string, amount: number, on: boolean, toggle: () => void,
    disabled = false,
  ) => (
    <button
      key={key}
      type="button"
      role="checkbox"
      aria-checked={on}
      disabled={disabled}
      onClick={toggle}
      className="flex min-h-[3.25rem] w-full items-center gap-3 px-4 py-2 text-left active:bg-fill/15 disabled:opacity-60"
    >
      <CheckCircle checked={on} />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-body">{name}</span>
        {sub && <span className="block text-footnote text-label2">{sub}</span>}
      </span>
      <span className={`flex-none text-body tabular-nums ${on ? 'text-label2' : 'text-label'}`}>{formatMoney(amount)}</span>
    </button>
  )
  const itemRow = (i: PfPlanItem, sub?: string, disabled = false) =>
    tickRow(
      i.id, i.name,
      sub ?? (i.day ? dayText(itemDate(i, month)) : i.kind === 'area' ? '' : 'Ohne Tag'),
      netAmount(i), draft.isOn(i),
      () => setTouched((t) => ({ ...t, [i.id]: !draft.isOn(i) })),
      disabled,
    )

  const of = (kind: PfPlanItem['kind']) => view.items.filter((i) => i.kind === kind && netAmount(i) > 0)
  const incomeItems = of('income')
  const debitItems = [...of('fixed'), ...of('saving')].sort((a, b) =>
    itemDate(a, month).localeCompare(itemDate(b, month)),
  )
  const projects = view.items.filter((i) => i.kind === 'project')
  const areas = of('area')
  // Ein offenes Vorhaben mit Topf-Anteil wird in der Uebersicht erledigt: nur
  // dort laesst sich der Anteil vom Spartopf abziehen.
  const needsOverview = (p: PfPlanItem) => !p.done && p.pot_id !== null && Number(p.pot_amount) > 0

  return (
    <Sheet
      title={closing ? 'Stand am Monatsende' : 'Kontostand'}
      size="large"
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: closing ? 'Weiter' : 'Sichern', disabled: !complete || outdated || potError, onConfirm: save }}
    >
      <div className="sticky -top-1 z-10 -mx-4 border-b border-sep bg-bg px-4 py-2" aria-live="polite">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-subhead text-label2">{closing ? 'Übrig' : 'Wirklich frei'}</span>
          <span className={`text-title2 font-bold tabular-nums ${result && result.free < 0 ? 'text-negative' : 'text-label'}`}>
            {result && !txError && !potError ? signedMoney(result.free) : '–'}
          </span>
        </div>
        {!closing && (
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-footnote text-label2">noch pro Tag</span>
            <span className={`text-subhead tabular-nums ${result && result.free < 0 ? 'text-negative' : 'text-label2'}`}>
              {result?.perDay != null && !txError && !potError ? signedMoney(result.perDay) : '–'}
            </span>
          </div>
        )}
        {txError && <p className="text-footnote text-negative">Die Buchungen sind nicht vollständig geladen.</p>}
        {potError && <p className="text-footnote text-negative">Die Spartöpfe sind nicht geladen. Lade die App neu.</p>}
        {outdated && (
          <p role="alert" className="text-footnote text-negative">
            Der Tag hat gewechselt. Schließ das Sheet und trag den Stand neu ein.
          </p>
        )}
      </div>

      <div className="space-y-6 pt-3">
        <div className="-mb-4 flex justify-end">
          <HelpButton topic="kontostand" label="So geht’s" />
        </div>
        <Group
          header={closing ? `Stand am ${dayText(date)}` : 'Stand heute'}
          footer={
            closing && todayISO() > date
              ? `Nimm den Stand vom ${dayText(date)} aus deiner Banking-App, nicht den von heute.`
              : undefined
          }
        >
          {chosen.length === 0 && <p className="px-4 py-3 text-body text-label2">Wähle unten ein Konto.</p>}
          {chosen.map((a: PfAccount, index) => {
            const entry = entryOf(a.id)
            const credit = a.type === 'kreditkarte'
            return (
              <div key={a.id}>
                <AmountRow
                  label={a.name}
                  allowZero
                  autoFocus={index === 0}
                  value={entry.text}
                  onChange={(text) => setEntry(a.id, { text })}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
                />
                {credit ? (
                  <p className="px-4 pb-2 text-footnote text-label2">Offener Saldo. Er wird abgezogen.</p>
                ) : (
                  <ToggleRow label="Im Minus" checked={entry.negative} onChange={(negative) => setEntry(a.id, { negative })} />
                )}
              </div>
            )
          })}
        </Group>

        {candidates.length > 1 && (
          <details className="group">
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center px-4 text-body text-tint">
              Weitere Konten
            </summary>
            <Group>
              {candidates.map((a) => (
                <ToggleRow
                  key={a.id}
                  label={a.name}
                  checked={selected.includes(a.id)}
                  onChange={(on) => setSelected((s) => (on ? [...s, a.id] : s.filter((x) => x !== a.id)))}
                />
              ))}
            </Group>
          </details>
        )}

        {reserveRows.length > 0 && (
          <Group
            header="Rücklagen auf diesen Konten"
            footer={
              'Eingeschaltete Spartöpfe liegen auf den Konten oben. Ihr Stand zählt nicht als frei. Liegt das Geld woanders, schalte den Topf aus.' +
              (closing && todayISO() > date
                ? ` Es sind die heutigen Stände. Hast du einen Topf seit dem ${dayText(date)} selbst geändert, passt die Rücklage nicht.`
                : '')
            }
          >
            {reserveRows.map((r) => (
              <ToggleRow
                key={r.account_id}
                label={r.name}
                hint={formatMoney(potAmount(r.account_id))}
                checked={r.counted === true}
                onChange={(on) => setTouchedPots((t) => ({ ...t, [r.account_id]: on }))}
              />
            ))}
          </Group>
        )}

        {(incomeItems.length > 0 || view.early.length > 0) && (
          <Group header="Schon eingegangen">
            {incomeItems.map((i) => itemRow(i))}
            {view.early.map((e) =>
              tickRow(
                e.key, e.name, `${e.undated ? 'Ohne Tag' : dayText(e.date)} · gehört zum ${monthName(shiftMonth(month, 1))}`,
                e.amount, draft.isEarlyOn(e),
                () => setTouchedEarly((t) => ({ ...t, [e.key]: !draft.isEarlyOn(e) })),
              ),
            )}
          </Group>
        )}

        {debitItems.length > 0 && <Group header="Schon abgebucht">{debitItems.map((i) => itemRow(i))}</Group>}

        {(projects.length > 0 || (!closing && areas.length > 0)) && (
          <Group
            header={closing ? 'Vorhaben: schon erledigt?' : 'Prioritäten: erledigt'}
            footer={
              closing
                ? 'Offene Vorhaben schlägt die App im nächsten Plan wieder vor. Ist der schon angelegt, lösch sie dort bei Bedarf.'
                : 'Bis zum Monatsende bleibt reserviert, was nicht abgehakt oder gebucht ist. Nimmst du ein Vorhaben zurück, geht sein Abzug zurück in den Spartopf.'
            }
          >
            {projects.map((p) =>
              itemRow(
                p,
                needsOverview(p)
                  ? 'Mit Anteil aus Spartopf: erst in der Übersicht erledigen'
                  : p.planned_date ? dayText(p.planned_date) : 'Vorhaben',
                needsOverview(p),
              ),
            )}
            {!closing && areas.map((a) => itemRow(a, 'Betrag aufgebraucht'))}
          </Group>
        )}
        {!closing && <p className="px-4 text-footnote text-label2">Die Haken bleiben für {monthName(month)} gespeichert.</p>}
      </div>
    </Sheet>
  )
}
