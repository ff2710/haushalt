import { useMemo, useState } from 'react'
import Sheet, { SheetHost, useDirty } from '../ui/Sheet'
import ActionSheet from '../ui/ActionSheet'
import { Group } from '../ui/List'
import { AmountRow, DeleteRow, SelectRow, TextRow, ToggleRow } from '../ui/Fields'
import AddButton from '../ui/AddButton'
import { MinusCircleIcon } from '../ui/Icon'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput, isBadEuroInput } from '../../lib/amount'
import { formatAmountInput, plural } from '../../lib/format'
import { formatMoney } from '../../lib/utils'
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
  return (
    <SheetHost open={open}>
      <Form account={account} onClose={onClose} />
    </SheetHost>
  )
}

function Form({ account, onClose }: Omit<Props, 'open'>) {
  const {
    accounts, cashLocations, transactions, pots, txError,
    addAccount, updateAccount, deleteAccount,
    addCashLocation, updateCashLocation, deleteCashLocation,
  } = usePersonal()

  // Ausgangsstand beim Oeffnen: ein Nachladen im Hintergrund setzt nichts zurueck.
  const [savedLocations] = useState(() =>
    account ? cashLocations.filter((l) => l.account_id === account.id) : [],
  )
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<PfAccountType>(account?.type ?? 'giro')
  const [isHub, setIsHub] = useState(account?.is_hub ?? false)
  const [isShared, setIsShared] = useState(account?.is_shared_ref ?? false)
  const [cashRaw, setCashRaw] = useState(() => formatAmountInput(account?.stated_balance))
  const [locations, setLocations] = useState<LocationDraft[]>(() =>
    savedLocations.map((l) => ({ id: l.id, name: l.name, amount: formatAmountInput(l.amount) })),
  )
  const [askDelete, setAskDelete] = useState(false)
  const dirty = useDirty([
    name, type, isHub, isShared, cashRaw, locations.map((l) => [l.name, l.amount]),
  ])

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

  const save = async () => {
    const trimmed = name.trim()
    // Sind Orte im Spiel, gilt deren Summe — stated_balance ruht dann.
    const stated = isCash && locations.length === 0 ? num(cashRaw) : null

    // Orte abgleichen: entfernte loeschen, geaenderte aktualisieren, neue
    // anlegen. Laeuft fuer bestehende UND neu angelegte Konten — beim
    // Neuanlegen fehlte das, wodurch gleich mitgetippte Orte still verfielen.
    const syncLocations = async (accountId: string): Promise<boolean> => {
      let allSaved = true
      const keptIds = new Set(locations.filter((l) => l.id).map((l) => l.id as string))
      for (const saved of savedLocations) {
        if (!keptIds.has(saved.id)) allSaved = (await deleteCashLocation(saved.id)) && allSaved
      }
      for (const [i, draft] of locations.entries()) {
        const amount = num(draft.amount)
        const label = draft.name.trim() || `Ort ${i + 1}`
        if (!draft.id) {
          const row = await addCashLocation({ account_id: accountId, name: label, amount, position: i })
          // Die id merken: ein zweiter Speicherversuch legt den Ort sonst
          // doppelt an.
          if (row) setLocations((l) => l.map((x, j) => (j === i ? { ...x, id: row.id } : x)))
          allSaved = !!row && allSaved
          continue
        }
        const before = savedLocations.find((l) => l.id === draft.id)
        if (!before) continue
        if (before.name !== label || Number(before.amount) !== amount || before.position !== i) {
          const changed = await updateCashLocation(draft.id, { name: label, amount, position: i })
          allSaved = changed && allSaved
        }
      }
      return allSaved
    }

    const data = {
      name: trimmed,
      type,
      is_hub: isHub,
      is_shared_ref: isShared,
      stated_balance: stated,
      position: account?.position ?? accounts.length,
    }
    if (account) {
      return (await updateAccount(account.id, data)) && (await syncLocations(account.id))
    }
    const created = await addAccount(data)
    // Ohne angelegtes Konto gibt es keine account_id fuer die Orte — dann
    // bleibt das Sheet offen, damit die Eingaben nicht verfallen.
    if (!created) return false
    // Das Konto steht jetzt. Fehlt ein Ort, schliesst das Sheet trotzdem: ein
    // zweites Speichern legte sonst ein zweites Konto an.
    if (locations.length > 0) await syncLocations(created.id)
    return true
  }

  // Was beim Loeschen passiert, konkret.
  const consequences = useMemo(() => {
    if (!account) return ''
    const booked = transactions.filter((t) => t.account_id === account.id).length
    const filled = pots.filter((p) => p.account_id === account.id).length
    const parts = [
      txError
        ? 'Buchungen auf diesem Konto bleiben erhalten, verlieren aber das Konto.'
        : booked > 0
          ? `${plural(booked, 'Buchung bleibt erhalten, verliert', 'Buchungen bleiben erhalten, verlieren')} aber das Konto.`
          : 'Auf diesem Konto ist nichts gebucht.',
      filled > 0 ? `${plural(filled, 'Spartopf verliert', 'Spartöpfe verlieren')} die Zuordnung.` : '',
      savedLocations.length > 0 ? `${plural(savedLocations.length, 'Bargeld-Ort wird', 'Bargeld-Orte werden')} gelöscht.` : '',
    ]
    return parts.filter(Boolean).join(' ')
  }, [account, transactions, pots, txError, savedLocations])

  const setLocation = (index: number, patch: Partial<LocationDraft>) =>
    setLocations((l) => l.map((x, j) => (j === index ? { ...x, ...patch } : x)))

  const removeLocation = (index: number) => {
    // Faellt der letzte Ort weg, uebernimmt das Einzelfeld die bisherige Summe.
    // Sonst stuende dort nichts und Speichern setzte den Bestand still auf 0.
    const rest = locations.filter((_, j) => j !== index)
    if (rest.length === 0) setCashRaw(formatAmountInput(locationTotal))
    setLocations(rest)
  }

  return (
    <Sheet
      title={account ? 'Konto' : 'Neues Konto'}
      size="large"
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: 'Sichern', disabled: !name.trim() || cashInvalid, onConfirm: save }}
    >
      <div className="space-y-6 pt-2">
        <Group footer={isLastCash ? 'Das Bargeld-Konto bleibt immer eines.' : undefined}>
          <TextRow label="Name" autoFocus={!account} value={name} onChange={setName} />
          <SelectRow label="Art" value={type} disabled={isLastCash} onChange={(v) => setType(v as PfAccountType)}>
            {ACCOUNT_TYPES.map((t) => (
              <option key={t.id} value={t.id} disabled={t.id === 'bar' && cashExists}>{t.label}</option>
            ))}
          </SelectRow>
        </Group>

        {/* Bargeld zaehlt man: eine Zahl eintragen, fertig. Die Aufteilung auf
            Orte ist nur ein Zusatz. */}
        {isCash && (
          <>
            {locations.length === 0 && (
              <Group footer="Selbst gezählt. Buchungen auf dieses Konto ändern den Stand nicht.">
                <AmountRow label="Gerade da" allowZero value={cashRaw} onChange={setCashRaw} />
              </Group>
            )}
            <Group
              header={locations.length > 0 ? `Orte · zusammen ${cashInvalid ? '–' : formatMoney(locationTotal)}` : 'Orte (optional)'}
              action={
                <AddButton
                  label="Ort hinzufügen"
                  onClick={() => setLocations((l) => [...l, { name: '', amount: l.length === 0 ? cashRaw : '' }])}
                />
              }
              footer={cashInvalid && locations.length > 0 ? 'Bitte Beträge eindeutig eingeben, z. B. 1.234,50' : undefined}
            >
              {locations.map((loc, i) => (
                <div key={loc.id ?? `neu-${i}`} className="flex min-h-[2.75rem] items-center gap-2 pl-4 pr-1">
                  <input
                    aria-label={`Name von Ort ${i + 1}`}
                    value={loc.name}
                    onChange={(e) => setLocation(i, { name: e.target.value })}
                    placeholder={`Ort ${i + 1}`}
                    className="min-w-0 flex-1 bg-transparent py-2.5 text-body text-label placeholder:text-label2/70 focus:outline-none"
                  />
                  <input
                    aria-label={`Betrag ${loc.name || `Ort ${i + 1}`}`}
                    aria-invalid={isBadEuroInput(loc.amount, { allowZero: true })}
                    inputMode="decimal"
                    value={loc.amount}
                    onChange={(e) => setLocation(i, { amount: e.target.value })}
                    placeholder="0,00"
                    className="w-24 flex-none bg-transparent py-2.5 text-right text-body tabular-nums text-label placeholder:text-label2/70 focus:outline-none aria-[invalid=true]:text-negative"
                  />
                  <span aria-hidden className="text-footnote text-label2">€</span>
                  <button
                    type="button"
                    aria-label={`Ort ${i + 1} entfernen`}
                    onClick={() => removeLocation(i)}
                    className="hit flex h-9 w-9 flex-none items-center justify-center text-negative"
                  >
                    <MinusCircleIcon size={18} />
                  </button>
                </div>
              ))}
            </Group>
          </>
        )}

        <Group>
          <ToggleRow label="Hauptkonto" hint="Dein Alltagskonto, nur eines möglich" checked={isHub} onChange={setIsHub} />
          <ToggleRow label="Gemeinschaftskonto" hint="Zählt nicht zu deinem Geld im Kontostand-Check" checked={isShared} onChange={setIsShared} />
        </Group>

        {account && !isLastCash && (
          <Group>
            <DeleteRow label="Konto löschen" onClick={() => setAskDelete(true)} />
          </Group>
        )}
      </div>

      <ActionSheet
        open={askDelete}
        title={`Konto „${account?.name}“ löschen?`}
        message={consequences}
        onClose={() => setAskDelete(false)}
        actions={[{
          label: 'Konto löschen',
          destructive: true,
          onSelect: () => {
            if (account) void deleteAccount(account.id).then((ok) => { if (ok) onClose() })
          },
        }]}
      />
    </Sheet>
  )
}
