import { useEffect, useState, type FormEvent } from 'react'
import BottomSheet from '../ui/BottomSheet'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput, isBadEuroInput } from '../../lib/amount'
import { formatMoney } from '../../lib/utils'
import type { PfCategory } from '../../types'

const WARN_STEPS = [0.5, 0.7, 0.8, 0.9]

interface Props {
  open: boolean
  onClose: () => void
  category: PfCategory | null
}

/** Monatsbudget einer Kategorie + Warnschwelle. Das Budget liegt bewusst an
 *  der Kategorie selbst (pf_categories.monthly_budget) — keine zweite Tabelle,
 *  also nur eine Quelle der Wahrheit. */
export default function BudgetSheet({ open, onClose, category }: Props) {
  const { updateCategory } = usePersonal()

  const [amountRaw, setAmount] = useState('')
  const [warnRatio, setWarn]   = useState(0.8)
  const [busy, setBusy]        = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount(
      category?.monthly_budget != null ? String(category.monthly_budget).replace('.', ',') : '',
    )
    setWarn(category?.warn_ratio ?? 0.8)
    setBusy(false)
  }, [open, category])

  const budget = parseEuroInput(amountRaw)
  // Ein Budget von 0 waere sofort ueberschritten und damit sinnlos — leer
  // lassen heisst "kein Budget".
  const invalid = isBadEuroInput(amountRaw)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!category || invalid || busy) return
    setBusy(true)
    const ok = await updateCategory(category.id, {
      name: category.name,
      type: category.type,
      color: category.color,
      monthly_budget: budget,
      warn_ratio: warnRatio,
    })
    setBusy(false)
    if (ok) onClose()
  }

  const field =
    'mt-1.5 w-full rounded-2xl bg-fill/10 px-4 py-3 text-body text-label outline-none placeholder:text-label2/70 focus:ring-2 focus:ring-tint'

  return (
    <BottomSheet open={open} onClose={onClose}>
      <form onSubmit={submit} className="px-5 pt-2">
        <h2 className="text-body font-semibold tracking-[-0.3px] text-label">
          Budget: {category?.name}
        </h2>

        <label className="mt-4 block text-footnote font-medium text-label2">
          Monatsbudget <span className="text-label2">(leer = kein Budget)</span>
        </label>
        <input aria-label="Monatsbudget"
          autoFocus
          inputMode="decimal"
          value={amountRaw}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0,00"
          className={field}
        />
        {invalid && (
          <p className="mt-1.5 text-caption text-negative">
            Bitte einen Betrag über 0 eintragen — oder das Feld leer lassen.
          </p>
        )}

        <label className="mt-4 block text-footnote font-medium text-label2">Warnen ab</label>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {WARN_STEPS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setWarn(w)}
              className={
                'hit rounded-xl px-3 py-2 text-footnote font-medium transition-colors duration-150 ' +
                (warnRatio === w ? 'bg-tint text-on-tint' : 'bg-fill/10 text-label2')
              }
            >
              {Math.round(w * 100)} %
            </button>
          ))}
        </div>
        {budget !== null && budget > 0 && (
          <p className="mt-2 text-caption text-label2">
            Hinweis erscheint ab {formatMoney(budget * warnRatio)}.
          </p>
        )}

        <button
          type="submit"
          disabled={invalid || busy}
          className="mt-5 w-full rounded-2xl bg-tint py-3.5 text-body font-semibold text-on-tint transition-opacity duration-150 active:opacity-80 disabled:opacity-40"
        >
          Speichern
        </button>
      </form>
    </BottomSheet>
  )
}
