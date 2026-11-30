import { useEffect, useState, type FormEvent } from 'react'
import BottomSheet from '../ui/BottomSheet'
import { TrashIcon } from '../ui/Icon'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput, isBadEuroInput } from '../../lib/amount'
import type { PfVariableEstimate } from '../../types'

interface Props {
  open: boolean
  onClose: () => void
  estimate: PfVariableEstimate | null
}

/** Grobe Schätzposten fürs Variable (z. B. "Leben", "Spaß") — fließen als
 *  Summe in die Monatsend-Prognose ein. */
export default function EstimateSheet({ open, onClose, estimate }: Props) {
  const { addEstimate, updateEstimate, deleteEstimate } = usePersonal()

  const [name, setName]        = useState('')
  const [amountRaw, setAmount] = useState('')
  const [busy, setBusy]        = useState(false)

  useEffect(() => {
    if (!open) return
    setName(estimate?.name ?? '')
    setAmount(estimate ? String(estimate.amount).replace('.', ',') : '')
    setBusy(false)
  }, [open, estimate])

  const amount = parseEuroInput(amountRaw, { allowZero: true })
  const valid = !!name.trim() && amount !== null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    const payload = { name: name.trim(), amount: amount as number }
    const ok = estimate ? await updateEstimate(estimate.id, payload) : await addEstimate(payload)
    setBusy(false)
    // Bei einem Fehler bleibt das Sheet mit allen Eingaben offen.
    if (ok) onClose()
  }

  const remove = async () => {
    if (!estimate || busy) return
    setBusy(true)
    const ok = await deleteEstimate(estimate.id)
    setBusy(false)
    if (ok) onClose()
  }

  const field =
    'mt-1.5 w-full rounded-2xl bg-fill/10 px-4 py-3 text-body text-label outline-none placeholder:text-label2/70 focus:ring-2 focus:ring-tint'

  return (
    <BottomSheet open={open} onClose={onClose}>
      <form onSubmit={submit} className="px-5 pt-2">
        <h2 className="text-body font-semibold tracking-[-0.3px] text-label">
          {estimate ? 'Schätzposten bearbeiten' : 'Neuer Schätzposten'}
        </h2>
        <p className="mt-1 text-footnote leading-snug text-label2">
          Grober Monatsbetrag fürs Variable — fließt in die Prognose ein.
        </p>

        <label className="mt-4 block text-footnote font-medium text-label2">Name</label>
        <input aria-label="Name"
          autoFocus={!estimate}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="z. B. Leben"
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
        {isBadEuroInput(amountRaw, { allowZero: true }) && (
          <p role="alert" className="mt-1.5 text-caption text-negative">Bitte eindeutig eingeben, z. B. 1.234,50</p>
        )}

        <button
          type="submit"
          disabled={!valid || busy}
          className="mt-5 w-full rounded-2xl bg-tint py-3.5 text-body font-semibold text-on-tint transition-opacity duration-150 active:opacity-80 disabled:opacity-40"
        >
          {estimate ? 'Speichern' : 'Anlegen'}
        </button>

        {estimate && (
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
