// Planen: ein grosses Sheet. Oben laufen Puffer und Euro pro Tag live mit;
// Betraege lassen sich direkt in der Liste aendern, alles Weitere liegt eine
// Ebene tiefer. Gespeichert wird erst mit "Sichern".

import HelpButton from '../Help/HelpButton'
import type { HelpId } from '../../content/help'
import { useMemo, useState } from 'react'
import { usePlan } from '../../context/PlanContext'
import { usePersonal } from '../../context/PersonalContext'
import {
  availableFromTemplates, daysInMonth, dismissedAfterEdit, netAmount, perDay, planTotals,
  proposeFirstPlan, proposeNextPlan, templateAmount, toDraft,
} from '../../lib/plan'
import { monthName, signedMoney } from '../../lib/planText'
import { isBadEuroInput, parseEuroInput } from '../../lib/amount'
import { formatAmountInput, plural } from '../../lib/format'
import { formatMoney } from '../../lib/utils'
import Sheet, { useDirty } from '../ui/Sheet'
import { Group, Row } from '../ui/List'
import AddButton from '../ui/AddButton'
import { ChevronRightIcon } from '../ui/Icon'
import { AreaEditor, ItemEditor, ProjectEditor } from './PlanItemEditors'
import { areaConflict, isAbandoned, newItem, toEdit, toNumbers, type EditItem } from './editModel'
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

  const templates = { incomes, fixedCosts, estimates, categories }
  // Aus "Einnahmen & Fixkosten", aber nicht (mehr) in diesem Plan.
  const available = availableFromTemplates(month, drafts, templates, () => crypto.randomUUID())
  const masterOf = (i: EditItem) => templateAmount(i, month, templates) || null
  const templateLink = (i: EditItem) => {
    const master = masterOf(i)
    if (master === null) return null
    return { source: start.drafts.find((d) => d.id === i.id)?.source_amount ?? master }
  }
  /** Sagt an der Zeile, ob ein abweichender Betrag in neuen Plaenen bleibt. */
  const amountNote = (i: EditItem) => {
    const master = masterOf(i)
    if (master === null) return i.one_off ? 'nur dieser Monat' : ''
    const differs = Math.round(toNumbers(i).amount * 100) !== Math.round(master * 100)
    if (i.source_amount === null || i.one_off) return differs ? 'Betrag nur dieser Monat' : ''
    if (!differs) return ''
    // Eigener Betrag bleibt nur, solange sich an der Vorlage nichts geaendert hat.
    return Math.round(i.source_amount * 100) === Math.round(master * 100)
      ? `bleibt so in neuen Plänen (Vorlage ${formatMoney(master)})`
      : `neue Pläne nehmen ${formatMoney(master)}`
  }

  const update = (id: string, patch: Partial<EditItem>) =>
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  const remove = (id: string) => setItems((list) => list.filter((i) => i.id !== id && i.parent_id !== id))
  const add = (item: EditItem) => {
    setItems((list) => [...list, item])
    setView({ type: item.kind === 'area' ? 'area' : item.kind === 'project' ? 'project' : 'item', id: item.id })
  }
  const [startIds] = useState(() => new Set(start.drafts.map((d) => d.id)))
  const current = view.type === 'main' ? undefined : items.find((i) => i.id === view.id)
  const parent: View =
    view.type === 'project' && current ? { type: 'area', id: current.parent_id as string } : { type: 'main' }

  /** Beim Zurueck: was neu und leer geblieben ist, entsteht gar nicht erst. */
  const back = () => {
    if (current && isAbandoned(current, items, startIds)) remove(current.id)
    setView(parent)
  }
  const removeCurrent = () => {
    if (current) remove(current.id)
    setView(parent)
  }

  const invalid = items.find(
    (i) => isBadEuroInput(i.amountText, { allowZero: true }) || (i.pot_id !== null && isBadEuroInput(i.potText, { allowZero: true })),
  )
  const problem = invalid
    ? `Betrag bei „${invalid.name || 'neuem Posten'}“ ist nicht eindeutig.`
    : items.some((i) => !i.name.trim())
      ? 'Ein Posten hat noch keinen Namen.'
      : areaConflict(items, categories)

  const save = async () => {
    const final = drafts.map((d, position) => ({ ...d, name: d.name.trim(), position }))
    const ok = await savePlan(
      month, start.revision, final,
      dismissedAfterEdit(start.drafts, final, start.dismissed),
    )
    if (ok) onSaved?.()
    return ok
  }

  const subpage = current && {
    title:
      view.type === 'area' ? 'Lebensbereich'
      : view.type === 'project' ? 'Vorhaben'
      : current.kind === 'income' ? 'Einnahme' : current.kind === 'fixed' ? 'Fixkosten' : 'Sparen',
    content: (
      <div key={current.id} className="space-y-6 pt-2">
        {view.type === 'area' ? (
          <AreaEditor
            area={current}
            projects={items.filter((i) => i.parent_id === current.id)}
            booked={booked}
            onChange={(patch) => update(current.id, patch)}
            onProject={(id) => setView({ type: 'project', id })}
            onAddProject={() => add(newItem('project', items.length, { parent_id: current.id }))}
            onRemove={removeCurrent}
          />
        ) : view.type === 'project' ? (
          <ProjectEditor
            month={month}
            project={current}
            booked={booked.has(current.id)}
            onChange={(patch) => update(current.id, patch)}
            onRemove={removeCurrent}
          />
        ) : (
          <ItemEditor
            item={current}
            template={templateLink(current)}
            groups={[...new Set(items.filter((i) => i.kind === 'fixed' && i.group_name).map((i) => i.group_name))]}
            onChange={(patch) => update(current.id, patch)}
            onRemove={removeCurrent}
          />
        )}
      </div>
    ),
  }

  const of = (kind: PfPlanItemKind) => items.filter((i) => i.kind === kind)
  const fixedGroups = [...new Set(of('fixed').map((i) => i.group_name))]
  const dayLabel = (i: EditItem) =>
    i.day ? `am ${i.day}.${i.day_prev_month ? ' im Vormonat' : ''}` : ''

  const line = (i: EditItem, subtitle: string, open: () => void) => (
    <AmountLine key={i.id} item={i} subtitle={subtitle} onOpen={open} onAmount={(amountText) => update(i.id, { amountText })} />
  )
  const heading = (
    title: string, sum: number, add_?: { label: string; onClick: () => void }, help?: HelpId,
  ) => (
    <div className="mb-1.5 flex min-h-[2rem] items-end justify-between gap-3 px-4">
      <h3 className="text-body font-semibold text-label">
        {title} <span className="font-normal tabular-nums text-label2">{formatMoney(sum)}</span>
      </h3>
      {help && <HelpButton topic={help} className="mr-auto" />}
      {add_ && <AddButton label={add_.label} onClick={add_.onClick} />}
    </div>
  )

  // Ein einziges Sheet fuer alle Seiten: so bleiben Verwerfen-Frage,
  // Scrollposition und Tastatur beim Blaettern erhalten.
  return (
    <Sheet
      title={subpage ? subpage.title : `${monthName(month)} planen`}
      size="large"
      page={subpage && current ? current.id : 'main'}
      onClose={onClose}
      onBack={subpage ? back : undefined}
      dirty={dirty}
      confirm={
        subpage
          ? { label: 'Fertig', keepOpen: true, onConfirm: back }
          : { label: 'Sichern', disabled: problem !== null, onConfirm: save }
      }
    >
      {subpage ? subpage.content : (
        <>
      {/* Bleibt beim Scrollen sichtbar — auch mit offener Tastatur. */}
      <div className="sticky -top-1 z-10 -mx-4 border-b border-sep bg-bg px-4 py-2" aria-live="polite">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-subhead text-label2">Puffer</span>
          <span className={`text-title2 font-bold tabular-nums ${totals.buffer < 0 ? 'text-negative' : 'text-label'}`}>
            {invalid ? '–' : signedMoney(totals.buffer)}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-footnote text-label2">pro Tag ({daysInMonth(month)} Tage)</span>
          <span className={`text-subhead tabular-nums ${daily < 0 ? 'text-negative' : 'text-label2'}`}>{invalid ? '–' : signedMoney(daily)}</span>
        </div>
        {problem && <p role="alert" className="mt-1 text-footnote text-negative">{problem}</p>}
      </div>

      <div className="space-y-6 pt-3">
        {isNew && (
          <p className="px-4 text-footnote text-label2">
            {start.source === 'templates'
              ? 'Vorausgefüllt aus deinen Einnahmen, Fixkosten und Kategorien. Alles lässt sich anpassen.'
              : `Vorgeschlagen aus ${monthName(start.source)}. Passt alles, genügt „Sichern“.`}
          </p>
        )}

        <section>
          {heading('Einnahmen', totals.income, { label: 'Einnahme hinzufügen', onClick: () => add(newItem('income', items.length)) }, 'planen')}
          {of('income').length > 0 && (
            <Group>{of('income').map((i) => line(i, [dayLabel(i), amountNote(i)].filter(Boolean).join(' · '), () => setView({ type: 'item', id: i.id })))}</Group>
          )}
        </section>

        <section>
          {heading('Fixkosten', totals.fixed, { label: 'Fixkosten hinzufügen', onClick: () => add(newItem('fixed', items.length)) })}
          <div className="space-y-3">
            {fixedGroups.map((group) => (
              <Group key={group || '-'} header={group || (fixedGroups.length > 1 ? 'Ohne Gruppe' : undefined)}>
                {of('fixed')
                  .filter((i) => i.group_name === group)
                  .map((i) => line(i, [dayLabel(i), amountNote(i)].filter(Boolean).join(' · '), () => setView({ type: 'item', id: i.id })))}
              </Group>
            ))}
          </div>
        </section>

        <section>
          {heading('Prioritäten', totals.priorities, { label: 'Lebensbereich hinzufügen', onClick: () => add(newItem('area', items.length)) }, 'prioritaeten')}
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
          {heading('Sparen', totals.savings, undefined, 'sparen')}
          <Group footer="Die App bucht nichts. Wie du es verteilen könntest, zeigt „Verteilung der Sparsumme“.">
            {of('saving').map((i) => line(i, dayLabel(i), () => setView({ type: 'item', id: i.id })))}
          </Group>
        </section>

        {available.length > 0 && (
          <section>
            <Group header="Nicht in diesem Plan" footer="Aus „Einnahmen & Fixkosten“. Antippen nimmt den Posten in diesen Plan auf.">
              {available.map((d) => (
                <Row
                  key={(d.source_income_id ?? d.source_fixed_cost_id ?? d.source_estimate_id) as string}
                  title={d.name}
                  subtitle={d.kind === 'income' ? 'Einnahme' : 'Fixkosten'}
                  value={formatMoney(d.amount)}
                  onClick={() => setItems((list) => [...list, toEdit({ ...d, position: list.length })])}
                />
              ))}
            </Group>
          </section>
        )}
      </div>
        </>
      )}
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
