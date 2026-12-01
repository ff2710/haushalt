import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { useAuth } from './context/AuthContext'
import { AppProvider } from './context/AppContext'
import { PersonalProvider } from './context/PersonalContext'
import { PlanProvider } from './context/PlanContext'
import Login from './components/Auth/Login'
import Onboarding from './components/Auth/Onboarding'
import ResetPassword from './components/Auth/ResetPassword'
import Spinner from './components/ui/Spinner'
import ToastHost from './components/ui/ToastHost'
import OfflineBanner from './components/ui/OfflineBanner'
import ShoppingList from './components/ShoppingList/ShoppingList'
import Finance from './components/Finance/Finance'
import Settings from './components/Settings/Settings'
import PlanHome from './components/Plan/PlanHome'
import PersonalMore, { type MorePage } from './components/Personal/PersonalMore'
import { SheetHost } from './components/ui/Sheet'
import WhatsNew from './components/Notice/WhatsNew'
import { SettingsAccess } from './lib/settingsAccess'
import { oneOf, useStored } from './lib/useStored'
import {
  BasketIcon, BalanceArrowsIcon, WalletIcon, DashboardIcon,
} from './components/ui/Icon'

// Eine einzige Tab-Leiste. Die ersten beiden Tabs sind gemeinsam, die letzten
// beiden privat — erkennbar an der Aktionsfarbe (Violett bzw. Gruen) und am
// Zusatz "Nur für dich" auf den privaten Seiten.
//
// Privat ist bewusst zweigeteilt: "Finanzen" ist der Startbildschirm (dort
// zieht spaeter der Monatsplan ein), alles Weitere liegt unter "Mehr".

type Tab = 'shopping' | 'split' | 'finance' | 'more'

interface TabDef {
  id: Tab
  label: string
  area: 'shared' | 'personal'
  Icon: ComponentType<{ size?: number }>
}

const TABS: TabDef[] = [
  { id: 'shopping', label: 'Einkauf',  area: 'shared',   Icon: BasketIcon },
  { id: 'split',    label: 'Split',    area: 'shared',   Icon: BalanceArrowsIcon },
  { id: 'finance',  label: 'Finanzen', area: 'personal', Icon: WalletIcon },
  { id: 'more',     label: 'Mehr',     area: 'personal', Icon: DashboardIcon },
]

function Shell() {
  const [tab, setTab] = useStored<Tab>('app.tab', 'shopping', oneOf('shopping', 'split', 'finance', 'more'))
  // Besuchte Tabs bleiben bestehen: Scrollposition, Zeitraum und offene
  // Unterseiten ueberleben den Wechsel.
  const [visited, setVisited] = useState<Tab[]>([tab])
  const [morePage, setMorePage] = useState<MorePage>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const openSettings = useCallback(() => setSettingsOpen(true), [])

  const area = TABS.find((t) => t.id === tab)?.area ?? 'shared'
  useEffect(() => {
    document.documentElement.dataset.area = area
  }, [area])

  const select = (next: Tab) => {
    if (next === tab) {
      // Zweiter Tipp: zur Wurzel bzw. an den Anfang.
      if (next === 'more' && morePage) setMorePage(null)
      else document.querySelector(`[data-tab="${next}"] .overflow-y-auto`)?.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (!visited.includes(next)) setVisited([...visited, next])
    setTab(next)
  }

  const pages: Record<Tab, ReactNode> = {
    shopping: <ShoppingList />,
    split: <Finance />,
    finance: <PlanHome />,
    more: <PersonalMore page={morePage} onNavigate={setMorePage} />,
  }

  return (
    <SettingsAccess.Provider value={openSettings}>
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-bg">
        <OfflineBanner />
        <main className="relative min-h-0 flex-1">
          {TABS.filter((t) => visited.includes(t.id)).map((t) => (
            <div key={t.id} data-tab={t.id} className="absolute inset-0" hidden={tab !== t.id}>
              {pages[t.id]}
            </div>
          ))}
        </main>

        <nav aria-label="Hauptnavigation" className="flex-none border-t border-sep bg-surface pb-safe">
          <div className="mx-auto flex max-w-2xl">
            {TABS.map(({ id, label, Icon }) => {
              const active = tab === id
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => select(id)}
                  className={`flex min-h-[var(--tabbar-h)] flex-1 flex-col items-center justify-center gap-0.5 active:opacity-60 ${
                    active ? 'text-tint' : 'text-label2'
                  }`}
                >
                  <Icon size={24} />
                  <span className="text-caption2 font-medium">{label}</span>
                </button>
              )
            })}
          </div>
        </nav>

        <SheetHost open={settingsOpen}>
          <Settings onClose={() => setSettingsOpen(false)} />
        </SheetHost>

        <WhatsNew />
      </div>
    </SettingsAccess.Provider>
  )
}

export default function App() {
  const { session, profile, loading, recovery } = useAuth()

  let screen: ReactNode
  if (loading) {
    screen = (
      <div className="flex min-h-[100dvh] items-center justify-center bg-bg">
        <Spinner />
      </div>
    )
  } else if (!session) screen = <Login />
  // Ueber den Reset-Link hereingekommen: erst neues Passwort setzen.
  else if (recovery) screen = <ResetPassword />
  else {
    screen = (
      <AppProvider>
        <PersonalProvider>
          <PlanProvider>{!profile ? <Onboarding /> : <Shell />}</PlanProvider>
        </PersonalProvider>
      </AppProvider>
    )
  }

  return (
    <>
      {screen}
      <ToastHost />
    </>
  )
}
