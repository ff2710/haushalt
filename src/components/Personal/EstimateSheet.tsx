import { useState } from 'react'
import Sheet, { SheetHost, useDirty } from '../ui/Sheet'
import { Group } from '../ui/List'
import { AmountRow, DeleteRow, TextRow } from '../ui/Fields'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput } from '../../lib/amount'
import { formatAmountInput } from '../../lib/format'
import { deleteWithUndo } from '../../lib/deleteWithUndo'
import type { PfVariableEstimate } from '../../types'

interface Props {
  open: boolean
  onClose: () => void
  estimate: PfVariableEstimate | null
}

/** Grobe Schaetzposten fuers Variable — im Monatsplan eine eigene Gruppe der
 *  Fixkosten. */
export default function EstimateSheet({ open, onClose, estimate }: Props) {
  return (
    <SheetHost open={open}>
      <Form estimate={estimate} onClose={onClose} />
    </SheetHost>
  )
}

function Form({ estimate, onClose }: Omit<Props, 'open'>) {
  const { addEstimate, updateEstimate, deleteEstimate } = usePersonal()
  const [name, setName] = useState(estimate?.name ?? '')
  const [amountRaw, setAmount] = useState(() => formatAmountInput(estimate?.amount))
  const dirty = useDirty([name, amountRaw])
  const amount = parseEuroInput(amountRaw, { allowZero: true })

  const save = () => {
    const payload = { name: name.trim(), amount: amount as number }
    return estimate ? updateEstimate(estimate.id, payload) : addEstimate(payload)
  }

  const remove = () => {
    if (!estimate) return
    deleteWithUndo(estimate.id, `„${estimate.name}“ gelöscht`, () => deleteEstimate(estimate.id))
    onClose()
  }

  return (
    <Sheet
      title={estimate ? 'Schätzposten' : 'Neuer Schätzposten'}
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: 'Sichern', disabled: !name.trim() || amount === null, onConfirm: save }}
    >
      <div className="space-y-6 pt-2">
        <Group footer="Ein grober Monatsbetrag für Ausgaben, die schwanken.">
          <TextRow label="Name" autoFocus={!estimate} value={name} onChange={setName} />
          <AmountRow label="Je Monat" allowZero value={amountRaw} onChange={setAmount} />
        </Group>
        {estimate && (
          <Group>
            <DeleteRow label="Schätzposten löschen" onClick={remove} />
          </Group>
        )}
      </div>
    </Sheet>
  )
}
