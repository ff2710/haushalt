import { useState } from 'react'
import Sheet, { SheetHost, useDirty } from '../ui/Sheet'
import { Group } from '../ui/List'
import { AmountRow, DeleteRow, TextRow, ToggleRow } from '../ui/Fields'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput, isBadEuroInput } from '../../lib/amount'
import { formatAmountInput } from '../../lib/format'
import { deleteWithUndo } from '../../lib/deleteWithUndo'
import { formatMoney } from '../../lib/utils'
import type { PfDebt } from '../../types'

interface Props {
  open: boolean
  onClose: () => void
  /** null = neue Schuld. */
  debt: PfDebt | null
}

export default function DebtSheet({ open, onClose, debt }: Props) {
  return (
    <SheetHost open={open}>
      <Form debt={debt} onClose={onClose} />
    </SheetHost>
  )
}

function Form({ debt, onClose }: Omit<Props, 'open'>) {
  const { debts, addDebt, updateDebt, deleteDebt } = usePersonal()

  const [creditor, setCreditor] = useState(debt?.creditor ?? '')
  const [initialRaw, setInitial] = useState(() => formatAmountInput(debt?.initial_amount))
  const [paidRaw, setPaid] = useState(() => formatAmountInput(debt?.paid_amount))
  const [rateRaw, setRate] = useState(() => formatAmountInput(debt?.monthly_rate))
  const [note, setNote] = useState(debt?.note ?? '')
  const [active, setActive] = useState(debt?.active ?? true)
  const dirty = useDirty([creditor, initialRaw, paidRaw, rateRaw, note, active])

  const initial = parseEuroInput(initialRaw)
  const paid = paidRaw.trim() === '' ? 0 : parseEuroInput(paidRaw, { allowZero: true })
  // Beide Regeln stehen so auch in der Datenbank. Hier vorab gemeldet, damit
  // man einen Satz liest statt eines Fehlercodes.
  const tooMuch = initial !== null && paid !== null && paid > initial
  const valid =
    !!creditor.trim() && initial !== null && paid !== null && !tooMuch &&
    !isBadEuroInput(rateRaw, { allowZero: true })

  const save = () => {
    const payload = {
      creditor: creditor.trim(),
      initial_amount: initial as number,
      paid_amount: paid as number,
      monthly_rate: parseEuroInput(rateRaw, { allowZero: true }),
      priority: debt?.priority ?? debts.length,
      note: note.trim(),
      active,
    }
    return debt ? updateDebt(debt.id, payload) : addDebt(payload)
  }

  const remove = () => {
    if (!debt) return
    deleteWithUndo(debt.id, `Schuld „${debt.creditor}“ gelöscht`, () => deleteDebt(debt.id))
    onClose()
  }

  return (
    <Sheet
      title={debt ? 'Schuld' : 'Neue Schuld'}
      size="large"
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: 'Sichern', disabled: !valid, onConfirm: save }}
    >
      <div className="space-y-6 pt-2">
        <Group>
          <TextRow label="Bei wem" autoFocus={!debt} value={creditor} onChange={setCreditor} />
        </Group>
        <Group
          footer={
            initial !== null && paid !== null && !tooMuch
              ? `Offen: ${formatMoney(initial - paid)}.`
              : undefined
          }
        >
          <AmountRow label="Ursprünglich" value={initialRaw} onChange={setInitial} />
          <AmountRow
            label="Schon getilgt"
            allowZero
            value={paidRaw}
            onChange={setPaid}
            error={tooMuch ? 'Mehr als der ursprüngliche Betrag geht nicht.' : null}
          />
        </Group>
        <Group footer="Ohne Rate bekommt die Schuld, was in der Verteilung übrig ist.">
          <AmountRow label="Rate je Monat" allowZero placeholder="ohne" value={rateRaw} onChange={setRate} />
          <TextRow inline label="Notiz" value={note} onChange={setNote} />
        </Group>
        <Group>
          <ToggleRow label="Aktiv" hint="Pausiert fließt nichts in die Tilgung" checked={active} onChange={setActive} />
        </Group>
        {debt && (
          <Group>
            <DeleteRow label="Schuld löschen" onClick={remove} />
          </Group>
        )}
      </div>
    </Sheet>
  )
}
