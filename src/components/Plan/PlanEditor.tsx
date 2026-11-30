// Planen: ein grosses Sheet. Oben laufen Puffer und Euro pro Tag live mit;
// Betraege lassen sich direkt in der Liste aendern, alles Weitere liegt eine
// Ebene tiefer. Gespeichert wird erst mit "Sichern".

import { useMemo, useState } from 'react'
import { usePlan } from '../../context/PlanContext'
import { usePersonal } from '../../context/PersonalContext'
import {
  daysInMonth, dismissedAfterEdit, netAmount, perDay, planTotals, proposeFirstPlan,
  proposeNextPlan, shiftMonth, toDraft,
} from '../../lib/plan'
import { monthName, signedMoney } from '../../lib/planText'
import { isBadEuroInput, parseEuroInput } from '../../lib/amount'
import { formatAmountInput, plural } from '../../lib/format'
import { formatMoney } from '../../lib/utils'
import Sheet, { useDirty } from '../ui/Sheet'
import { Group } from '../ui/List'
import AddButton from '../ui/AddButton'
import { ChevronRightIcon } from '../ui/Icon'
import { AreaEditor, ItemEditor, ProjectEditor } from './PlanItemEditors'
import { newItem, toEdit, toNumbers, type EditItem } from './editModel'
import type { PfPlanItemKind } from '../../types'

type View = { type: 'main' } | { type: 'item'; id: string } | { type: 'area'; id: string } | { type: 'project'; id: string }

interface Props {
  month: string
  /** Direkt diesen Lebensbereich oeffnen. */
  focusAreaId?: string
  onSaved?: () => void
  onClose: () => void
}

