import type { ComponentType } from 'react'
import { useOpenSettings } from '../../lib/settingsAccess'
import Page from '../ui/Page'
import SettingsButton from '../ui/SettingsButton'
import { Group, Row } from '../ui/List'
import { CalendarIcon, ChartIcon, GearIcon, TransactionsIcon, WalletIcon } from '../ui/Icon'
import Analysis from './Analysis'
import Transactions from './Transactions'
import Planning from './Planning'
import Accounts from './Accounts'

// "Mehr": alles Private, das man bei Bedarf aufruft.

const PAGES = [
  { id: 'transactions', title: 'Umsätze',  Icon: TransactionsIcon, Content: Transactions },
  { id: 'analysis',     title: 'Analyse',  Icon: ChartIcon,        Content: Analysis },
  { id: 'planning',     title: 'Planung',  Icon: CalendarIcon,     Content: Planning },
  { id: 'accounts',     title: 'Konten',   Icon: WalletIcon,       Content: Accounts },
] as const satisfies readonly { id: string; title: string; Icon: ComponentType<{ size?: number }>; Content: ComponentType }[]

export type MorePage = (typeof PAGES)[number]['id'] | null

export default function PersonalMore({
  page, onNavigate,
}: {
  page: MorePage
  onNavigate: (page: MorePage) => void
}) {
  const openSettings = useOpenSettings()
  const current = PAGES.find((p) => p.id === page)

  if (current) {
    const { Content } = current
    return (
      <Page key={current.id} title={current.title} subtitle="Nur für dich" back={{ label: 'Mehr', onClick: () => onNavigate(null) }}>
        <Content />
      </Page>
    )
  }

  const icon = (Icon: ComponentType<{ size?: number }>) => (
    <span className="flex w-7 flex-none justify-center text-tint" aria-hidden>
      <Icon size={22} />
    </span>
  )

  return (
    <Page title="Mehr" subtitle="Nur für dich" actions={<SettingsButton />}>
      <div className="space-y-6">
        <Group>
          {PAGES.map((p) => (
            <Row key={p.id} leading={icon(p.Icon)} title={p.title} chevron onClick={() => onNavigate(p.id)} />
          ))}
        </Group>
        <Group>
          <Row leading={icon(GearIcon)} title="Einstellungen" chevron onClick={openSettings} />
        </Group>
      </div>
    </Page>
  )
}
