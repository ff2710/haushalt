import { useEffect, useState, type FormEvent } from 'react'
import BottomSheet from '../ui/BottomSheet'
import { TrashIcon } from '../ui/Icon'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput, isBadEuroInput } from '../../lib/amount'
import { monthlyContribution } from '../../lib/forecast'
import { formatMoney, todayISO } from '../../lib/utils'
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
  const { categories, addFixedCost, updateFixedCost, deleteFixedCost } = usePersonal()

  const [name, setName]         = useState('')
  const [amountRaw, setAmount]  = useState('')
  const [cadence, setCadence]   = useState<PfCadence>('monthly')
  const [dueMonth, setDue]      = useState('')
  const [startMonth, setStart]  = useState('')
  const [amortize, setAmortize] = useState(true)
  const [categoryId, setCat]    = useState<string | null>(null)
  const [active, setActive]     = useState(true)
  const [busy, setBusy]         = useState(false)

  useEffect(() => {
    if (!open) return
    setName(fixedCost?.name ?? '')
    setAmount(fixedCost ? String(fixedCost.amount).replace('.', ',') : '')
    setCadence(fixedCost?.cadence ?? 'monthly')
    setDue(fixedCost?.due_month ?? '')
    setStart(fixedCost?.start_month ?? '')
    setAmortize(fixedCost?.amortize ?? true)
    setCat(fixedCost?.category_id ?? null)
    setActive(fixedCost?.active ?? true)
    setBusy(false)
  }, [open, fixedCost])

  const amount = parseEuroInput(amountRaw)
  const needsDue = cadence !== 'monthly'
  const valid = !!name.trim() && amount !== null && (!needsDue || !!dueMonth)

  // Live-Vorschau: was steuert der Posten diesen Monat zur Prognose bei?
  const preview =
    amount !== null && (!needsDue || dueMonth)
      ? monthlyContribution(
          {
            amount,
            cadence,
            due_month: dueMonth || null,
            start_month: startMonth || null,
            amortize,
            active,
          },
          todayISO().slice(0, 7),
        )
      : 0

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    const payload = {
      name: name.trim(),
      amount: amount as number,
      cadence,
      due_month: needsDue ? dueMonth : null,
      start_month: startMonth || null,
      amortize,
      category_id: categoryId,
      active,
    }
    const ok = fixedCost ? await updateFixedCost(fixedCost.id, payload) : await addFixedCost(payload)
    setBusy(false)
    // Bei einem Fehler bleibt das Sheet mit allen Eingaben offen.
    if (ok) onClose()
  }

  const remove = async () => {
    if (!fixedCost || busy) return
    setBusy(true)
    const ok = await deleteFixedCost(fixedCost.id)
    setBusy(false)
    if (ok) onClose()
  }

  const chip = (on: boolean) =>
    'hit rounded-xl px-3 py-2 text-footnote font-medium transition-colors duration-150 ' +
    (on ? 'bg-tint text-on-tint' : 'bg-fill/10 text-label2')

  const field =
    'mt-1.5 w-full rounded-2xl bg-fill/10 px-4 py-3 text-body text-label outline-none placeholder:text-label2/70 focus:ring-2 focus:ring-tint'

  return (
    <BottomSheet open={open} onClose={onClose}>
      <form onSubmit={submit} className="px-5 pt-2">
        <h2 className="text-body font-semibold tracking-[-0.3px] text-label">
          {fixedCost ? 'Fixkosten bearbeiten' : 'Neue Fixkosten'}
        </h2>

        <label className="mt-4 block text-footnote font-medium text-label2">Name</label>
        <input aria-label="Name"
          autoFocus={!fixedCost}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="z. B. Miete"
          className={field}
        />

        <label className="mt-4 block text-footnote font-medium text-label2">Betrag</label>
        <input aria-label="Betrag"
          inputMode="decimal"
          value={amountRaw}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0,00"
          className={field}
        />
        {isBadEuroInput(amountRaw) && (
          <p role="alert" className="mt-1.5 text-caption text-negative">Bitte eindeutig eingeben, z. B. 1.234,50</p>
        )}

        <label className="mt-4 block text-footnote font-medium text-label2">Rhythmus</label>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {CADENCES.map((c) => (
            <button key={c.id} type="button" onClick={() => setCadence(c.id)} aria-pressed={cadence === c.id} className={chip(cadence === c.id)}>
              {c.label}
            </button>
          ))}
        </div>

        {needsDue && (
          <>
            <label className="mt-4 block text-footnote font-medium text-label2">
              Fällig im Monat
            </label>
            <input aria-label="Fällig im Monat" type="month" value={dueMonth} onChange={(e) => setDue(e.target.value)} className={field} />
          </>
        )}

        <label className="mt-4 block text-footnote font-medium text-label2">
          Ab wann zurücklegen <span className="text-label2">(optional)</span>
        </label>
        <input aria-label="Ab wann zurücklegen" type="month" value={startMonth} onChange={(e) => setStart(e.target.value)} className={field} />

        {needsDue && (
          <label className="mt-4 flex items-center gap-3 rounded-2xl bg-fill/10 px-4 py-3">
            <input
              type="checkbox"
              checked={amortize}
              onChange={(e) => setAmortize(e.target.checked)}
              className="h-4 w-4 accent-tint"
            />
            <span className="text-subhead text-label">
              Auf Monate verteilen
              <span className="block text-caption text-label2">
                Sonst schlägt der volle Betrag erst im Fälligkeitsmonat zu
              </span>
            </span>
          </label>
        )}

        <label className="mt-2 flex items-center gap-3 rounded-2xl bg-fill/10 px-4 py-3">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 accent-tint"
          />
          <span className="text-subhead text-label">Aktiv</span>
        </label>

        {categories.filter((c) => c.type === 'expense').length > 0 && (
          <>
            <label className="mt-4 block text-footnote font-medium text-label2">
              Kategorie <span className="text-label2">(optional)</span>
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {categories
                .filter((c) => c.type === 'expense')
                .map((c) => (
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

        {preview > 0 && (
          <p className="mt-4 rounded-2xl bg-tint/10 px-4 py-3 text-footnote leading-snug text-label2">
            Zählt diesen Monat mit{' '}
            <span className="font-semibold text-label">{formatMoney(preview)}</span> in die
            Prognose.
          </p>
        )}

        <button
          type="submit"
          disabled={!valid || busy}
          className="mt-5 w-full rounded-2xl bg-tint py-3.5 text-body font-semibold text-on-tint transition-opacity duration-150 active:opacity-80 disabled:opacity-40"
        >
          {fixedCost ? 'Speichern' : 'Anlegen'}
        </button>

        {fixedCost && (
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
