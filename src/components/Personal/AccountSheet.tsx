import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import BottomSheet from '../ui/BottomSheet'
import { TrashIcon, MinusCircleIcon } from '../ui/Icon'
import AddButton from '../ui/AddButton'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput, isBadEuroInput } from '../../lib/amount'
import { formatMoney } from '../../lib/utils'
import { planPlaceSync, type SavedPlace } from '../../lib/cashSync'
import type { PfAccount, PfAccountType } from '../../types'

export const ACCOUNT_TYPES: { id: PfAccountType; label: string }[] = [
  { id: 'giro',        label: 'Girokonto' },
  { id: 'tagesgeld',   label: 'Tagesgeld' },
  { id: 'kreditkarte', label: 'Kreditkarte' },
  { id: 'depot',       label: 'Depot' },
  { id: 'festgeld',    label: 'Festgeld' },
  { id: 'bar',         label: 'Bargeld' },
  { id: 'sonstiges',   label: 'Sonstiges' },
]

/** Ein Ort im Bearbeiten-Zustand. Ohne id = noch nicht gespeichert. */
interface LocationDraft {
  id?: string
  name: string
  amount: string
}

interface Props {
  open: boolean
  onClose: () => void
  /** null = neues Konto anlegen */
  account: PfAccount | null
}

