import { useState } from 'react'
import Sheet, { SheetHost, useDirty } from '../ui/Sheet'
import { Group } from '../ui/List'
import { AmountRow, DeleteRow, MonthRow, SelectRow, TextRow, ToggleRow } from '../ui/Fields'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput } from '../../lib/amount'
import { formatAmountInput } from '../../lib/format'
import { deleteWithUndo } from '../../lib/deleteWithUndo'
import { todayISO } from '../../lib/utils'
import CategoryOptions from './CategoryOptions'
import type { PfRecurringIncome } from '../../types'

interface Props {
  open: boolean
  onClose: () => void
  income: PfRecurringIncome | null
}

export default function IncomeSheet({ open, onClose, income }: Props) {
  return (
    <SheetHost open={open}>
      <Form income={income} onClose={onClose} />
    </SheetHost>
  )
}

function Form({ income, onClose }: Omit<Props, 'open'>) {
  const { categories, addIncome, updateIncome, deleteIncome } = usePersonal()

  const [name, setName] = useState(income?.name ?? '')
  const [amountRaw, setAmount] = useState(() => formatAmountInput(income?.amount))
  const [startMonth, setStart] = useState(income?.start_month ?? todayISO().slice(0, 7))
  const [endMonth, setEnd] = useState(income?.end_month ?? '')
  const [categoryId, setCat] = useState(income?.category_id ?? '')
  const [active, setActive] = useState(income?.active ?? true)
  const dirty = useDirty([name, amountRaw, startMonth, endMonth, categoryId, active])

  const amount = parseEuroInput(amountRaw)
  const monthOk = (m: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)
  // Ein Ende vor dem Start wuerde die Einnahme dauerhaft unwirksam machen.
  const rangeOk = !endMonth || endMonth >= startMonth
  const valid =
    !!name.trim() && amount !== null && monthOk(startMonth) && (!endMonth || monthOk(endMonth)) && rangeOk

  const save = () => {
    const payload = {
      name: name.trim(),
      amount: amount as number,
      start_month: startMonth,
      end_month: endMonth || null,
      category_id: categoryId || null,
      active,
    }
    return income ? updateIncome(income.id, payload) : addIncome(payload)
  }

  const remove = () => {
    if (!income) return
    deleteWithUndo(income.id, `Einnahme „${income.name}“ gelöscht`, () => deleteIncome(income.id))
    onClose()
  }

  return (
    <Sheet
      title={income ? 'Einnahme' : 'Neue Einnahme'}
      size="large"
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: 'Sichern', disabled: !valid, onConfirm: save }}
    >
      <div className="space-y-6 pt-2">
        <Group footer="Gilt als Vorlage für neue Monatspläne.">
          <TextRow label="Name" autoFocus={!income} value={name} onChange={setName} />
          <AmountRow label="Je Monat" value={amountRaw} onChange={setAmount} />
        </Group>
        <Group footer={rangeOk ? 'Ohne Ende läuft die Einnahme weiter.' : 'Das Ende darf nicht vor dem Start liegen.'}>
          <MonthRow label="Ab" value={startMonth} onChange={setStart} />
          <MonthRow label="Bis" clearable value={endMonth} onChange={setEnd} />
        </Group>
        <Group>
          <SelectRow label="Kategorie" value={categoryId} onChange={setCat}>
            <option value="">Ohne Kategorie</option>
            <CategoryOptions categories={categories.filter((c) => c.type === 'income')} />
          </SelectRow>
          <ToggleRow label="Aktiv" hint="Pausiert zählt sie nirgends mit" checked={active} onChange={setActive} />
        </Group>
        {income && (
          <Group>
            <DeleteRow label="Einnahme löschen" onClick={remove} />
          </Group>
        )}
      </div>
    </Sheet>
  )
}
