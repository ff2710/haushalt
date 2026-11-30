import { useMemo, useState } from 'react'
import { usePersonal } from '../../context/PersonalContext'
import { SkeletonBlock } from '../ui/Skeleton'
import { WalletIcon } from '../ui/Icon'
import { Group, Row } from '../ui/List'
import EmptyState from '../ui/EmptyState'
import { plural } from '../../lib/format'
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
      <div className="space-y-2" aria-label="Lädt">
        <SkeletonBlock className="h-16 w-full" />
        <SkeletonBlock className="h-16 w-full" />
        <SkeletonBlock className="h-16 w-full" />
      </div>
    )
  }

  return (
    <>
      {accounts.length === 0 ? (
        <EmptyState
          icon={<WalletIcon size={44} />}
          title="Noch keine Konten"
          text="Mit deinem Girokonto fragt der Kontostand-Check gleich danach."
          action={{ label: 'Konto anlegen', onClick: openNew }}
        />
      ) : (
        <Group
          header="Konten"
          action={<AddButton onClick={openNew} label="Konto hinzufügen" />}
          footer={txError ? 'Die Buchungen sind nicht vollständig geladen, deshalb fehlen Salden.' : undefined}
        >
          {accounts.map((acc) => {
            const places = cashLocations.filter((l) => l.account_id === acc.id).length
            return (
              <Row
                key={acc.id}
                title={acc.name}
                subtitle={[
                  typeLabel(acc.type),
                  acc.type === 'bar' ? (places > 0 ? plural(places, 'Ort', 'Orte') : 'selbst gezählt') : '',
                  acc.is_hub ? 'Hauptkonto' : '',
                  acc.is_shared_ref ? 'Gemeinschaftskonto' : '',
                ].filter(Boolean).join(' · ')}
                value={txError && acc.type !== 'bar' ? '–' : formatMoney(balances.get(acc.id) ?? 0)}
                valueClass="font-semibold text-label"
                chevron
                onClick={() => openEdit(acc)}
              />
            )
          })}
        </Group>
      )}

      <AccountSheet open={sheetOpen} onClose={() => setSheetOpen(false)} account={editing} />
    </>
  )
}
