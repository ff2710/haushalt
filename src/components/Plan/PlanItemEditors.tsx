// Die Unterseiten des Planen-Sheets: ein Posten, ein Lebensbereich, ein
// Vorhaben. Nur Inhalt — Kopfzeile und "Fertig" stellt PlanEditor.

import HelpButton from '../Help/HelpButton'
import { useState } from 'react'
import { usePersonal } from '../../context/PersonalContext'
import { netAmount } from '../../lib/plan'
import { dayText, monthName } from '../../lib/planText'
import { formatMoney } from '../../lib/utils'
import { formatAmountInput, plural } from '../../lib/format'
import { Group, Row } from '../ui/List'
import { AmountRow, DateRow, SelectRow, TextRow, ToggleRow } from '../ui/Fields'
import { amountOf, areaCategory, toNumbers, type EditItem } from './editModel'

interface Common {
  onChange: (patch: Partial<EditItem>) => void
  onRemove: () => void
}

const noSubmit = (e: React.KeyboardEvent<HTMLInputElement>) => {
  if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
}

const DeleteButton = ({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) => (
  <Group>
    <button type="button" onClick={onClick} disabled={disabled} className="min-h-[2.75rem] w-full text-body text-negative active:bg-fill/15 disabled:opacity-40">
      {label}
    </button>
  </Group>
)

const NEW_GROUP = ' new'

/** Gibt es die Vorlage eines Postens noch, kann sein Betrag fuer diesen Monat
 *  abweichen. `source` ist der Stand, den "gilt weiter" wiederherstellt. */
export interface TemplateLink {
  source: number
}

export function ItemEditor({
  item, groups, template, ...p
}: Common & { item: EditItem; groups: string[]; template: TemplateLink | null }) {
  const [customGroup, setCustom] = useState(false)
  const isIncome = item.kind === 'income'
  const isFixed = item.kind === 'fixed'
  const isSaving = item.kind === 'saving'
  const dayName = isIncome ? 'Eingangstag' : isFixed ? 'Abbuchungstag' : 'Überweisungstag'

  return (
    <>
      <Group>
        {!isSaving && (
          <TextRow label="Name" value={item.name} autoFocus={!item.name} onChange={(name) => p.onChange({ name })} onKeyDown={noSubmit} />
        )}
        <AmountRow label="Betrag" allowZero value={item.amountText} onChange={(amountText) => p.onChange({ amountText })} onKeyDown={noSubmit} />
      </Group>

      <Group
        footer={
          isIncome
            ? 'Der Tag bestimmt, ab wann die Einnahme beim Kontostand vorgehakt ist. Ohne Tag gilt sie als schon eingegangen.'
            : 'Der Tag bestimmt, ab wann der Posten beim Kontostand vorgehakt ist. Ohne Tag bleibt er offen, bis du ihn abhakst.'
        }
      >
        <SelectRow label={dayName} value={item.day === null ? '' : String(item.day)} onChange={(v) => p.onChange({ day: v ? Number(v) : null })}>
          <option value="">Kein Tag</option>
          {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}.</option>)}
        </SelectRow>
        {isIncome && (
          <ToggleRow
            label="Kommt schon im Vormonat"
            hint="Zählt trotzdem zu diesem Monat"
            checked={item.day_prev_month}
            onChange={(day_prev_month) => p.onChange({ day_prev_month })}
          />
        )}
      </Group>

      {isFixed && (
        <Group>
          <SelectRow
            label="Gruppe"
            value={customGroup ? NEW_GROUP : item.group_name}
            onChange={(v) => {
              setCustom(v === NEW_GROUP)
              p.onChange({ group_name: v === NEW_GROUP ? '' : v })
            }}
          >
            <option value="">Ohne Gruppe</option>
            {[...new Set([...groups, item.group_name].filter(Boolean))].map((g) => <option key={g} value={g}>{g}</option>)}
            <option value={NEW_GROUP}>Neue Gruppe …</option>
          </SelectRow>
          {customGroup && (
            <TextRow label="Name der Gruppe" value={item.group_name} autoFocus onChange={(group_name) => p.onChange({ group_name })} onKeyDown={noSubmit} />
          )}
        </Group>
      )}

      {!isSaving && (
        <>
          <Group>
            {template ? (
              <ToggleRow
                label="Betrag nur in diesem Monat"
                hint="Neue Pläne nehmen wieder den Betrag aus „Einnahmen & Fixkosten“"
                checked={item.source_amount === null || item.one_off}
                onChange={(only) => p.onChange({ source_amount: only ? null : template.source, one_off: false })}
              />
            ) : (
              <ToggleRow
                label="Nur in diesem Monat"
                hint="Wird nicht in den nächsten Plan übernommen"
                checked={item.one_off}
                onChange={(one_off) => p.onChange({ one_off })}
              />
            )}
          </Group>
          <DeleteButton label="Aus dem Plan entfernen" onClick={p.onRemove} />
        </>
      )}
    </>
  )
}

