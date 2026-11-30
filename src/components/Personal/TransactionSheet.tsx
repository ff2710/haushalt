import { useState } from 'react'
import Sheet, { SheetHost, useDirty } from '../ui/Sheet'
import { Group } from '../ui/List'
import { AmountRow, DateRow, DeleteRow, SelectRow, TextRow } from '../ui/Fields'
import Segmented from '../ui/Segmented'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput } from '../../lib/amount'
import { formatAmountInput } from '../../lib/format'
import { deleteWithUndo } from '../../lib/deleteWithUndo'
import { todayISO } from '../../lib/utils'
import CategoryOptions from './CategoryOptions'
import type { PfCategoryType, PfTransaction } from '../../types'

interface Props {
  open: boolean
  onClose: () => void
  /** null = neue Buchung */
  transaction: PfTransaction | null
}

export default function TransactionSheet({ open, onClose, transaction }: Props) {
  return (
    <SheetHost open={open}>
      <Form transaction={transaction} onClose={onClose} />
    </SheetHost>
  )
}

function Form({ transaction, onClose }: Omit<Props, 'open'>) {
  const { accounts, categories, addTransaction, updateTransaction, deleteTransaction } =
    usePersonal()

  const [type, setType] = useState<PfCategoryType>(transaction?.type ?? 'expense')
  const [amountRaw, setAmount] = useState(() => formatAmountInput(transaction?.amount))
  const [description, setDesc] = useState(transaction?.description ?? '')
  const [date, setDate] = useState(transaction?.date ?? todayISO())
  const [accountId, setAccount] = useState(
    () => (transaction ? transaction.account_id : accounts.find((a) => a.is_hub)?.id) ?? '',
  )
  const [categoryId, setCat] = useState(transaction?.category_id ?? '')
  const dirty = useDirty([type, amountRaw, description, date, accountId, categoryId])

  // Betrag immer positiv speichern — die Richtung steckt in `type`.
  const amount = parseEuroInput(amountRaw)

  const save = async () => {
    const payload = {
      date,
      type,
      amount: amount as number,
      description: description.trim(),
      account_id: accountId || null,
      category_id: categoryId || null,
    }
    return transaction
      ? updateTransaction(transaction.id, payload)
      : !!(await addTransaction({ ...payload, import_batch_id: null, source: 'manual', source_ref: null }))
  }

  const remove = () => {
    if (!transaction) return
    deleteWithUndo(transaction.id, 'Buchung gelöscht', () => deleteTransaction(transaction.id))
    onClose()
  }

  return (
    <Sheet
      title={transaction ? 'Buchung' : 'Neue Buchung'}
      size="large"
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: 'Sichern', disabled: amount === null || !date, onConfirm: save }}
    >
      <div className="space-y-6 pt-2">
        <Segmented
          label="Richtung"
          options={[{ value: 'expense', label: 'Ausgabe' }, { value: 'income', label: 'Einnahme' }]}
          value={type}
          onChange={(t) => {
            setType(t)
            setCat('') // Kategorien sind nach Richtung getrennt
          }}
        />
        <Group>
          <AmountRow label="Betrag" autoFocus={!transaction} value={amountRaw} onChange={setAmount} />
          <TextRow inline label="Beschreibung" value={description} onChange={setDesc} />
          <DateRow value={date} onChange={setDate} />
        </Group>
        <Group>
          <SelectRow label="Kategorie" value={categoryId} onChange={setCat}>
            <option value="">Ohne Kategorie</option>
            <CategoryOptions categories={categories.filter((c) => c.type === type)} />
          </SelectRow>
          {accounts.length > 0 && (
            <SelectRow label="Konto" value={accountId} onChange={setAccount}>
              <option value="">Ohne Konto</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </SelectRow>
          )}
        </Group>
        {transaction && (
          <Group>
            <DeleteRow label="Buchung löschen" onClick={remove} />
          </Group>
        )}
      </div>
    </Sheet>
  )
}
