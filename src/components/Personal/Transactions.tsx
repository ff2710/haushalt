import { useMemo, useState } from 'react'
import { usePersonal } from '../../context/PersonalContext'
import { SkeletonBlock } from '../ui/Skeleton'
import { TransactionsIcon } from '../ui/Icon'
import { Group, Row, SwipeRow } from '../ui/List'
import AddButton from '../ui/AddButton'
import ActionSheet from '../ui/ActionSheet'
import EmptyState from '../ui/EmptyState'
import { deleteWithUndo } from '../../lib/deleteWithUndo'
import { plural } from '../../lib/format'
import { formatDate, formatMoney } from '../../lib/utils'
import TransactionSheet from './TransactionSheet'
import CsvImport from './CsvImport'
import type { PfTransaction } from '../../types'

export default function Transactions() {
  const {
    loading, txError, reload, transactions, categories, batches, undoImport, deleteTransaction,
  } = usePersonal()

  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<PfTransaction | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [askUndo, setAskUndo] = useState(false)

  const catName = useMemo(() => {
    const m = new Map(categories.map((c) => [c.id, c.name]))
    return (id: string | null) => (id ? m.get(id) ?? null : null)
  }, [categories])

  // Nach Datum gruppieren — ruhigeres Listenbild.
  const groups = useMemo(() => {
    const m = new Map<string, PfTransaction[]>()
    for (const t of transactions) {
      const arr = m.get(t.date)
      if (arr) arr.push(t)
      else m.set(t.date, [t])
    }
    return [...m.entries()]
  }, [transactions])

  const open = (transaction: PfTransaction | null) => {
    setEditing(transaction)
    setSheetOpen(true)
  }

  if (loading) {
    return (
      <div className="space-y-2" aria-label="Lädt">
        <SkeletonBlock className="h-14 w-full" />
        <SkeletonBlock className="h-14 w-full" />
        <SkeletonBlock className="h-14 w-full" />
      </div>
    )
  }

  const lastBatch = batches[0]
  const inBatch = lastBatch
    ? transactions.filter((t) => t.import_batch_id === lastBatch.id).length
    : 0

  return (
    <div className="space-y-5">
      {txError && (
        <EmptyState
          title="Nicht vollständig geladen"
          text="Hier fehlen Buchungen. Summen werden deshalb nirgends angezeigt."
          action={{ label: 'Erneut laden', onClick: () => void reload() }}
        />
      )}

      {!txError && transactions.length === 0 ? (
        <EmptyState
          icon={<TransactionsIcon size={44} />}
          title="Noch keine Buchungen"
          text="Buchen ist freiwillig. Was du erfasst, zählt automatisch gegen deinen Monatsplan."
          action={{ label: 'Buchung erfassen', onClick: () => open(null) }}
          secondary={{ label: 'CSV aus dem Banking importieren', onClick: () => setImportOpen(true) }}
        />
      ) : (
        <>
          <Group>
            <Row title="CSV importieren" titleClass="text-tint" chevron onClick={() => setImportOpen(true)} />
            {lastBatch && (
              <Row
                title="Letzten Import zurücknehmen"
                titleClass="text-tint"
                subtitle={`${lastBatch.filename} · ${formatDate(lastBatch.imported_at)}`}
                onClick={() => setAskUndo(true)}
              />
            )}
          </Group>

          <div className="flex items-center justify-between px-4">
            <h2 className="text-title3 font-semibold text-label">Buchungen</h2>
            <AddButton label="Buchung hinzufügen" onClick={() => open(null)} />
          </div>

          {groups.map(([date, list]) => (
            <Group key={date} header={formatDate(date)}>
              {list.map((t) => (
                <SwipeRow
                  key={t.id}
                  onDelete={() => deleteWithUndo(t.id, 'Buchung gelöscht', () => deleteTransaction(t.id))}
                >
                  <Row
                    title={t.description || 'Ohne Beschreibung'}
                    subtitle={
                      [catName(t.category_id) ?? 'Ohne Kategorie', t.source === 'csv' ? 'Import' : '']
                        .filter(Boolean)
                        .join(' · ')
                    }
                    value={`${t.type === 'income' ? '+' : '−'}${formatMoney(Number(t.amount))}`}
                    valueClass={t.type === 'income' ? 'font-semibold text-positive' : 'text-label'}
                    onClick={() => open(t)}
                  />
                </SwipeRow>
              ))}
            </Group>
          ))}
        </>
      )}

      <ActionSheet
        open={askUndo && !!lastBatch}
        title="Import zurücknehmen?"
        message={
          lastBatch
            ? `${plural(txError ? lastBatch.row_count : inBatch, 'Buchung', 'Buchungen')} aus „${lastBatch.filename}“ ${
                (txError ? lastBatch.row_count : inBatch) === 1 ? 'wird' : 'werden'
              } entfernt, auch nachträglich geänderte.`
            : undefined
        }
        onClose={() => setAskUndo(false)}
        actions={[{
          label: 'Import entfernen',
          destructive: true,
          onSelect: () => { if (lastBatch) void undoImport(lastBatch.id) },
        }]}
      />
      <TransactionSheet open={sheetOpen} onClose={() => setSheetOpen(false)} transaction={editing} />
      <CsvImport open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  )
}
