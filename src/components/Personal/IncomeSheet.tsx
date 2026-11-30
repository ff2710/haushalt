import { useEffect, useState, type FormEvent } from 'react'
import BottomSheet from '../ui/BottomSheet'
import { TrashIcon } from '../ui/Icon'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput, isBadEuroInput } from '../../lib/amount'
import { todayISO } from '../../lib/utils'
import type { PfRecurringIncome } from '../../types'

interface Props {
  open: boolean
  onClose: () => void
  income: PfRecurringIncome | null
}

export default function IncomeSheet({ open, onClose, income }: Props) {
  const { categories, addIncome, updateIncome, deleteIncome } = usePersonal()

  const [name, setName]        = useState('')
  const [amountRaw, setAmount] = useState('')
  const [startMonth, setStart] = useState('')
  const [endMonth, setEnd]     = useState('')
  const [categoryId, setCat]   = useState<string | null>(null)
  const [active, setActive]    = useState(true)
  const [busy, setBusy]        = useState(false)

  useEffect(() => {
    if (!open) return
    setName(income?.name ?? '')
    setAmount(income ? String(income.amount).replace('.', ',') : '')
    setStart(income?.start_month ?? todayISO().slice(0, 7))
    setEnd(income?.end_month ?? '')
    setCat(income?.category_id ?? null)
    setActive(income?.active ?? true)
    setBusy(false)
  }, [open, income])

  const amount = parseEuroInput(amountRaw)
  // Ein Ende vor dem Start würde die Einnahme dauerhaft unwirksam machen.
  const rangeOk = !endMonth || !startMonth || endMonth >= startMonth
  const valid = !!name.trim() && amount !== null && !!startMonth && rangeOk

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    const payload = {
      name: name.trim(),
      amount: amount as number,
      start_month: startMonth,
      end_month: endMonth || null,
      category_id: categoryId,
      active,
    }
    const ok = income ? await updateIncome(income.id, payload) : await addIncome(payload)
    setBusy(false)
    // Bei einem Fehler bleibt das Sheet mit allen Eingaben offen.
    if (ok) onClose()
  }

  const remove = async () => {
    if (!income || busy) return
    setBusy(true)
    const ok = await deleteIncome(income.id)
    setBusy(false)
    if (ok) onClose()
  }

  const chip = (on: boolean) =>
    'hit rounded-xl px-3 py-2 text-footnote font-medium transition-colors duration-150 ' +
    (on ? 'bg-tint text-on-tint' : 'bg-fill/10 text-label2')

  const field =
    'mt-1.5 w-full rounded-2xl bg-fill/10 px-4 py-3 text-body text-label outline-none placeholder:text-label2/70 focus:ring-2 focus:ring-tint'

  const incomeCats = categories.filter((c) => c.type === 'income')

  return (
    <BottomSheet open={open} onClose={onClose}>
      <form onSubmit={submit} className="px-5 pt-2">
        <h2 className="text-body font-semibold tracking-[-0.3px] text-label">
          {income ? 'Einnahme bearbeiten' : 'Neue regelmäßige Einnahme'}
        </h2>

        <label className="mt-4 block text-footnote font-medium text-label2">Name</label>
        <input aria-label="Name"
          autoFocus={!income}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="z. B. Gehalt"
          className={field}
        />

        <label className="mt-4 block text-footnote font-medium text-label2">Betrag pro Monat</label>
        <input aria-label="Betrag pro Monat"
          inputMode="decimal"
          value={amountRaw}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0,00"
          className={field}
        />
        {isBadEuroInput(amountRaw) && (
          <p role="alert" className="mt-1.5 text-caption text-negative">Bitte eindeutig eingeben, z. B. 1.234,50</p>
        )}

        <label className="mt-4 block text-footnote font-medium text-label2">Ab Monat</label>
        <input aria-label="Ab Monat" type="month" value={startMonth} onChange={(e) => setStart(e.target.value)} className={field} />

        <label className="mt-4 block text-footnote font-medium text-label2">
          Bis Monat <span className="text-label2">(optional, leer = laufend)</span>
        </label>
        <input aria-label="Bis Monat" type="month" value={endMonth} onChange={(e) => setEnd(e.target.value)} className={field} />
        {!rangeOk && (
          <p className="mt-1.5 text-caption text-negative">
            Das Ende darf nicht vor dem Start liegen.
          </p>
        )}

        <label className="mt-4 flex items-center gap-3 rounded-2xl bg-fill/10 px-4 py-3">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 accent-tint"
          />
          <span className="text-subhead text-label">Aktiv</span>
        </label>

        {incomeCats.length > 0 && (
          <>
            <label className="mt-4 block text-footnote font-medium text-label2">
              Kategorie <span className="text-label2">(optional)</span>
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {incomeCats.map((c) => (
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
          {income ? 'Speichern' : 'Anlegen'}
        </button>

        {income && (
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-body font-medium text-negative transition-colors duration-150 active:bg-fill/15 disabled:opacity-40"
          >
            <TrashIcon size={16} />
            Löschen
          </button>
        )}
      </form>
    </BottomSheet>
  )
}