export default function PlanEditor({ month, focusAreaId, onSaved, onClose }: Props) {
  const { plans, items: allItems, savePlan } = usePlan()
  const { incomes, fixedCosts, estimates, categories } = usePersonal()

  // Ausgangsstand — einmal beim Oeffnen festgehalten.
  const [start] = useState(() => {
    const plan = plans.find((p) => p.year_month === month)
    if (plan) {
      return {
        revision: plan.revision as number | null,
        dismissed: plan.dismissed_sources,
        source: 'saved' as const,
        drafts: allItems.filter((i) => i.plan_id === plan.id).sort((a, b) => a.position - b.position).map(toDraft),
      }
    }
    const previous = [...plans].reverse().find((p) => p.year_month < month)
    const templates = { incomes, fixedCosts, estimates, categories }
    const newId = () => crypto.randomUUID()
    return previous
      ? {
          revision: null,
          dismissed: previous.dismissed_sources,
          source: previous.year_month,
          drafts: proposeNextPlan(
            month, allItems.filter((i) => i.plan_id === previous.id), previous.dismissed_sources, templates, newId,
          ),
        }
      : { revision: null, dismissed: [] as string[], source: 'templates' as const, drafts: proposeFirstPlan(month, templates, newId) }
  })

  const [items, setItems] = useState<EditItem[]>(() => start.drafts.map(toEdit))
  const [view, setView] = useState<View>(() =>
    focusAreaId && start.drafts.some((d) => d.id === focusAreaId) ? { type: 'area', id: focusAreaId } : { type: 'main' },
  )
  const dirty = useDirty(items)
  const isNew = start.revision === null

  const booked = useMemo(
    () => new Set(allItems.filter((i) => i.pot_booked_amount !== null).map((i) => i.id)),
    [allItems],
  )

  const drafts = items.map(toNumbers)
  const totals = planTotals(drafts)
  const daily = perDay(totals.buffer, daysInMonth(month)) as number

  const update = (id: string, patch: Partial<EditItem>) =>
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  const remove = (id: string) => setItems((list) => list.filter((i) => i.id !== id && i.parent_id !== id))
  const add = (item: EditItem) => {
    setItems((list) => [...list, item])
    setView({ type: item.kind === 'area' ? 'area' : item.kind === 'project' ? 'project' : 'item', id: item.id })
  }
  /** Beim Zurueck: was leer geblieben ist, entsteht gar nicht erst. */
  const leave = (id: string, to: View) => {
    const item = items.find((i) => i.id === id)
    if (item && !item.name.trim() && !item.amountText.trim()) remove(id)
    setView(to)
  }

  const problem = (() => {
    const bad = items.find(
      (i) => isBadEuroInput(i.amountText, { allowZero: true }) || (i.pot_id !== null && isBadEuroInput(i.potText, { allowZero: true })),
    )
    if (bad) return `Betrag bei „${bad.name || 'neuem Posten'}“ ist nicht eindeutig.`
    if (items.some((i) => !i.name.trim())) return 'Ein Posten hat noch keinen Namen.'
    const areas = items.filter((i) => i.kind === 'area').map((i) => i.name.trim().toLowerCase())
    if (new Set(areas).size !== areas.length) return 'Zwei Lebensbereiche heißen gleich.'
    return null
  })()

  const save = async () => {
    const final = drafts.map((d, position) => ({ ...d, name: d.name.trim(), position }))
    const ok = await savePlan(
      month, start.revision, final,
      dismissedAfterEdit(start.drafts, final, start.dismissed),
    )
    if (ok) onSaved?.()
    return ok
  }

  const current = view.type === 'main' ? null : items.find((i) => i.id === view.id)

  if (view.type === 'area' && current) {
    return (
      <AreaEditor
        area={current}
        projects={items.filter((i) => i.parent_id === current.id)}
        booked={booked}
        onChange={(patch) => update(current.id, patch)}
        onProject={(id) => setView({ type: 'project', id })}
        onAddProject={() => add(newItem('project', items.length, { parent_id: current.id }))}
        onRemove={() => { remove(current.id); setView({ type: 'main' }) }}
        onBack={() => leave(current.id, { type: 'main' })}
        onClose={onClose}
        dirty={dirty}
      />
    )
  }
  if (view.type === 'project' && current) {
    const parent: View = { type: 'area', id: current.parent_id as string }
    return (
      <ProjectEditor
        month={month}
        project={current}
        booked={booked.has(current.id)}
        onChange={(patch) => update(current.id, patch)}
        onRemove={() => { remove(current.id); setView(parent) }}
        onBack={() => leave(current.id, parent)}
        onClose={onClose}
        dirty={dirty}
      />
    )
  }
  if (view.type === 'item' && current) {
    return (
      <ItemEditor
        item={current}
        groups={[...new Set(items.filter((i) => i.kind === 'fixed' && i.group_name).map((i) => i.group_name))]}
        onChange={(patch) => update(current.id, patch)}
        onRemove={() => { remove(current.id); setView({ type: 'main' }) }}
        onBack={() => leave(current.id, { type: 'main' })}
        onClose={onClose}
        dirty={dirty}
      />
    )
  }

  const of = (kind: PfPlanItemKind) => items.filter((i) => i.kind === kind)
  const fixedGroups = [...new Set(of('fixed').map((i) => i.group_name))]
  const dayLabel = (i: EditItem) =>
    i.day ? `am ${i.day}.${i.day_prev_month ? ' im Vormonat' : ''}` : ''

  const line = (i: EditItem, subtitle: string, open: () => void) => (
    <AmountLine key={i.id} item={i} subtitle={subtitle} onOpen={open} onAmount={(amountText) => update(i.id, { amountText })} />
  )
  const heading = (title: string, sum: number, add_?: { label: string; onClick: () => void }) => (
    <div className="mb-1.5 flex min-h-[2rem] items-end justify-between gap-3 px-4">
      <h3 className="text-body font-semibold text-label">
        {title} <span className="font-normal tabular-nums text-label2">{formatMoney(sum)}</span>
      </h3>
      {add_ && <AddButton label={add_.label} onClick={add_.onClick} />}
    </div>
  )

  return (
    <Sheet
      title={`${monthName(month)} planen`}
      size="large"
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: 'Sichern', disabled: problem !== null, onConfirm: save }}
    >
      {/* Bleibt beim Scrollen sichtbar — auch mit offener Tastatur. */}
      <div className="sticky -top-1 z-10 -mx-4 border-b border-sep bg-bg px-4 py-2" aria-live="polite">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-subhead text-label2">Puffer</span>
          <span className={`text-title2 font-bold tabular-nums ${totals.buffer < 0 ? 'text-negative' : 'text-label'}`}>
            {signedMoney(totals.buffer)}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-footnote text-label2">pro Tag ({daysInMonth(month)} Tage)</span>
          <span className={`text-subhead tabular-nums ${daily < 0 ? 'text-negative' : 'text-label2'}`}>{signedMoney(daily)}</span>
        </div>
        {problem && <p role="alert" className="mt-1 text-footnote text-negative">{problem}</p>}
      </div>

      <div className="space-y-6 pt-3">
        {isNew && (
          <p className="px-4 text-footnote text-label2">
            {start.source === 'templates'
              ? 'Vorausgefüllt aus deinen Einnahmen, Fixkosten und Kategorien. Alles lässt sich anpassen.'
              : `Vorgeschlagen aus ${monthName(start.source === 'saved' ? shiftMonth(month, -1) : start.source)}. Passt alles, genügt „Sichern“.`}
          </p>
        )}

        <section>
          {heading('Einnahmen', totals.income, { label: 'Einnahme hinzufügen', onClick: () => add(newItem('income', items.length)) })}
          {of('income').length > 0 && (
            <Group>{of('income').map((i) => line(i, dayLabel(i), () => setView({ type: 'item', id: i.id })))}</Group>
          )}
        </section>

        <section>
          {heading('Fixkosten', totals.fixed, { label: 'Fixkosten hinzufügen', onClick: () => add(newItem('fixed', items.length)) })}
          <div className="space-y-3">
            {fixedGroups.map((group) => (
              <Group key={group || '-'} header={group || (fixedGroups.length > 1 ? 'Ohne Gruppe' : undefined)}>
                {of('fixed')
                  .filter((i) => i.group_name === group)
                  .map((i) => line(i, [dayLabel(i), i.one_off ? 'nur dieser Monat' : ''].filter(Boolean).join(' · '), () => setView({ type: 'item', id: i.id })))}
              </Group>
            ))}
          </div>
        </section>

        <section>
          {heading('Prioritäten', totals.priorities, { label: 'Lebensbereich hinzufügen', onClick: () => add(newItem('area', items.length)) })}
          {of('area').length > 0 && (
            <Group>
              {of('area').map((a) => {
                const projects = items.filter((i) => i.parent_id === a.id)
                const projectSum = projects.reduce((s, p) => s + netAmount(toNumbers(p)), 0)
                return line(
                  a,
                  projects.length > 0
                    ? `+ ${formatMoney(projectSum)} für ${plural(projects.length, 'Vorhaben', 'Vorhaben')}`
                    : '',
                  () => setView({ type: 'area', id: a.id }),
                )
              })}
            </Group>
          )}
        </section>

        <section>
          {heading('Sparen', totals.savings)}
          <Group footer="Fließt nach deiner Verteilung in die Spartöpfe.">
            {of('saving').map((i) => line(i, dayLabel(i), () => setView({ type: 'item', id: i.id })))}
          </Group>
        </section>
      </div>
    </Sheet>
  )
}

