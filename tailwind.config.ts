import type { Config } from 'tailwindcss'

// Alle Farben sind semantisch und liegen als CSS-Variablen in src/index.css —
// dort einmal fuer Hell, einmal fuer Dunkel. Komponenten kennen nur die Rolle
// ("label2", "surface"), nie einen festen Farbwert.
const token = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`

// Textstile in rem, an die iOS-Stile angelehnt. Die Wurzelgroesse folgt am
// iPhone der Systemeinstellung (Dynamic Type, siehe index.css). 1rem = Body.
const text = (rem: number, line: number): [string, { lineHeight: string }] => [
  `${rem}rem`,
  { lineHeight: String(line) },
]

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: token('bg'),
        surface: token('surface'),
        fill: token('fill'),
        label: token('label'),
        label2: token('label2'),
        label3: token('label3'),
        sep: token('sep'),
        tint: token('tint'),
        'on-tint': token('on-tint'),
        positive: token('positive'),
        negative: token('negative'),
        warning: token('warning'),
        danger: token('danger'),
        toast: token('toast'),
        shared: token('shared'),
        personal: token('personal'),
      },
      fontSize: {
        caption2: text(0.647, 1.25),
        caption: text(0.706, 1.3),
        footnote: text(0.765, 1.35),
        subhead: text(0.882, 1.35),
        callout: text(0.941, 1.35),
        body: text(1, 1.3),
        title3: text(1.176, 1.25),
        title2: text(1.294, 1.25),
        title1: text(1.647, 1.2),
        large: text(2, 1.15),
        amount: text(2.47, 1.15),
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Text"',
          'Inter',
          'system-ui',
          'sans-serif',
        ],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(0,0,0,0.04), 0 4px 16px rgba(0,0,0,0.04)',
        float: '0 8px 32px rgba(0,0,0,0.22)',
      },
    },
  },
  plugins: [],
} satisfies Config