export function AreaEditor({
  area, projects, booked, onProject, onAddProject, ...p
}: Common & {
  area: EditItem
  projects: EditItem[]
  booked: Set<string>
  onProject: (id: string) => void
  onAddProject: () => void
}) {
  const { categories } = usePersonal()
  const mains = categories.filter((c) => c.type === 'expense' && !c.parent_id)

  return (
    <>
      <Group>
        <TextRow label="Name" value={area.name} autoFocus={!area.name} onChange={(name) => p.onChange({ name })} onKeyDown={noSubmit} />
        <AmountRow label="Betrag" allowZero value={area.amountText} onChange={(amountText) => p.onChange({ amountText })} onKeyDown={noSubmit} />
      </Group>

      <Group footer="Gebuchte Ausgaben dieser Kategorie zählen automatisch gegen den Betrag.">
        <SelectRow
          label="Zählt Buchungen aus"
          value={areaCategory(area, categories) ?? ''}
          onChange={(v) => p.onChange({ category_id: v || null })}
        >
          <option value="">Neuer Kategorie</option>
          {mains.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectRow>
      </Group>

      <Group header="Vorhaben" action={<HelpButton topic="vorhaben" />} footer="Einzelnes, das zum Betrag dazukommt, etwa Karten oder ein Ausflug.">
        {projects.map((pr) => (
          <Row
            key={pr.id}
            title={pr.name || 'Ohne Namen'}
            subtitle={pr.planned_date ? dayText(pr.planned_date) : undefined}
            value={formatMoney(netAmount(toNumbers(pr)))}
            chevron
            onClick={() => onProject(pr.id)}
          />
        ))}
        <Row title="Vorhaben hinzufügen" titleClass="text-tint" onClick={onAddProject} />
      </Group>

      <DeleteButton
        label={projects.length > 0 ? `Bereich mit ${plural(projects.length, 'Vorhaben', 'Vorhaben')} entfernen` : 'Aus dem Plan entfernen'}
        disabled={projects.some((pr) => booked.has(pr.id))}
        onClick={p.onRemove}
      />
    </>
  )
}

export function ProjectEditor({
  month, project, booked, ...p
}: Common & { month: string; project: EditItem; booked: boolean }) {
  const { pots } = usePersonal()
  const total = amountOf(project.amountText)
  const share = project.pot_id ? amountOf(project.potText) : 0

  return (
    <>
      <Group>
        <TextRow label="Name" value={project.name} autoFocus={!project.name} onChange={(name) => p.onChange({ name })} onKeyDown={noSubmit} />
        <AmountRow label="Kosten" allowZero disabled={booked} value={project.amountText} onChange={(amountText) => p.onChange({ amountText })} onKeyDown={noSubmit} />
      </Group>

      <Group>
        <ToggleRow
          label="Mit Datum"
          checked={project.planned_date !== null}
          onChange={(on) => p.onChange({ planned_date: on ? `${month}-15` : null })}
        />
        {project.planned_date !== null && (
          <DateRow value={project.planned_date} onChange={(planned_date) => p.onChange({ planned_date })} />
        )}
      </Group>

      {pots.length > 0 && (
        <Group
          footer={
            booked
              ? 'Vom Spartopf abgebucht. Kosten und Anteil lassen sich erst ändern, wenn du das Vorhaben in der Übersicht wieder öffnest.'
              : project.pot_id
              ? `${monthName(month)} belastet: ${formatMoney(netAmount(toNumbers(project)))}.${
                  share > total ? ' Mehr als die Kosten wird nicht gezählt.' : ''
                }`
              : undefined
          }
        >
          <ToggleRow
            label="Teil aus einem Spartopf"
            disabled={booked}
            checked={project.pot_id !== null}
            onChange={(on) =>
              p.onChange({
                pot_id: on ? pots[0].id : null,
                potText: on ? project.potText || formatAmountInput(total || null) : '',
              })
            }
          />
          {project.pot_id !== null && (
            <>
              <SelectRow label="Spartopf" disabled={booked} value={project.pot_id} onChange={(pot_id) => p.onChange({ pot_id })}>
                {pots.map((pot) => (
                  <option key={pot.id} value={pot.id}>{pot.name} ({formatMoney(Number(pot.current_amount))})</option>
                ))}
              </SelectRow>
              <AmountRow label="Aus dem Spartopf" allowZero disabled={booked} value={project.potText} onChange={(potText) => p.onChange({ potText })} onKeyDown={noSubmit} />
            </>
          )}
        </Group>
      )}

      <DeleteButton label="Vorhaben entfernen" disabled={booked} onClick={p.onRemove} />
    </>
  )
}
