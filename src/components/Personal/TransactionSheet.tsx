import { useEffect, useState, type FormEvent } from 'react'
import BottomSheet from '../ui/BottomSheet'
import { TrashIcon } from '../ui/Icon'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput, isBadEuroInput } from '../../lib/amount'
import { todayISO } from '../../lib/utils'
import type { PfCategoryType, PfTransaction } from '../../types'

interface Props {
  open: boolean
  onClose: () => void
  /** null = neuer Umsatz */
  transaction: PfTransaction | null
}

export default function TransactionSheet({ open, onClose, transaction }: Props) {
  const { accounts, categories, addTransaction, updateTransaction, deleteTransaction } =
    usePersonal()

  const [type, setType]         = useState<PfCategoryType>('expense')
  const [amountRaw, setAmount]  = useState('')
  const [description, setDesc]  = useState('')
  const [date, setDate]         = useState(todayISO())
  const [accountId, setAccount] = useState<string | null>(null)
  const [categoryId, setCat]    = useState<string | null>(null)
  const [busy, setBusy]         = useState(false)

  useEffect(() => {
    if (!open) return
    setType(transaction?.type ?? 'expense')
    // Beim Bearbeiten den Betrag im deutschen Format vorbelegen.
    setAmount(transaction ? String(transaction.amount).replace('.', ',') : '')
    setDesc(transaction?.description ?? '')
    setDate(transaction?.date ?? todayISO())
    // Nur neue Buchungen bekommen das Hauptkonto: eine bestehende ohne Konto
    // bleibt ohne, sonst aenderte sich beim Bearbeiten still ein Kontostand.
    setAccount(transaction ? transaction.account_id : (accounts.find((a) => a.is_hub)?.id ?? null))
    setCat(transaction?.category_id ?? null)
    setBusy(false)
    // Nur beim Oeffnen: ein Nachladen im Hintergrund darf Getipptes nicht
    // zuruecksetzen.
  }, [open, transaction?.id])

  // Betrag immer positiv speichern — die Richtung steckt in `type`.
  const amount = parseEuroInput(amountRaw)
  const valid = amount !== null && !!date

  const visibleCategories = categories.filter((c) => c.type === type)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid || busy) return
    setBusy(true)

    const payload = {
      date,
      type,
      amount: amount as number,
      description: description.trim(),
      account_id: accountId,
      category_id: categoryId,
    }

    // Herkunft nur beim Anlegen: beim Bearbeiten bleibt die Buchung in ihrem
    // CSV-Import, sonst liesse sich dieser nicht mehr vollstaendig zuruecknehmen.
    const ok = transaction
      ? await updateTransaction(transaction.id, payload)
      : !!(await addTransaction({ ...payload, import_batch_id: null, source: 'manual', source_ref: null }))
    setBusy(false)
    // Bei einem Fehler bleibt das Sheet mit allen Eingaben offen.
    if (ok) onClose()
  }

  const remove = async () => {
    if (!transaction || busy) return
    setBusy(true)
    const ok = await deleteTransaction(transaction.id)
    setBusy(false)
    if (ok) onClose()
  }

  const chip = (active: boolean) =>
    'hit rounded-xl px-3 py-2 text-footnote font-medium transition-colors duration-150 ' +
    (active ? 'bg-tint text-on-tint' : 'bg-fill/10 text-label2')

  return (
    <BottomSheet open={open} onClose={onClose}>
      <form onSubmit={submit} className="px-5 pt-2">
        <h2 className="text-body font-semibold tracking-[-0.3px] text-label">
          {transaction ? 'Umsatz bearbeiten' : 'Neuer Umsatz'}
        </h2>

        {/* Richtung */}
        <div className="mt-4 flex gap-1 rounded-2xl bg-fill/10 p-1">
          {(
            [
              { id: 'expense' as const, label: 'Ausgabe' },
              { id: 'income' as const,  label: 'Einnahme' },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setType(t.id)
                setCat(null) // Kategorien sind nach Richtung getrennt
              }}
              className={
                'flex-1 rounded-xl py-2 text-subhead font-semibold transition-colors duration-150 ' +
                (type === t.id ? 'bg-surface text-tint shadow-sm' : 'text-label2')
              }
            >
              {t.label}
            </button>
          ))}
        </div>

        <label className="mt-4 block text-footnote font-medium text-label2">Betrag</label>
        <div className="relative mt-1.5">
          <input aria-label="Betrag"
            autoFocus={!transaction}
            inputMode="decimal"
            value={amountRaw}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0,00"
            className="w-full rounded-2xl bg-fill/10 px-4 py-3 pr-10 text-body font-semibold tabular-nums text-label outline-none placeholder:font-normal placeholder:text-label2/70 focus:ring-2 focus:ring-tint"
          />
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-body text-label2">
            €
          </span>
        </div>
        {isBadEuroInput(amountRaw) && (
          <p role="alert" className="mt-1.5 text-caption text-negative">Bitte eindeutig eingeben, z. B. 1.234,50</p>
        )}

        <label className="mt-4 block text-footnote font-medium text-label2">Beschreibung</label>
        <input aria-label="Beschreibung"
          value={description}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="z. B. Wocheneinkauf"
          className="mt-1.5 w-full rounded-2xl bg-fill/10 px-4 py-3 text-body text-label outline-none placeholder:text-label2/70 focus:ring-2 focus:ring-tint"
        />

        <label className="mt-4 block text-footnote font-medium text-label2">Datum</label>
        <input aria-label="Datum"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="mt-1.5 w-full rounded-2xl bg-fill/10 px-4 py-3 text-body text-label outline-none focus:ring-2 focus:ring-tint"
        />

        {accounts.length > 0 && (
          <>
            <label className="mt-4 block text-footnote font-medium text-label2">Konto</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {accounts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAccount(accountId === a.id ? null : a.id)}
                  aria-pressed={accountId === a.id} className={chip(accountId === a.id)}
                >
                  {a.name}
                </button>
              ))}
            </div>
          </>
        )}

        {visibleCategories.length > 0 && (
          <>
            <label className="mt-4 block text-footnote font-medium text-label2">Kategorie</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {visibleCategories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCat(categoryId === c.id ? null : c.id)}
                  aria-pressed={categoryId === c.id} className={chip(categoryId === c.id)}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={!valid || busy}
          className="mt-5 w-full rounded-2xl bg-tint py-3.5 text-body font-semibold text-on-tint transition-opacity duration-150 active:opacity-80 disabled:opacity-40"
        >
          {transaction ? 'Speichern' : 'Umsatz erfassen'}
        </button>

        {transaction && (
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-body font-medium text-negative transition-colors duration-150 active:bg-fill/15 disabled:opacity-40"
          >
            <TrashIcon size={16} />
            Umsatz löschen
          </button>
        )}
      </form>
    </BottomSheet>
  )
}
