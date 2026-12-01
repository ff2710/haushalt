import { useState } from 'react'
import Sheet, { SheetHost, useDirty } from '../ui/Sheet'
import { Group } from '../ui/List'
import ActionSheet from '../ui/ActionSheet'
import { usePotConsequences } from './potLinks'
import { AmountRow, DeleteRow, SelectRow, TextRow, ToggleRow } from '../ui/Fields'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput, isBadEuroInput } from '../../lib/amount'
import { formatAmountInput } from '../../lib/format'
import { deleteWithUndo } from '../../lib/deleteWithUndo'
import type { PfPot } from '../../types'

interface Props {
  open: boolean
  onClose: () => void
  /** null = neuer Spartopf. */
  pot: PfPot | null
}

export default function PotSheet({ open, onClose, pot }: Props) {
  return (
    <SheetHost open={open}>
      <Form pot={pot} onClose={onClose} />
    </SheetHost>
  )
}

function Form({ pot, onClose }: Omit<Props, 'open'>) {
  const { pots, accounts, addPot, updatePot, deletePot } = usePersonal()

  const [name, setName] = useState(pot?.name ?? '')
  const [currentRaw, setCurrent] = useState(() => formatAmountInput(pot?.current_amount))
  const [targetRaw, setTarget] = useState(() => formatAmountInput(pot?.target_amount))
  const [capRaw, setCap] = useState(() => formatAmountInput(pot?.monthly_cap))
  const [accountId, setAccount] = useState(pot?.account_id ?? '')
  const [active, setActive] = useState(pot?.active ?? true)
  const dirty = useDirty([name, currentRaw, targetRaw, capRaw, accountId, active])

  // Das Schema verlangt ein Ziel > 0, wenn eines gesetzt ist. Leer heisst beim
  // Stand 0 — Unlesbares dagegen wird nie still zu 0.
  const valid =
    !!name.trim() &&
    !isBadEuroInput(currentRaw, { allowZero: true }) &&
    !isBadEuroInput(targetRaw) &&
    !isBadEuroInput(capRaw)

  const save = () => {
    const payload = {
      name: name.trim(),
      current_amount: parseEuroInput(currentRaw, { allowZero: true }) ?? 0,
      target_amount: parseEuroInput(targetRaw),
      monthly_cap: parseEuroInput(capRaw),
      priority: pot?.priority ?? pots.length,
      account_id: accountId || null,
      active,
    }
    return pot ? updatePot(pot.id, payload) : addPot(payload)
  }

  const [askDelete, setAskDelete] = useState(false)
  const consequences = usePotConsequences()
  const linked = pot ? consequences(pot.id) : null

  const remove = () => {
    if (!pot) return
    if (linked) {
      setAskDelete(true)
      return
    }
    deleteWithUndo(pot.id, `Spartopf „${pot.name}“ gelöscht`, () => deletePot(pot.id))
    onClose()
  }

  return (
    <Sheet
      title={pot ? 'Spartopf' : 'Neuer Spartopf'}
      size="large"
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: 'Sichern', disabled: !valid, onConfirm: save }}
    >
      <div className="space-y-6 pt-2">
        <Group>
          <TextRow label="Name" autoFocus={!pot} value={name} onChange={setName} />
          <AmountRow label="Stand" allowZero value={currentRaw} onChange={setCurrent} />
        </Group>
        <Group footer="Beides ist freiwillig. Ohne Ziel nimmt er auf, was übrig bleibt.">
          <AmountRow label="Ziel" placeholder="ohne" value={targetRaw} onChange={setTarget} />
          <AmountRow label="Höchstens je Monat" placeholder="ohne" value={capRaw} onChange={setCap} />
        </Group>
        {accounts.length > 0 && (
          <Group>
            <SelectRow label="Liegt auf" value={accountId} onChange={setAccount}>
              <option value="">Ohne Konto</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </SelectRow>
          </Group>
        )}
        <Group>
          <ToggleRow label="Aktiv" hint="Pausiert bleibt der Stand, es kommt nichts dazu" checked={active} onChange={setActive} />
        </Group>
        {pot && (
          <Group>
            <DeleteRow label="Spartopf löschen" onClick={remove} />
          </Group>
        )}
      </div>
      <ActionSheet
        open={askDelete}
        title={`Spartopf „${pot?.name}“ löschen?`}
        message={linked ?? undefined}
        onClose={() => setAskDelete(false)}
        actions={[{
          label: 'Spartopf löschen',
          destructive: true,
          onSelect: () => { if (pot) void deletePot(pot.id).then((ok) => { if (ok) onClose() }) },
        }]}
      />
    </Sheet>
  )
}
