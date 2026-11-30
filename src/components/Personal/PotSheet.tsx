import { useEffect, useState, type FormEvent } from 'react'
import BottomSheet from '../ui/BottomSheet'
import { TrashIcon } from '../ui/Icon'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput, isBadEuroInput } from '../../lib/amount'
import type { PfPot } from '../../types'

interface Props {
  open: boolean
  onClose: () => void
  /** null = neuer Topf. */
  pot: PfPot | null
}

export default function PotSheet({ open, onClose, pot }: Props) {
  const { pots, accounts, addPot, updatePot, deletePot } = usePersonal()

  const [name, setName]       = useState('')
  const [currentRaw, setCurrent] = useState('')
  const [targetRaw, setTarget]   = useState('')
  const [capRaw, setCap]         = useState('')
  const [accountId, setAccount]  = useState<string | null>(null)
  const [active, setActive]      = useState(true)
  const [busy, setBusy]          = useState(false)

  useEffect(() => {
    if (!open) return
    setName(pot?.name ?? '')
    setCurrent(pot ? String(pot.current_amount).replace('.', ',') : '')
    setTarget(pot?.target_amount != null ? String(pot.target_amount).replace('.', ',') : '')
    setCap(pot?.monthly_cap != null ? String(pot.monthly_cap).replace('.', ',') : '')
    setAccount(pot?.account_id ?? null)
    setActive(pot?.active ?? true)
    setBusy(false)
  }, [open, pot])

  const current = parseEuroInput(currentRaw, { allowZero: true })
  const target = parseEuroInput(targetRaw)
  const cap    = parseEuroInput(capRaw)

  // Das Schema verlangt ein Ziel > 0, wenn eines gesetzt ist. Ein Ziel von 0
  // waere sofort erreicht und der Fortschrittsbalken darueber sinnlos.
  const currentInvalid = isBadEuroInput(currentRaw, { allowZero: true })
  const targetInvalid = isBadEuroInput(targetRaw)
  const capInvalid    = isBadEuroInput(capRaw)
  // Leer heisst 0 — Unlesbares dagegen wird nie still zu 0.
  const valid = !!name.trim() && !currentInvalid && !targetInvalid && !capInvalid

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    const payload = {
      name: name.trim(),
      current_amount: current ?? 0,
      target_amount: target,
      monthly_cap: cap,
      priority: pot?.priority ?? pots.length,
      account_id: accountId,
      active,
    }
    const ok = pot ? await updatePot(pot.id, payload) : await addPot(payload)
    setBusy(false)
    // Bei einem Fehler bleibt das Sheet mit allen Eingaben offen.
    if (ok) onClose()
  }

  const remove = async () => {
    if (!pot || busy) return
    setBusy(true)
    const ok = await deletePot(pot.id)
    setBusy(false)
    if (ok) onClose()
  }

  const field =
    'mt-1.5 w-full rounded-2xl bg-fill/10 px-4 py-3 text-body text-label outline-none placeholder:text-label2/70 focus:ring-2 focus:ring-tint'
  const chip = (on: boolean) =>
    'hit rounded-xl px-3 py-2 text-footnote font-medium transition-colors duration-150 ' +
    (on ? 'bg-tint text-on-tint' : 'bg-fill/10 text-label2')

  return (
    <BottomSheet open={open} onClose={onClose}>
      <form onSubmit={submit} className="px-5 pt-2">
        <h2 className="text-body font-semibold tracking-[-0.3px] text-label">
          {pot ? 'Topf bearbeiten' : 'Neuer Topf'}
        </h2>

        <label className="mt-4 block text-footnote font-medium text-label2">Name</label>
        <input aria-label="Name"
          autoFocus={!pot}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="z. B. Notgroschen"
          className={field}
        />

        <label className="mt-4 block text-footnote font-medium text-label2">
          Wie viel liegt drin?
        </label>
        <input aria-label="Wie viel liegt drin?"
          inputMode="decimal"
          value={currentRaw}
          onChange={(e) => setCurrent(e.target.value)}
          placeholder="0,00"
          className={field}
        />
        {currentInvalid && (
          <p role="alert" className="mt-1.5 text-caption text-negative">Bitte eindeutig eingeben, z. B. 1.234,50</p>
        )}

        <label className="mt-4 block text-footnote font-medium text-label2">
          Ziel <span className="text-label2">(leer = ohne Ziel)</span>
        </label>
        <input aria-label="Ziel"
          inputMode="decimal"
          value={targetRaw}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="z. B. 5.000"
          className={field}
        />
        {targetInvalid && (
          <p className="mt-1.5 text-caption text-negative">
            Ein Ziel über 0 eintragen — oder das Feld leer lassen.
          </p>
        )}

        <label className="mt-4 block text-footnote font-medium text-label2">
          Höchstens je Monat <span className="text-label2">(optional)</span>
        </label>
        <input aria-label="Höchstens je Monat"
          inputMode="decimal"
          value={capRaw}
          onChange={(e) => setCap(e.target.value)}
          placeholder="kein Deckel"
          className={field}
        />
        {capInvalid && (
          <p className="mt-1.5 text-caption text-negative">
            Einen Deckel über 0 eintragen — oder das Feld leer lassen.
          </p>
        )}

        {accounts.length > 0 && (
          <>
            <label className="mt-4 block text-footnote font-medium text-label2">
              Liegt auf <span className="text-label2">(optional)</span>
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <button type="button" onClick={() => setAccount(null)} aria-pressed={accountId === null} className={chip(accountId === null)}>
                Ohne Konto
              </button>
              {accounts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAccount(a.id)}
                  aria-pressed={accountId === a.id} className={chip(accountId === a.id)}
                >
                  {a.name}
                </button>
              ))}
            </div>
          </>
        )}

        <label className="mt-4 flex items-center gap-3 rounded-2xl bg-fill/10 px-4 py-3">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 accent-tint"
          />
          <span className="text-subhead text-label">
            Wird befüllt
            <span className="block text-caption text-label2">
              Pausierte Töpfe bleiben stehen, bekommen aber nichts mehr
            </span>
          </span>
        </label>

        <button
          type="submit"
          disabled={!valid || busy}
          className="mt-5 w-full rounded-2xl bg-tint py-3.5 text-body font-semibold text-on-tint transition-opacity duration-150 active:opacity-80 disabled:opacity-40"
        >
          {pot ? 'Speichern' : 'Anlegen'}
        </button>

        {pot && (
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-body font-medium text-negative transition-colors duration-150 active:bg-fill/15 disabled:opacity-40"
          >
            <TrashIcon size={16} />
            Topf löschen
          </button>
        )}
      </form>
    </BottomSheet>
  )
}
