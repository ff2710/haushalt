import { useState } from 'react'
import { useApp } from '../../context/AppContext'
import Sheet from '../ui/Sheet'
import { Group } from '../ui/List'
import { TextRow } from '../ui/Fields'

/** Neuen Laden bzw. neue Kategorie anlegen. */
export default function GroupSheet({ kind, onClose }: { kind: 'store' | 'category'; onClose: () => void }) {
  const { stores, categories, addStore, addCategory } = useApp()
  const [name, setName] = useState('')
  const isStore = kind === 'store'
  const taken = (isStore ? stores : categories).some(
    (g) => g.name.toLowerCase() === name.trim().toLowerCase(),
  )

  return (
    <Sheet
      title={isStore ? 'Neuer Laden' : 'Neue Kategorie'}
      onClose={onClose}
      dirty={!!name.trim()}
      confirm={{
        label: 'Hinzufügen',
        disabled: !name.trim() || taken,
        onConfirm: async () => !!(await (isStore ? addStore : addCategory)(name.trim())),
      }}
    >
      <div className="pt-2">
        <Group footer={taken ? `${isStore ? 'Diesen Laden' : 'Diese Kategorie'} gibt es schon.` : undefined}>
          <TextRow label="Name" autoFocus value={name} onChange={setName} enterKeyHint="done" />
        </Group>
      </div>
    </Sheet>
  )
}
