import { useState } from 'react'
import Sheet, { SheetHost, useDirty } from '../ui/Sheet'
import { Group } from '../ui/List'
import { AmountRow, DeleteRow, MonthRow, SelectRow, TextRow, ToggleRow } from '../ui/Fields'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput } from '../../lib/amount'
import { formatAmountInput } from '../../lib/format'
import { deleteWithUndo } from '../../lib/deleteWithUndo'
import { monthlyContribution } from '../../lib/forecast'
import { formatMoney, todayISO } from '../../lib/utils'
import CategoryOptions from './CategoryOptions'
import type { PfCadence, PfFixedCost } from '../../types'

export const CADENCES: { id: PfCadence; label: string }[] = [
  { id: 'monthly',     label: 'Monatlich' },
  { id: 'quarterly',   label: 'Vierteljährlich' },
  { id: 'half_yearly', label: 'Halbjährlich' },
  { id: 'yearly',      label: 'Jährlich' },
  { id: 'once',        label: 'Einmalig' },
]

interface Props {
  open: boolean
  onClose: () => void
  fixedCost: PfFixedCost | null
}

export default function FixedCostSheet({ open, onClose, fixedCost }: Props) {
  return (
    <SheetHost open={open}>
      <Form fixedCost={fixedCost} onClose={onClose} />
    </SheetHost>
  )
}

function Form({ fixedCost, onClose }: Omit<Props, 'open'>) {
  const { categories, addFixedCost, updateFixedCost, deleteFixedCost } = usePersonal()

  const [name, setName] = useState(fixedCost?.name ?? '')
  const [amountRaw, setAmount] = useState(() => formatAmountInput(fixedCost?.amount))
  const [cadence, setCadence] = useState<PfCadence>(fixedCost?.cadence ?? 'monthly')
  const [dueMonth, setDue] = useState(fixedCost?.due_month ?? '')
  const [startMonth, setStart] = useState(fixedCost?.start_month ?? '')
  const [amortize, setAmortize] = useState(fixedCost?.amortize ?? true)
  const [categoryId, setCat] = useState(fixedCost?.category_id ?? '')
  const [active, setActive] = useState(fixedCost?.active ?? true)
  const dirty = useDirty([name, amountRaw, cadence, dueMonth, startMonth, amortize, categoryId, active])

  const amount = parseEuroInput(amountRaw)
  const needsDue = cadence !== 'monthly'
  const monthOk = (m: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)
  const valid =
    !!name.trim() && amount !== null && (!needsDue || monthOk(dueMonth)) &&
    (!startMonth || monthOk(startMonth))

  // Live-Vorschau: was steuert der Posten diesen Monat bei?
  const preview =
    valid && amount !== null
      ? monthlyContribution(
          { amount, cadence, due_month: dueMonth || null, start_month: startMonth || null, amortize, active },
          todayISO().slice(0, 7),
        )
      : 0

  const save = () => {
    const payload = {
      name: name.trim(),
      amount: amount as number,
      cadence,
      due_month: needsDue ? dueMonth : null,
      start_month: startMonth || null,
      amortize,
      category_id: categoryId || null,
      active,
    }
    return fixedCost ? updateFixedCost(fixedCost.id, payload) : addFixedCost(payload)
  }

  const remove = () => {
    if (!fixedCost) return
    deleteWithUndo(fixedCost.id, `„${fixedCost.name}“ gelöscht`, () => deleteFixedCost(fixedCost.id))
    onClose()
  }

  return (
    <Sheet
      title={fixedCost ? 'Fixkosten' : 'Neue Fixkosten'}
      size="large"
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: 'Sichern', disabled: !valid, onConfirm: save }}
    >
      <div className="space-y-6 pt-2">
        <Group footer="Gilt als Vorlage für neue Monatspläne.">
          <TextRow label="Name" autoFocus={!fixedCost} value={name} onChange={setName} />
          <AmountRow label="Betrag" value={amountRaw} onChange={setAmount} />
          <SelectRow label="Rhythmus" value={cadence} onChange={(v) => setCadence(v as PfCadence)}>
            {CADENCES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </SelectRow>
        </Group>
        <Group footer={preview > 0 ? `Zählt diesen Monat mit ${formatMoney(preview)}.` : undefined}>
          {needsDue && <MonthRow label="Fällig im" value={dueMonth} onChange={setDue} />}
          <MonthRow label="Zurücklegen ab" clearable value={startMonth} onChange={setStart} />
          {needsDue && (
            <ToggleRow
              label="Auf Monate verteilen"
              hint="Sonst zählt der volle Betrag erst im Fälligkeitsmonat"
              checked={amortize}
              onChange={setAmortize}
            />
          )}
        </Group>
        <Group>
          <SelectRow label="Kategorie" value={categoryId} onChange={setCat}>
            <option value="">Ohne Kategorie</option>
            <CategoryOptions categories={categories.filter((c) => c.type === 'expense')} />
          </SelectRow>
          <ToggleRow label="Aktiv" hint="Pausiert zählen sie nirgends mit" checked={active} onChange={setActive} />
        </Group>
        {fixedCost && (
          <Group>
            <DeleteRow label="Fixkosten löschen" onClick={remove} />
          </Group>
        )}
      </div>
    </Sheet>
  )
}
