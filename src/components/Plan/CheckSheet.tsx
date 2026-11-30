// Kontostand-Check: Staende eintragen, abhaken, was schon durch ist. Oben
// steht sofort, was wirklich noch frei ist.
//
// mode 'close': derselbe Check als Stand am Monatsende. Nicht Ausgegebenes
// aus den Prioritaeten ist dann nicht mehr reserviert.

import { useState } from 'react'
import { usePlan } from '../../context/PlanContext'
import { usePersonal } from '../../context/PersonalContext'
import type { MonthView } from '../../lib/planView'
import {
  computeCheck, earlyReceived, fixedPaidByArea, isSettled, lastDay, netAmount, overrideFor,
  itemDate, shiftMonth, trackedByArea,
} from '../../lib/plan'
import { dayText, monthName, signedMoney } from '../../lib/planText'
import { isBadEuroInput, parseEuroInput } from '../../lib/amount'
import { formatAmountInput } from '../../lib/format'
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
  const { plans, saveCheck } = usePlan()
  const { accounts, transactions, categories, txError } = usePersonal()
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
  const [entries, setEntries] = useState<Record<string, Entry>>(() =>
    // Nur ein Stand desselben Tages wird vorbelegt — ein alter lüde dazu ein,
    // ihn ungeprueft zu bestaetigen.
    Object.fromEntries(
      (plan.check_date === date ? plan.check_accounts : []).map((a) => [
        a.account_id,
        { text: formatAmountInput(Math.abs(a.amount)), negative: a.amount < 0 },
      ]),
    ),
  )
  const [ticks, setTicks] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(view.items.map((i) => [i.id, isSettled(i, month, date)])),
  )
  const [earlyTicks, setEarlyTicks] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(view.early.map((e) => [e.key, earlyReceived(e, date, plan.check_early)])),
  )
  const dirty = useDirty([selected, entries, ticks, earlyTicks])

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

  // Die Posten so, wie sie mit den jetzigen Haken gespeichert wuerden.
  const ticked: PfPlanItem[] = view.items.map((i) =>
    i.kind === 'project'
      ? { ...i, done: ticks[i.id] }
      : { ...i, settled: overrideFor(i, month, date, ticks[i.id]) },
  )
  const earlyOverrides = Object.fromEntries(
    view.early
      .filter((e) => earlyTicks[e.key] !== e.date <= date)
      .map((e) => [e.key, earlyTicks[e.key]]),
  )
  const result = complete
    ? computeCheck({
        month,
        items: ticked,
        date,
        accounts: values as PfCheckAccount[],
        early: view.early,
        earlyOverrides,
        tracked: trackedByArea(transactions, categories, month, date),
        fixedPaid: fixedPaidByArea(ticked, categories, month, date),
        releasePriorities: closing,
      })
    : null

  const save = async () => {
    const ok = await saveCheck(plan.id, {
      date,
      accounts: values as PfCheckAccount[],
      early: earlyOverrides,
      ticks: view.items
        .filter((i) => i.kind !== 'project' && !(closing && i.kind === 'area'))
        .map((i) => ({ id: i.id, settled: overrideFor(i, month, date, ticks[i.id]) })),
      projects: view.items
        .filter((i) => i.kind === 'project' && i.done !== ticks[i.id])
        .map((i) => ({ id: i.id, done: ticks[i.id] })),
    })
    if (ok) onSaved?.()
    return ok
  }

  const tickRow = (key: string, name: string, sub: string, amount: number, on: boolean, toggle: () => void) => (
    <button
      key={key}
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={toggle}
      className="flex min-h-[3.25rem] w-full items-center gap-3 px-4 py-2 text-left active:bg-fill/15"
    >
      <CheckCircle checked={on} />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-body">{name}</span>
        {sub && <span className="block text-footnote text-label2">{sub}</span>}
      </span>
      <span className={`flex-none text-body tabular-nums ${on ? 'text-label2' : 'text-label'}`}>{formatMoney(amount)}</span>
    </button>
  )
  const itemRow = (i: PfPlanItem, sub?: string) =>
    tickRow(
      i.id, i.name,
      sub ?? (i.day || i.kind !== 'area' ? dayText(itemDate(i, month)) : ''),
      netAmount(i), ticks[i.id],
      () => setTicks((t) => ({ ...t, [i.id]: !t[i.id] })),
    )

  const of = (kind: PfPlanItem['kind']) => view.items.filter((i) => i.kind === kind && netAmount(i) > 0)
  const incomeItems = of('income')
  const debitItems = [...of('fixed'), ...of('saving')].sort((a, b) =>
    itemDate(a, month).localeCompare(itemDate(b, month)),
  )
  const projects = view.items.filter((i) => i.kind === 'project')
  const areas = of('area')
  const potProjectTicked = projects.some((p) => p.pot_id && ticks[p.id] !== p.done)

  return (
    <Sheet
      title={closing ? 'Stand am Monatsende' : 'Kontostand'}
      size="large"
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: closing ? 'Weiter' : 'Sichern', disabled: !complete, onConfirm: save }}
    >
      <div className="sticky -top-1 z-10 -mx-4 border-b border-sep bg-bg px-4 py-2" aria-live="polite">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-subhead text-label2">{closing ? 'Übrig' : 'Wirklich frei'}</span>
          <span className={`text-title2 font-bold tabular-nums ${result && result.free < 0 ? 'text-negative' : 'text-label'}`}>
            {result && !txError ? signedMoney(result.free) : '–'}
          </span>
        </div>
        {!closing && (
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-footnote text-label2">noch pro Tag</span>
            <span className={`text-subhead tabular-nums ${result && result.free < 0 ? 'text-negative' : 'text-label2'}`}>
              {result?.perDay != null && !txError ? signedMoney(result.perDay) : '–'}
            </span>
          </div>
        )}
        {txError && <p className="text-footnote text-negative">Die Umsätze sind nicht vollständig geladen.</p>}
      </div>

      <div className="space-y-6 pt-3">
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
                  autoFocus={index === 0 && !entry.text}
                  value={entry.text}
                  onChange={(text) => setEntry(a.id, { text })}
                  error={isBadEuroInput(entry.text, { allowZero: true }) ? 'Bitte eindeutig eingeben, z. B. 1.234,50' : null}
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

        {(incomeItems.length > 0 || view.early.length > 0) && (
          <Group header="Schon eingegangen">
            {incomeItems.map((i) => itemRow(i))}
            {view.early.map((e) =>
              tickRow(
                e.key, e.name, `${dayText(e.date)} · gehört zum ${monthName(shiftMonth(month, 1))}`,
                e.amount, earlyTicks[e.key],
                () => setEarlyTicks((t) => ({ ...t, [e.key]: !t[e.key] })),
              ),
            )}
          </Group>
        )}

        {debitItems.length > 0 && <Group header="Schon abgebucht">{debitItems.map((i) => itemRow(i))}</Group>}

        {!closing && (areas.length > 0 || projects.length > 0) && (
          <Group
            header="Prioritäten: erledigt"
            footer={
              potProjectTicked
                ? 'Einen Topf-Anteil ziehst du in der Übersicht beim Vorhaben ab. Wieder geöffnete Abzüge gehen zurück in den Topf.'
                : 'Bis zum Monatsende bleibt reserviert, was nicht abgehakt oder gebucht ist.'
            }
          >
            {projects.map((p) => itemRow(p, p.planned_date ? dayText(p.planned_date) : 'Vorhaben'))}
            {areas.map((a) => itemRow(a, 'Betrag aufgebraucht'))}
          </Group>
        )}
        {!closing && <p className="px-4 text-footnote text-label2">Die Haken bleiben für {monthName(month)} gespeichert.</p>}
      </div>
    </Sheet>
  )
}
