import { useState } from 'react'
import { useApp } from '../../context/AppContext'
import BalanceCard from './BalanceCard'
import History, { type HistoryRow } from './History'
import EntrySheet, { type EntryType } from './EntrySheet'
import Page from '../ui/Page'
import Fab from '../ui/Fab'
import Menu, { type MenuEntry } from '../ui/Menu'
import { SheetHost } from '../ui/Sheet'
import EmptyState from '../ui/EmptyState'
import SettingsButton from '../ui/SettingsButton'
import { SkeletonBlock } from '../ui/Skeleton'
import { BalanceArrowsIcon } from '../ui/Icon'
import type { Expense } from '../../types'

export default function Finance() {
  const { loading, loadError, reload, expenses, settlements, removeExpense, removeSettlement } = useApp()
  const [entry, setEntry] = useState<{ type: EntryType; expense?: Expense } | null>(null)
  const [menu, setMenu] = useState<{ row: HistoryRow; rect: DOMRect } | null>(null)

  const remove = (row: HistoryRow) =>
    row.kind === 'expense' ? removeExpense(row.data) : removeSettlement(row.data)

  const entries: MenuEntry[] = menu
    ? [
        ...(menu.row.kind === 'expense'
          ? [{
              label: 'Bearbeiten',
              onSelect: () => {
                if (menu.row.kind === 'expense') setEntry({ type: 'expense', expense: menu.row.data })
              },
            }]
          : []),
        { label: 'Löschen', destructive: true, onSelect: () => remove(menu.row) },
      ]
    : []

  const empty = expenses.length === 0 && settlements.length === 0

  return (
    <div className="relative h-full">
      <Page title="Split" actions={<SettingsButton />} fab>
        {loading ? (
          <div className="space-y-3" aria-label="Lädt">
            <SkeletonBlock className="h-48 w-full" />
            <SkeletonBlock className="h-16 w-full" />
            <SkeletonBlock className="h-16 w-full" />
          </div>
        ) : loadError ? (
          // Ein Saldo aus unvollstaendigen Daten waere falsch — dann keiner.
          <EmptyState title="Saldo nicht geladen" text="Prüf deine Verbindung." action={{ label: 'Erneut laden', onClick: () => void reload() }} />
        ) : (
          <div className="space-y-5">
            <BalanceCard onSettle={() => setEntry({ type: 'settlement' })} />
            {empty ? (
              <EmptyState
                icon={<BalanceArrowsIcon size={44} />}
                title="Noch keine Einträge"
                action={{ label: 'Ausgabe hinzufügen', onClick: () => setEntry({ type: 'expense' }) }}
              />
            ) : (
              <History
                onOpen={(row, rect) =>
                  row.kind === 'expense'
                    ? setEntry({ type: 'expense', expense: row.data })
                    : setMenu({ row, rect })
                }
                onMenu={(row, rect) => setMenu({ row, rect })}
                onDelete={remove}
              />
            )}
          </div>
        )}
      </Page>

      {/* Ohne vollstaendige Daten kein Eintragen: der Ausgleich wuerde sonst aus
          einem halben Saldo vorbelegt. */}
      {!loading && !loadError && (
        <Fab label="Neue Ausgabe" onClick={() => setEntry({ type: 'expense' })} />
      )}

      <Menu anchor={menu?.rect ?? null} label="Eintrag" entries={entries} onClose={() => setMenu(null)} />
      <SheetHost open={entry !== null}>
        {entry && (
          <EntrySheet initialType={entry.type} expense={entry.expense} onClose={() => setEntry(null)} />
        )}
      </SheetHost>
    </div>
  )
}
