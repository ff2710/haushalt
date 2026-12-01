// Darstellung: Automatisch (wie das Geraet), Hell oder Dunkel. Die Wahl gilt je
// Geraet, wie in den iPhone-Einstellungen. index.html wendet dieselbe Regel
// schon vor dem ersten Zeichnen an.

export type ThemeChoice = 'auto' | 'light' | 'dark'

export const THEME_KEY = 'app.darstellung'

export const isThemeChoice = (v: unknown): v is ThemeChoice =>
  v === 'auto' || v === 'light' || v === 'dark'

export const resolveTheme = (choice: ThemeChoice, deviceIsDark: boolean): 'light' | 'dark' =>
  choice === 'auto' ? (deviceIsDark ? 'dark' : 'light') : choice

function read(): ThemeChoice {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(THEME_KEY) ?? 'null')
    return isThemeChoice(v) ? v : 'auto'
  } catch {
    return 'auto' // z. B. Safari im privaten Modus
  }
}

let choice: ThemeChoice = typeof window === 'undefined' ? 'auto' : read()
const listeners = new Set<() => void>()
const device = () => window.matchMedia('(prefers-color-scheme: dark)')

function apply() {
  const theme = resolveTheme(choice, device().matches)
  document.documentElement.dataset.theme = theme
  // Farbe der Leiste drumherum (Safari, Home-Bildschirm).
  document.querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'dark' ? '#000000' : '#F2F2F7')
}

export const theme = {
  get: () => choice,
  set(next: ThemeChoice) {
    choice = next
    try {
      localStorage.setItem(THEME_KEY, JSON.stringify(next))
    } catch {
      /* dann gilt die Wahl nur bis zum Neuladen */
    }
    apply()
    listeners.forEach((l) => l())
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  /** Einmal beim Start: anwenden und dem Geraet folgen. */
  start() {
    apply()
    device().addEventListener('change', apply)
  },
}
