import { useState } from 'react'
import { usePersonal } from '../../context/PersonalContext'
import { formatMoney } from '../../lib/utils'
import { deleteWithUndo } from '../../lib/deleteWithUndo'
import { Group, Row, SwipeRow } from '../ui/List'
import AddButton from '../ui/AddButton'
import EmptyState from '../ui/EmptyState'
import ActionSheet from '../ui/ActionSheet'
import { usePotConsequences } from './potLinks'
import { Bar } from './planningShared'
import PotSheet from './PotSheet'
import type { PfPot } from '../../types'

// Ruecklagen mit Ziel. Die Reihenfolge der Liste ist die, in der sie gefuellt
// werden.

export default function PlanningPots() {
  const { pots, accounts, deletePot } = usePersonal()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<PfPot | null>(null)
  const [asking, setAsking] = useState<PfPot | null>(null)
  const consequencesOf = usePotConsequences()

  const show = (pot: PfPot | null) => {
    setEditing(pot)
    setOpen(true)
  }

  const accountName = (id: string | null) =>
    id ? (accounts.find((a) => a.id === id)?.name ?? null) : null

  const total = pots.filter((p) => p.active).reduce((s, p) => s + Number(p.current_amount), 0)

  return (
    <>
      {pots.length === 0 ? (
        <EmptyState
          title="Noch keine Spartöpfe"
          text="Zum Beispiel Notgroschen oder Urlaub. Vorhaben im Plan können sich daraus bedienen."
          action={{ label: 'Spartopf anlegen', onClick: () => show(null) }}
        />
      ) : (
        <Group
          header={`Zusammen ${formatMoney(total)}`}
          action={<AddButton label="Spartopf hinzufügen" onClick={() => show(null)} />}
          footer="Den Stand trägst du selbst ein. Nur wenn du im Plan etwas aus einem Spartopf abziehst oder zurücklegst, ändert ihn die App."
        >
          {pots.map((p) => {
            const current = Number(p.current_amount)
            const target = p.target_amount == null ? null : Number(p.target_amount)
            const details = [
              !p.active ? 'Pausiert' : null,
              target === null
                ? 'Ohne Ziel'
                : current >= target
                  ? 'Ziel erreicht'
                  : `Noch ${formatMoney(target - current)} bis ${formatMoney(target)}`,
              p.monthly_cap != null ? `höchstens ${formatMoney(Number(p.monthly_cap))} je Monat` : null,
              accountName(p.account_id),
            ].filter(Boolean)
            return (
              <SwipeRow
                key={p.id}
                onDelete={() => {
                  if (consequencesOf(p.id)) setAsking(p)
                  else deleteWithUndo(p.id, `Spartopf „${p.name}“ gelöscht`, () => deletePot(p.id))
                }}
              >
                <Row
                  title={p.name}
                  value={formatMoney(current)}
                  valueClass="text-label"
                  subtitle={
                    <>
                      {target !== null && (
                        <span className="my-1 block" aria-hidden>
                          <Bar ratio={target > 0 ? current / target : 0} className={current >= target ? 'bg-positive' : 'bg-tint'} />
                        </span>
                      )}
                      {details.join(' · ')}
                    </>
                  }
                  chevron
                  onClick={() => show(p)}
                />
              </SwipeRow>
            )
          })}
        </Group>
      )}

      <ActionSheet
        open={asking !== null}
        title={`Spartopf „${asking?.name}“ löschen?`}
        message={asking ? consequencesOf(asking.id) ?? undefined : undefined}
        onClose={() => setAsking(null)}
        actions={[{ label: 'Spartopf löschen', destructive: true, onSelect: () => { if (asking) void deletePot(asking.id) } }]}
      />
      <PotSheet open={open} onClose={() => setOpen(false)} pot={editing} />
    </>
  )
}
