import { useState } from 'react'
import Sheet, { SheetHost, useDirty } from '../ui/Sheet'
import { Group } from '../ui/List'
import { AmountRow, DeleteRow, SelectRow, TextRow, ToggleRow } from '../ui/Fields'
import { usePersonal } from '../../context/PersonalContext'
import { parseEuroInput, parsePercentInput } from '../../lib/amount'
import { formatAmountInput } from '../../lib/format'
import { deleteWithUndo } from '../../lib/deleteWithUndo'
import type { PfAllocationStep, PfStepKind } from '../../types'

const KINDS: { id: PfStepKind; label: string; help: string }[] = [
  { id: 'fixed',   label: 'Fester Betrag', help: 'Jeden Monat derselbe Betrag.' },
  { id: 'percent', label: 'Anteil',        help: 'Ein Prozentsatz, gemessen am Betrag vor der ersten Stufe.' },
  { id: 'debts',   label: 'Schulden',      help: 'Verteilt auf deine Schulden, in deren Reihenfolge, bis zur Rate.' },
  { id: 'pots',    label: 'Spartöpfe',     help: 'Verteilt auf deine Spartöpfe, in deren Reihenfolge, bis zum Ziel.' },
  { id: 'rest',    label: 'Rest',          help: 'Nimmt alles, was übrig ist. Sinnvoll als letzte Stufe.' },
]

interface Props {
  open: boolean
  onClose: () => void
  /** null = neue Stufe. */
  step: PfAllocationStep | null
}

export default function StepSheet({ open, onClose, step }: Props) {
  return (
    <SheetHost open={open}>
      <Form step={step} onClose={onClose} />
    </SheetHost>
  )
}

function Form({ step, onClose }: Omit<Props, 'open'>) {
  const { allocationSteps, addStep, updateStep, deleteStep } = usePersonal()

  const [name, setName] = useState(step?.name ?? '')
  const [kind, setKind] = useState<PfStepKind>(step?.kind ?? 'fixed')
  const [raw, setRaw] = useState(() =>
    step?.kind === 'percent'
      ? step.percent != null ? String(step.percent).replace('.', ',') : ''
      : formatAmountInput(step?.amount),
  )
  const [active, setActive] = useState(step?.active ?? true)
  const dirty = useDirty([name, kind, raw, active])

  const value = kind === 'percent' ? parsePercentInput(raw) : parseEuroInput(raw, { allowZero: true })
  // Das Schema verlangt fuer 'fixed' einen Betrag und fuer 'percent' einen
  // Prozentwert.
  const invalid = (kind === 'fixed' || kind === 'percent') && value === null

  const save = () => {
    const payload = {
      name: name.trim(),
      kind,
      amount: kind === 'fixed' ? (value ?? 0) : null,
      percent: kind === 'percent' ? (value ?? 0) : null,
      position: step?.position ?? allocationSteps.length,
      active,
    }
    return step ? updateStep(step.id, payload) : addStep(payload)
  }

  const remove = () => {
    if (!step) return
    deleteWithUndo(step.id, `Stufe „${step.name}“ gelöscht`, () => deleteStep(step.id))
    onClose()
  }

  return (
    <Sheet
      title={step ? 'Stufe' : 'Neue Stufe'}
      size="large"
      onClose={onClose}
      dirty={dirty}
      confirm={{ label: 'Sichern', disabled: !name.trim() || invalid, onConfirm: save }}
    >
      <div className="space-y-6 pt-2">
        <Group footer={KINDS.find((k) => k.id === kind)?.help}>
          <TextRow label="Name" autoFocus={!step} value={name} onChange={setName} />
          <SelectRow
            label="Art"
            value={kind}
            onChange={(v) => {
              setKind(v as PfStepKind)
              setRaw('') // Euro und Prozent nie ineinander uebernehmen
            }}
          >
            {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </SelectRow>
          {kind === 'fixed' && <AmountRow label="Betrag je Monat" allowZero value={raw} onChange={setRaw} />}
          {kind === 'percent' && (
            <TextRow inline label="Anteil in Prozent" inputMode="decimal" placeholder="10" value={raw} onChange={setRaw} />
          )}
        </Group>
        {kind === 'percent' && invalid && raw.trim() !== '' && (
          <p role="alert" className="px-4 text-footnote text-negative">Bitte einen Anteil zwischen 0 und 100 eintragen.</p>
        )}
        <Group>
          <ToggleRow label="Aktiv" hint="Pausiert bekommt die Stufe nichts" checked={active} onChange={setActive} />
        </Group>
        {step && (
          <Group>
            <DeleteRow label="Stufe löschen" onClick={remove} />
          </Group>
        )}
      </div>
    </Sheet>
  )
}