/** Zeile mit Name (oeffnet Details) und direkt aenderbarem Betrag. */
function AmountLine({
  item, subtitle, onOpen, onAmount,
}: {
  item: EditItem
  subtitle: string
  onOpen: () => void
  onAmount: (text: string) => void
}) {
  const bad = isBadEuroInput(item.amountText, { allowZero: true })
  return (
    <div className="flex min-h-[3.25rem] items-center gap-2 pr-4">
      <button type="button" onClick={onOpen} className="flex min-h-[3.25rem] min-w-0 flex-1 items-center gap-1 py-2 pl-4 text-left active:bg-fill/15">
        <span className="min-w-0 flex-1">
          <span className="block break-words text-body">{item.name || 'Ohne Namen'}</span>
          {subtitle && <span className="block text-footnote text-label2">{subtitle}</span>}
        </span>
        <ChevronRightIcon size={14} className="flex-none text-label3" />
      </button>
      <label className={`flex flex-none items-center gap-1 rounded-lg px-2 ${bad ? 'bg-negative/10 ring-1 ring-negative' : 'bg-fill/10'}`}>
        <input
          aria-label={`Betrag ${item.name || 'ohne Namen'}`}
          aria-invalid={bad}
          inputMode="decimal"
          value={item.amountText}
          placeholder="0,00"
          onChange={(e) => onAmount(e.target.value)}
          onBlur={() => {
            const n = parseEuroInput(item.amountText, { allowZero: true })
            if (n !== null) onAmount(formatAmountInput(n))
          }}
          onKeyDown={(e) => {
            // Return darf nicht den ganzen Plan speichern.
            if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
          }}
          className="w-[5.5rem] bg-transparent py-2 text-right text-body tabular-nums placeholder:text-label2/70 focus:outline-none"
        />
        <span aria-hidden className="text-footnote text-label2">€</span>
      </label>
    </div>
  )
}