export default function AccountSheet({ open, onClose, account }: Props) {
  const {
    accounts,
    cashLocations,
    addAccount,
    updateAccount,
    deleteAccount,
    addCashLocation,
    updateCashLocation,
    deleteCashLocation,
  } = usePersonal()

  const [name, setName]       = useState('')
  const [type, setType]       = useState<PfAccountType>('giro')
  const [isHub, setIsHub]     = useState(false)
  const [isShared, setIsShared] = useState(false)
  const [cashRaw, setCashRaw] = useState('')
  const [locations, setLocations] = useState<LocationDraft[]>([])
  const [busy, setBusy]       = useState(false)
  /** Was beim Oeffnen bzw. nach dem letzten Speicherschritt gespeichert war. */
  const stored = useRef<SavedPlace[]>([])

  const savedLocations = useMemo(
    () => (account ? cashLocations.filter((l) => l.account_id === account.id) : []),
    [cashLocations, account],
  )

  // Beim Öffnen auf den zu bearbeitenden Eintrag (oder leer) zurücksetzen.
  useEffect(() => {
    if (!open) return
    setName(account?.name ?? '')
    setType(account?.type ?? 'giro')
    setIsHub(account?.is_hub ?? false)
    setIsShared(account?.is_shared_ref ?? false)
    setCashRaw(
      account?.stated_balance != null ? String(account.stated_balance).replace('.', ',') : '',
    )
    stored.current = savedLocations
    setLocations(
      savedLocations.map((l) => ({
        id: l.id,
        name: l.name,
        amount: String(l.amount).replace('.', ','),
      })),
    )
    setBusy(false)
    // Nur beim Oeffnen (siehe TransactionSheet).
  }, [open, account?.id])

  const isCash = type === 'bar'
  /** Genau ein Bargeld-Konto je Person (per Teil-Unique-Index gesichert).
   *  Beim Anlegen darf 'bar' daher nicht waehlbar sein, wenn es schon eines
   *  gibt — sonst laeuft man in einen Datenbankfehler. */
  const cashExists = accounts.some((a) => a.type === 'bar' && a.id !== account?.id)
  // Leer heisst 0. Unlesbares sperrt das Speichern (cashInvalid), wird also
  // nie als 0 geschrieben.
  const num = (raw: string) => parseEuroInput(raw, { allowZero: true }) ?? 0
  const locationTotal = locations.reduce((s, l) => s + num(l.amount), 0)
  const cashInvalid =
    isCash &&
    (locations.length === 0
      ? isBadEuroInput(cashRaw, { allowZero: true })
      : locations.some((l) => isBadEuroInput(l.amount, { allowZero: true })))
  /** Das Bargeld-Konto: nicht löschbar und nicht umwidmbar, es soll immer
   *  eines geben. Geprüft wird die GESPEICHERTE Art — sonst könnte man es
   *  erst auf „Girokonto" umstellen und danach löschen, und der Bestand wäre
   *  weg, während beim nächsten Laden ein leeres neues entsteht. */
  const isLastCash = !!account && account.type === 'bar'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || busy || cashInvalid) return
    setBusy(true)

    // Sind Orte im Spiel, gilt deren Summe — stated_balance ruht dann.
    const stated = isCash && locations.length === 0 ? num(cashRaw) : null

    // Orte abgleichen — laeuft fuer bestehende UND neu angelegte Konten.
    // Verglichen wird mit dem Stand beim Oeffnen, nachgefuehrt um jeden
    // gelungenen Schritt: so loescht dieses Sheet nie einen Ort, den
    // inzwischen ein anderes Geraet angelegt hat.
    const syncLocations = async (accountId: string): Promise<boolean> => {
      const todo = planPlaceSync(
        stored.current,
        locations.map((l) => ({ id: l.id, name: l.name, amount: num(l.amount) })),
      )
      let allSaved = true
      for (const id of todo.remove) {
        if (await deleteCashLocation(id)) stored.current = stored.current.filter((x) => x.id !== id)
        else allSaved = false
      }
      for (const { index, ...place } of todo.add) {
        const row = await addCashLocation({ account_id: accountId, ...place })
        if (!row) {
          allSaved = false
          continue
        }
        stored.current = [...stored.current, row]
        // Die id merken: ein zweiter Speicherversuch legt den Ort sonst
        // doppelt an.
        setLocations((l) => l.map((x, j) => (j === index ? { ...x, id: row.id } : x)))
      }
      for (const { id, ...place } of todo.update) {
        if (await updateCashLocation(id, place))
          stored.current = stored.current.map((x) => (x.id === id ? { id, ...place } : x))
        else allSaved = false
      }
      return allSaved
    }

    let ok = true

    if (account) {
      ok = await updateAccount(account.id, {
        name: trimmed,
        type,
        is_hub: isHub,
        is_shared_ref: isShared,
        stated_balance: stated,
        position: account.position,
      })
      if (ok) ok = await syncLocations(account.id)
    } else {
      const created = await addAccount({
        name: trimmed,
        type,
        is_hub: isHub,
        is_shared_ref: isShared,
        stated_balance: stated,
        position: accounts.length,
      })
      // Ohne angelegtes Konto gibt es keine account_id fuer die Orte — dann
      // bleibt das Sheet offen, damit die Eingaben nicht verfallen.
      if (!created) {
        setBusy(false)
        return
      }
      // Das Konto steht jetzt. Fehlt ein Ort, schliesst das Sheet trotzdem:
      // ein zweites Speichern legte sonst ein zweites Konto an. Der Hinweis
      // sagt, was fehlt.
      if (locations.length > 0) await syncLocations(created.id)
    }
    setBusy(false)
    if (ok) onClose()
  }

  const remove = async () => {
    if (!account || busy || isLastCash) return
    setBusy(true)
    const ok = await deleteAccount(account.id)
    setBusy(false)
    if (ok) onClose()
  }

  const field =
    'w-full rounded-2xl bg-fill/10 px-4 py-3 text-body text-label outline-none placeholder:text-label2/70 focus:ring-2 focus:ring-tint'

  return (
    <BottomSheet open={open} onClose={onClose}>
      <form onSubmit={submit} className="px-5 pt-2">
        <h2 className="text-body font-semibold tracking-[-0.3px] text-label">
          {account ? 'Konto bearbeiten' : 'Neues Konto'}
        </h2>

        <label className="mt-4 block text-footnote font-medium text-label2">Name</label>
        <input aria-label="Name"
          autoFocus={!account}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="z. B. DKB Giro"
          className={'mt-1.5 ' + field}
        />

        <label className="mt-4 block text-footnote font-medium text-label2">Art</label>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {ACCOUNT_TYPES.map((t) => {
            // Das Bargeld-Konto bleibt eines; ein zweites gibt es nicht.
            const locked = t.id === 'bar' ? cashExists : isLastCash
            return (
              <button
                key={t.id}
                type="button"
                disabled={locked}
                onClick={() => setType(t.id)}
                className={
                  'hit rounded-xl px-3 py-2 text-footnote font-medium transition-colors duration-150 ' +
                  (type === t.id
                    ? 'bg-tint text-on-tint'
                    : locked
                      ? 'bg-fill/10 text-label2'
                      : 'bg-fill/10 text-label2')
                }
              >
                {t.label}
              </button>
            )
          })}
        </div>

        {/* ── Bargeld ───────────────────────────────────────────────────────
            Ein Girokonto rechnet seinen Stand aus den Buchungen. Bargeld
            zählt man nachschauend — hier also eine Zahl eintragen, fertig.
            Die Aufteilung auf Orte ist bewusst nur ein Zusatz und steht
            niemandem im Weg, der einfach nur den Betrag eintragen will. */}
        {isCash && (
          <>
            {locations.length === 0 ? (
              <>
                <label className="mt-4 block text-footnote font-medium text-label2">
                  Wie viel hast du gerade?
                </label>
                <input aria-label="Wie viel hast du gerade?"
                  inputMode="decimal"
                  value={cashRaw}
                  onChange={(e) => setCashRaw(e.target.value)}
                  placeholder="0,00"
                  className={'mt-1.5 ' + field}
                />
                <p className="mt-1.5 text-caption leading-snug text-label2">
                  Selbst gezählt — Buchungen auf dieses Konto verändern den Stand nicht.
                </p>
              </>
            ) : (
              <div className="mt-4 flex items-baseline justify-between">
                <span className="text-footnote font-medium text-label2">Bestand</span>
                <span className="text-body font-semibold tabular-nums text-label">
                  {formatMoney(locationTotal)}
                </span>
              </div>
            )}

            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-footnote font-medium text-label2">
                Orte <span className="text-label2">(optional)</span>
              </span>
              <AddButton
                subtle
                label="Ort hinzufügen"
                onClick={() =>
                  setLocations((l) => [
                    ...l,
                    { name: '', amount: l.length === 0 ? cashRaw : '' },
                  ])
                }
              />
            </div>

            {locations.length === 0 ? (
              <p className="mt-1 text-caption leading-snug text-label2">
                Nur falls du getrennt führen willst, was wo liegt — Geldbeutel, Schublade,
                Urlaubskasse. Dann ist der Bestand deren Summe.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {locations.map((loc, i) => (
                  <li key={loc.id ?? `neu-${i}`} className="flex items-center gap-2">
                    <input
                      value={loc.name}
                      onChange={(e) =>
                        setLocations((l) =>
                          l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                        )
                      }
                      placeholder={`Ort ${i + 1}`}
                      className="min-w-0 flex-1 rounded-2xl bg-fill/10 px-3.5 py-2.5 text-subhead text-label outline-none placeholder:text-label2/70 focus:ring-2 focus:ring-tint"
                    />
                    <input
                      inputMode="decimal"
                      value={loc.amount}
                      onChange={(e) =>
                        setLocations((l) =>
                          l.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)),
                        )
                      }
                      placeholder="0,00"
                      className="w-24 shrink-0 rounded-2xl bg-fill/10 px-3 py-2.5 text-right text-subhead tabular-nums text-label outline-none placeholder:text-label2/70 focus:ring-2 focus:ring-tint"
                    />
                    <button
                      type="button"
                      aria-label={`Ort ${i + 1} entfernen`}
                      onClick={() => {
                        // Faellt der letzte Ort weg, uebernimmt das Einzelfeld
                        // die bisherige Summe. Sonst stuende dort nichts und
                        // Speichern setzte den Bestand still auf 0.
                        const rest = locations.filter((_, j) => j !== i)
                        if (rest.length === 0) {
                          setCashRaw(
                            String(locationTotal.toFixed(2)).replace('.', ','),
                          )
                        }
                        setLocations(rest)
                      }}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-label2 transition-colors duration-150 active:bg-fill/15"
                    >
                      <MinusCircleIcon size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {cashInvalid && (
          <p role="alert" className="mt-1.5 text-caption text-negative">
            Bitte Beträge eindeutig eingeben, z. B. 1.234,50
          </p>
        )}

        <div className="mt-4 space-y-2">
          <label className="flex items-center gap-3 rounded-2xl bg-fill/10 px-4 py-3">
            <input
              type="checkbox"
              checked={isHub}
              onChange={(e) => setIsHub(e.target.checked)}
              className="h-4 w-4 accent-tint"
            />
            <span className="text-subhead text-label">
              Hauptkonto (Hub)
              <span className="block text-caption text-label2">
                Zentrales Verrechnungskonto — nur eines möglich
              </span>
            </span>
          </label>

          <label className="flex items-center gap-3 rounded-2xl bg-fill/10 px-4 py-3">
            <input
              type="checkbox"
              checked={isShared}
              onChange={(e) => setIsShared(e.target.checked)}
              className="h-4 w-4 accent-tint"
            />
            <span className="text-subhead text-label">
              Gemeinschaftskonto
              <span className="block text-caption text-label2">
                Nur als Bezug — die gemeinsamen Daten bleiben im Gemeinsam-Bereich
              </span>
            </span>
          </label>
        </div>

        <button
          type="submit"
          disabled={!name.trim() || busy || cashInvalid}
          className="mt-5 w-full rounded-2xl bg-tint py-3.5 text-body font-semibold text-on-tint transition-opacity duration-150 active:opacity-80 disabled:opacity-40"
        >
          {account ? 'Speichern' : 'Konto anlegen'}
        </button>

        {account && !isLastCash && (
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-body font-medium text-negative transition-colors duration-150 active:bg-fill/15 disabled:opacity-40"
          >
            <TrashIcon size={16} />
            Konto löschen
          </button>
        )}
        {isLastCash && (
          <p className="mt-2 text-center text-caption leading-snug text-label2">
            Dein einziges Bargeld-Konto bleibt erhalten — es soll immer eines geben.
          </p>
        )}
      </form>
    </BottomSheet>
  )
}
