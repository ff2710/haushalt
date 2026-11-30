import { useState } from 'react'
import { useApp } from '../../context/AppContext'
import { computeBalance, formatMoney, todayISO } from '../../lib/utils'
import { parseEuroInput } from '../../lib/amount'
import { formatAmountInput } from '../../lib/format'
import { openDebt, other } from '../../lib/settle'
import Sheet, { useDirty } from '../ui/Sheet'
import { Group } from '../ui/List'
import Segmented from '../ui/Segmented'
import { AmountRow, DateRow, TextRow } from '../ui/Fields'
import type { Expense, Person, Split } from '../../types'

export type EntryType = 'expense' | 'settlement'

interface Props {
  initialType: EntryType
  /** Gesetzt = diese Ausgabe bearbeiten. */
  expense?: Expense
  onClose: () => void
}

export default function EntrySheet({ initialType, expense, onClose }: Props) {
  const {
    expenses, settlements, nameA, nameB, myRole,
    addExpense, updateExpense, addSettlement, removeExpense,
  } = useApp()
  const me: Person = myRole ?? 'A'
  const nameOf = (p: Person) => (p === 'A' ? nameA : nameB)
  const people = [
    { value: 'A' as const, label: nameA },
    { value: 'B' as const, label: nameB },
  ]

  // Vorschlag fuer den Ausgleich: offener Betrag, vom Schuldner an den
  // Glaeubiger. Ist alles ausgeglichen, bleibt der Betrag leer.
  const [suggestion] = useState(() => openDebt(computeBalance(expenses, settlements).net))

  const [type, setType]       = useState<EntryType>(initialType)
  const [amount, setAmount]   = useState(formatAmountInput(expense?.amount))
  const [description, setDesc] = useState(expense?.description ?? '')
  const [date, setDate]       = useState(expense?.date ?? todayISO())
  const [paidBy, setPaidBy]   = useState<Person>(expense?.paid_by ?? me)
  const [split, setSplit]     = useState<Split>(expense?.split ?? 'both')
  const [payAmount, setPayAmount] = useState(formatAmountInput(suggestion?.amount))
  const [payFrom, setPayFrom] = useState<Person>(suggestion?.from ?? me)
  const [payDate, setPayDate] = useState(todayISO())
  const dirty = useDirty([amount, description, date, paidBy, split, payAmount, payFrom, payDate])

  const value = parseEuroInput(amount)
  const payValue = parseEuroInput(payAmount)
  const isExpense = type === 'expense'
  const valid = isExpense ? value !== null && !!description.trim() : payValue !== null

  const save = () => {
    if (!isExpense) {
      return addSettlement({
        amount: payValue as number, from_person: payFrom, to_person: other(payFrom),
        date: payDate, note: null,
      })
    }
    const data = {
      amount: value as number, description: description.trim(), date,
      paid_by: paidBy, split,
    }
    if (!expense) return addExpense(data)
    // Nur Geaendertes schreiben: eine Korrektur der anderen Person an anderen
    // Feldern bleibt stehen.
    const patch = Object.fromEntries(
      Object.entries(data).filter(([key, v]) => v !== (key === 'amount' ? Number(expense.amount) : expense[key as keyof Expense])),
    ) as Partial<typeof data>
    return Object.keys(patch).length === 0 ? true : updateExpense(expense.id, patch)
  }

  const splitText =
    split !== 'both'
      ? `Nur ${nameOf(split)} trägt die Kosten.`
      : value !== null
        ? `${nameA} und ${nameB} tragen je die Hälfte: ${formatMoney(value / 2)}.`
        : `${nameA} und ${nameB} tragen je die Hälfte.`

  // Vorschau mit derselben Rechnung wie der Saldo — eine falsche Richtung
  // faellt so vor dem Speichern auf.
  const preview = () => {
    if (payValue === null) return null
    const after = openDebt(
      computeBalance(expenses, [
        ...settlements,
        { id: 'vorschau', amount: payValue, from_person: payFrom, to_person: other(payFrom), date: payDate, note: null, created_at: '' },
      ]).net,
    )
    return after
      ? `Danach schuldet ${nameOf(after.from)} ${nameOf(after.to)} noch ${formatMoney(after.amount)}.`
      : 'Danach seid ihr quitt.'
  }

  return (
    <Sheet
      title={expense ? 'Ausgabe bearbeiten' : isExpense ? 'Neue Ausgabe' : 'Ausgleich'}
      onClose={onClose}
      dirty={dirty}
      confirm={{
        label: expense ? 'Sichern' : isExpense ? 'Hinzufügen' : 'Eintragen',
        disabled: !valid,
        onConfirm: save,
      }}
    >
      <div className="space-y-5 pt-2">
        {!expense && (
          <Segmented
            label="Art des Eintrags"
            value={type}
            onChange={setType}
            options={[
              { value: 'expense', label: 'Ausgabe' },
              { value: 'settlement', label: 'Ausgleich' },
            ]}
          />
        )}

        {isExpense ? (
          <>
            <Group>
              <AmountRow label="Betrag" value={amount} onChange={setAmount} autoFocus={!expense} />
              <TextRow label="Beschreibung" placeholder="Wofür?" value={description} onChange={setDesc} enterKeyHint="done" />
              <DateRow value={date} onChange={setDate} />
            </Group>
            <div>
              <h3 className="mb-1.5 px-4 text-footnote text-label2">Bezahlt von</h3>
              <Segmented label="Bezahlt von" value={paidBy} onChange={setPaidBy} options={people} />
            </div>
            <div>
              <h3 className="mb-1.5 px-4 text-footnote text-label2">Für wen</h3>
              <Segmented
                label="Für wen"
                value={split}
                onChange={setSplit}
                options={[{ value: 'both' as const, label: 'Beide' }, ...people]}
              />
              <p className="mt-1.5 px-4 text-footnote text-label2">{splitText}</p>
            </div>
            {expense && (
              <Group>
                <button
                  type="button"
                  onClick={() => {
                    removeExpense(expense)
                    onClose()
                  }}
                  className="min-h-[2.75rem] w-full text-body text-negative active:bg-fill/15"
                >
                  Ausgabe löschen
                </button>
              </Group>
            )}
          </>
        ) : (
          <>
            <div>
              <h3 className="mb-1.5 px-4 text-footnote text-label2">Wer zahlt?</h3>
              <Segmented label="Wer zahlt?" value={payFrom} onChange={setPayFrom} options={people} />
              <p className="mt-1.5 px-4 text-footnote text-label2">
                {nameOf(payFrom)} zahlt an {nameOf(other(payFrom))}.
              </p>
            </div>
            <Group footer={preview()}>
              <AmountRow label="Betrag" value={payAmount} onChange={setPayAmount} />
              <DateRow value={payDate} onChange={setPayDate} />
            </Group>
          </>
        )}
      </div>
    </Sheet>
  )
}
