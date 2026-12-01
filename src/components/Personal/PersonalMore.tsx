import type { ComponentType } from 'react'
import { useOpenSettings } from '../../lib/settingsAccess'
import { usePersonal } from '../../context/PersonalContext'
import Page from '../ui/Page'
import SettingsButton from '../ui/SettingsButton'
import { Group, Row } from '../ui/List'
import { SkeletonBlock } from '../ui/Skeleton'
import {
  BalanceArrowsIcon, CalendarIcon, ChartIcon, DashboardIcon, GearIcon, MoneyFlyIcon, SwapIcon,
  QuestionIcon, TagIcon, TransactionsIcon, WalletIcon,
} from '../ui/Icon'
import Guide from '../Help/Guide'
import HelpButton from '../Help/HelpButton'
import type { HelpId } from '../../content/help'
import Analysis from './Analysis'
import Transactions from './Transactions'
import Accounts from './Accounts'
import PlanningPots from './PlanningPots'
import PlanningDebts from './PlanningDebts'
import PlanningBudget from './PlanningBudget'
import PlanningCascade from './PlanningCascade'
import PlanningCategories from './PlanningCategories'
import PlanningGoals from './PlanningGoals'

// "Mehr": alles Private, das man bei Bedarf aufruft. Jede Seite ist von hier
// einen Tipp entfernt — keine Unter-Navigation darunter.

interface PageDef {
  id: string
  title: string
  Icon: ComponentType<{ size?: number }>
  Content: ComponentType
  /** Fragezeichen oben rechts auf der Unterseite. */
  help?: HelpId
}

const SECTIONS = [
  {
    header: 'Tracking (freiwillig)',
    pages: [
      { id: 'transactions', title: 'Buchungen', Icon: TransactionsIcon, help: 'buchungen', Content: Transactions },
      { id: 'analysis', title: 'Analyse', Icon: ChartIcon, help: 'analyse', Content: Analysis },
    ],
  },
  {
    header: 'Vermögen',
    pages: [
      { id: 'accounts', title: 'Konten', Icon: WalletIcon, help: 'konten', Content: Accounts },
      { id: 'pots', title: 'Spartöpfe', Icon: MoneyFlyIcon, help: 'spartoepfe', Content: PlanningPots },
      { id: 'debts', title: 'Schulden', Icon: BalanceArrowsIcon, help: 'schulden', Content: PlanningDebts },
    ],
  },
  {
    header: 'Hinter dem Plan',
    pages: [
      { id: 'templates', title: 'Einnahmen & Fixkosten', Icon: CalendarIcon, help: 'vorlagen', Content: PlanningBudget },
      { id: 'distribution', title: 'Verteilung der Sparsumme', Icon: SwapIcon, help: 'verteilung', Content: PlanningCascade },
      { id: 'categories', title: 'Kategorien & Budgets', Icon: TagIcon, help: 'kategorien', Content: PlanningCategories },
      { id: 'goals', title: 'Ziele 50/30/20', Icon: DashboardIcon, help: 'ziele', Content: PlanningGoals },
    ],
  },
  {
    header: 'Hilfe',
    pages: [{ id: 'guide', title: 'Anleitung & Fragen', Icon: QuestionIcon, Content: Guide }],
  },
] as const satisfies readonly { header: string; pages: readonly PageDef[] }[]

export type MorePage = (typeof SECTIONS)[number]['pages'][number]['id'] | null

const PAGES: readonly PageDef[] = SECTIONS.flatMap((s) => [...s.pages])

export default function PersonalMore({
  page, onNavigate,
}: {
  page: MorePage
  onNavigate: (page: MorePage) => void
}) {
  const openSettings = useOpenSettings()
  const { loading } = usePersonal()
  const current = PAGES.find((p) => p.id === page)

  if (current) {
    const { Content } = current
    return (
      <Page
        key={current.id}
        title={current.title}
        subtitle="Nur für dich"
        back={{ label: 'Mehr', onClick: () => onNavigate(null) }}
        actions={current.help && <HelpButton topic={current.help} className="h-11 w-11" />}
      >
        {loading ? (
          <div className="space-y-3" aria-label="Lädt">
            <SkeletonBlock className="h-40 w-full" />
            <SkeletonBlock className="h-24 w-full" />
          </div>
        ) : (
          <Content />
        )}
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
        {SECTIONS.map((section) => (
          <Group key={section.header} header={section.header}>
            {section.pages.map((p: PageDef) => (
              <Row
                key={p.id}
                leading={icon(p.Icon)}
                title={p.title}
                chevron
                onClick={() => onNavigate(p.id as MorePage)}
              />
            ))}
          </Group>
        ))}
        <Group>
          <Row leading={icon(GearIcon)} title="Einstellungen" chevron onClick={openSettings} />
        </Group>
      </div>
    </Page>
  )
}
