import { useEffect, useState, type FormEvent } from 'react'
import BottomSheet from '../ui/BottomSheet'
import { TrashIcon } from '../ui/Icon'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput, isBadEuroInput } from '../../lib/amount'
import { formatMoney } from '../../lib/utils'
import type { PfDebt } from '../../types'

interface Props {
  open: boolean
  onClose: () => void
  /** null = neue Schuld. */
  debt: PfDebt | null
}

export default function DebtSheet({ open, onClose, debt }: Props) {
  const { debts, addDebt, updateDebt, deleteDebt } = usePersonal()

  const [creditor, setCreditor] = useState('')
  const [initialRaw, setInitial] = useState('')
  const [paidRaw, setPaid]       = useState('')
  const [rateRaw, setRate]       = useState('')
  const [note, setNote]          = useState('')
  const [active, setActive]      = useState(true)
  const [busy, setBusy]          = useState(false)

  useEffect(() => {
    if (!open) return
    setCreditor(debt?.creditor ?? '')
    setInitial(debt ? String(debt.initial_amount).replace('.', ',') : '')
    setPaid(debt ? String(debt.paid_amount).replace('.', ',') : '')
    setRate(debt?.monthly_rate != null ? String(debt.monthly_rate).replace('.', ',') : '')
    setNote(debt?.note ?? '')
    setActive(debt?.active ?? true)
    setBusy(false)
  }, [open, debt])

  const initial = parseEuroInput(initialRaw)
  const paid = paidRaw.trim() === '' ? 0 : parseEuroInput(paidRaw, { allowZero: true })
  const rate = parseEuroInput(rateRaw, { allowZero: true })
  const rateInvalid = isBadEuroInput(rateRaw, { allowZero: true })

  // Beide Regeln stehen so auch in der Datenbank. Hier vorab gemeldet, damit
  // man einen Satz liest statt eines Fehlercodes.
  const initialInvalid = initial === null
  const paidInvalid = paid === null || (initial !== null && paid > initial)
  const valid = !!creditor.trim() && !initialInvalid && !paidInvalid && !rateInvalid

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    const payload = {
      creditor: creditor.trim(),
      initial_amount: initial as number,
      paid_amount: paid as number,
      monthly_rate: rate,
      priority: debt?.priority ?? debts.length,
      note: note.trim(),
      active,
    }
    const ok = debt ? await updateDebt(debt.id, payload) : await addDebt(payload)
    setBusy(false)
    // Bei einem Fehler bleibt das Sheet mit allen Eingaben offen.
    if (ok) onClose()
  }

  const remove = async () => {
    if (!debt || busy) return
    setBusy(true)
    const ok = await deleteDebt(debt.id)
    setBusy(false)
    if (ok) onClose()
  }

  const field =
    'mt-1.5 w-full rounded-2xl bg-fill/10 px-4 py-3 text-body text-label outline-none placeholder:text-label2/70 focus:ring-2 focus:ring-tint'

  const rest =
    initial !== null && paid !== null && !paidInvalid ? Math.max(0, initial - paid) : null

  return (
    <BottomSheet open={open} onClose={onClose}>
      <form onSubmit={submit} className="px-5 pt-2">
        <h2 className="text-body font-semibold tracking-[-0.3px] text-label">
          {debt ? 'Schuld bearbeiten' : 'Neue Schuld'}
        </h2>

        <label className="mt-4 block text-footnote font-medium text-label2">Bei wem</label>
        <input aria-label="Bei wem"
          autoFocus={!debt}
          value={creditor}
          onChange={(e) => setCreditor(e.target.value)}
          placeholder="z. B. Papa"
          className={field}
        />

        <label className="mt-4 block text-footnote font-medium text-label2">
          Ursprünglicher Betrag
        </label>
        <input aria-label="Ursprünglicher Betrag"
          inputMode="decimal"
          value={initialRaw}
          onChange={(e) => setInitial(e.target.value)}
          placeholder="0,00"
          className={field}
        />
        {initialInvalid && initialRaw.trim() !== '' && (
          <p className="mt-1.5 text-caption text-negative">Bitte einen Betrag über 0 eintragen.</p>
        )}

        <label className="mt-4 block text-footnote font-medium text-label2">
          Davon schon getilgt
        </label>
        <input aria-label="Davon schon getilgt"
          inputMode="decimal"
          value={paidRaw}
          onChange={(e) => setPaid(e.target.value)}
          placeholder="0,00"
          className={field}
        />
        {paidInvalid ? (
          <p className="mt-1.5 text-caption text-negative">
            {paid === null
              ? 'Bitte eindeutig eingeben, z. B. 1.234,50'
              : 'Es lässt sich nicht mehr tilgen, als aufgenommen wurde.'}
          </p>
        ) : (
          rest !== null && (
            <p className="mt-1.5 text-caption text-label2">
              Offen bleiben {formatMoney(rest)}.
            </p>
          )
        )}

        <label className="mt-4 block text-footnote font-medium text-label2">
          Rate je Monat <span className="text-label2">(leer = was übrig bleibt)</span>
        </label>
        <input aria-label="Rate je Monat"
          inputMode="decimal"
          value={rateRaw}
          onChange={(e) => setRate(e.target.value)}
          placeholder="z. B. 150"
          className={field}
        />
        {rateInvalid && (
          <p role="alert" className="mt-1.5 text-caption text-negative">Bitte eindeutig eingeben, z. B. 1.234,50</p>
        )}

        <label className="mt-4 block text-footnote font-medium text-label2">
          Notiz <span className="text-label2">(optional)</span>
        </label>
        <input aria-label="Notiz"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="wofür, seit wann …"
          className={field}
        />

        <label className="mt-4 flex items-center gap-3 rounded-2xl bg-fill/10 px-4 py-3">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 accent-tint"
          />
          <span className="text-subhead text-label">
            Wird getilgt
            <span className="block text-caption text-label2">
              Pausierte Schulden bleiben stehen, bekommen aber nichts aus der Kaskade
            </span>
          </span>
        </label>

        <button
          type="submit"
          disabled={!valid || busy}
          className="mt-5 w-full rounded-2xl bg-tint py-3.5 text-body font-semibold text-on-tint transition-opacity duration-150 active:opacity-80 disabled:opacity-40"
        >
          {debt ? 'Speichern' : 'Anlegen'}
        </button>

        {debt && (
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-body font-medium text-negative transition-colors duration-150 active:bg-fill/15 disabled:opacity-40"
          >
            <TrashIcon size={16} />
            Schuld löschen
          </button>
        )}
      </form>
    </BottomSheet>
  )
}
