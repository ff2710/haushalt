import { useMemo, useState } from 'react'
import { usePersonal } from '../../context/PersonalContext'
import { SkeletonBlock } from '../ui/Skeleton'
import { ChevronRightIcon } from '../ui/Icon'
import AddButton from '../ui/AddButton'
import { formatMoney } from '../../lib/utils'
import { accountBalances } from '../../lib/balances'
import AccountSheet, { ACCOUNT_TYPES } from './AccountSheet'
import type { PfAccount } from '../../types'

const typeLabel = (t: string) => ACCOUNT_TYPES.find((x) => x.id === t)?.label ?? t

export default function Accounts() {
  const { loading, accounts, transactions, cashLocations, txError } = usePersonal()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<PfAccount | null>(null)

  const balances = useMemo(
    () => accountBalances(accounts, transactions, cashLocations),
    [accounts, transactions, cashLocations],
  )

  const openNew = () => {
    setEditing(null)
    setSheetOpen(true)
  }

  const openEdit = (acc: PfAccount) => {
    setEditing(acc)
    setSheetOpen(true)
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl space-y-2">
        <SkeletonBlock className="h-16 w-full rounded-2xl" />
        <SkeletonBlock className="h-16 w-full rounded-2xl" />
        <SkeletonBlock className="h-16 w-full rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl">
      {accounts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-sep bg-surface p-8 text-center">
          <p className="text-body font-medium text-label">Noch keine Konten</p>
          <p className="mt-1 text-footnote leading-snug text-label2">
            Lege dein erstes Konto an — z. B. dein Girokonto.
          </p>
          <button
            onClick={openNew}
            className="mt-4 rounded-2xl bg-tint px-5 py-2.5 text-subhead font-semibold text-on-tint transition-opacity duration-150 active:opacity-80"
          >
            Konto anlegen
          </button>
        </div>
      ) : (
        <>
          <div className="mb-1.5 flex items-center justify-between gap-3 px-1">
            <p className="text-caption2 font-semibold uppercase tracking-[0.07em] text-label2">
              Konten
            </p>
            <AddButton onClick={openNew} label="Konto hinzufügen" />
          </div>
          <ul className="space-y-2">
            {accounts.map((acc) => (
              <li key={acc.id}>
                <button
                  onClick={() => openEdit(acc)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-surface p-4 text-left shadow-soft transition-transform duration-150 active:scale-[0.99]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-body font-medium text-label">{acc.name}</p>
                      {acc.is_hub && (
                        <span className="shrink-0 rounded-md bg-tint/10 px-1.5 py-0.5 text-caption2 font-semibold uppercase tracking-wide text-tint">
                          Hub
                        </span>
                      )}
                      {acc.is_shared_ref && (
                        <span className="shrink-0 rounded-md bg-fill/10 px-1.5 py-0.5 text-caption2 font-semibold uppercase tracking-wide text-label2">
                          Gemeinsam
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-caption text-label2">
                      {typeLabel(acc.type)}
                      {acc.type === 'bar' &&
                        (() => {
                          const n = cashLocations.filter((l) => l.account_id === acc.id).length
                          return n > 0 ? ` · ${n} ${n === 1 ? 'Ort' : 'Orte'}` : ' · selbst gezählt'
                        })()}
                    </p>
                  </div>
                  <p className="shrink-0 text-body font-semibold tabular-nums text-label">
                    {txError && acc.type !== 'bar' ? '–' : formatMoney(balances.get(acc.id) ?? 0)}
                  </p>
                  <ChevronRightIcon size={16} className="shrink-0 text-label3" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <AccountSheet open={sheetOpen} onClose={() => setSheetOpen(false)} account={editing} />
    </div>
  )
}
