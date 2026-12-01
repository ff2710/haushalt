// Cleane, dezente Line-Icons (SF-Symbols-/Lucide-Stil) – currentColor.
import type { ReactNode } from 'react'

export interface IconProps {
  size?:        number
  strokeWidth?: number
  className?:   string
}

function IconBase({
  size = 24,
  strokeWidth = 1.75,
  className,
  children,
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  )
}

export function MoneyFlyIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      {/* Schein-Rahmen */}
      <rect x="1.5" y="5" width="21" height="14" rx="2" />
      {/* Ecken-Ornamente */}
      <path d="M3,8 A3,3 0 0 1 6,5.5" />
      <path d="M21,8 A3,3 0 0 0 18,5.5" />
      <path d="M3,16 A3,3 0 0 0 6,18.5" />
      <path d="M21,16 A3,3 0 0 1 18,18.5" />
      {/* €-Zeichen */}
      <path d="M16.5,7.8 A5,5 0 1 0 16.5,16.2" />
      <line x1="5" y1="10.5" x2="13" y2="10.5" />
      <line x1="5" y1="13.5" x2="13" y2="13.5" />
    </IconBase>
  )
}

export function BasketIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <path d="M6 8h12l-1.2 10.2A2 2 0 0 1 14.8 20H9.2a2 2 0 0 1-2-1.8L6 8Z" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
      <path d="M9.5 11.5v5M14.5 11.5v5" />
    </IconBase>
  )
}

/** Gleichgewichtspfeil ⇌ – Tab „Split" im Gemeinsam-Bereich.
 *  Loest das fruehere EuroIcon ab: dort geht es nicht um Geld an sich, sondern
 *  darum, dass zwischen zweien hin und her ausgeglichen wird.
 *
 *  Jeder Pfeil traegt bewusst nur eine halbe Spitze (Harpune, wie beim
 *  chemischen Gleichgewichtspfeil) — das unterscheidet ihn vom SwapIcon
 *  weiter oben, das volle Spitzen hat. */
export function BalanceArrowsIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      {/* Oben: zeigt nach rechts, Widerhaken nach oben */}
      <path d="M4.5 9.5h15" />
      <path d="M19.5 9.5 16.5 7.3" />
      {/* Unten: zeigt nach links, Widerhaken nach unten */}
      <path d="M4.5 14.5h15" />
      <path d="M4.5 14.5 7.5 16.7" />
    </IconBase>
  )
}

export function GearIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </IconBase>
  )
}

export function HouseIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <path d="M4 10.5 12 4l8 6.5" />
      <path d="M6 9.5V19a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9.5" />
    </IconBase>
  )
}

export function HeartIcon(p: IconProps) {
  return (
    <svg
      width={p.size ?? 24}
      height={p.size ?? 24}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={p.className}
    >
      <path d="M12 20s-6.5-4.35-9-8.27C1.3 8.9 2.6 5.5 5.8 5.5c1.9 0 3.2 1.1 4.2 2.5 1-1.4 2.3-2.5 4.2-2.5 3.2 0 4.5 3.4 2.8 6.23C18.5 15.65 12 20 12 20Z" />
    </svg>
  )
}

export function SwapIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <path d="M7 8h11M7 8l3-3M7 8l3 3" />
      <path d="M17 16H6m11 0-3-3m3 3-3 3" />
    </IconBase>
  )
}

export function PlusIcon(p: IconProps) {
  return (
    <IconBase strokeWidth={2.25} {...p}>
      <path d="M12 5v14M5 12h14" />
    </IconBase>
  )
}

export function PencilIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <path d="M16.4 4.6a2 2 0 0 1 2.83 2.83L8 18.66l-3.5 1 1-3.5L16.4 4.6Z" />
      <path d="M14.5 6.5l3 3" />
    </IconBase>
  )
}

export function TrashIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <path d="M4 7h16" />
      <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
      <path d="M6.5 7l.8 11a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9L17.5 7" />
      <path d="M10 11v5.5M14 11v5.5" />
    </IconBase>
  )
}

export function MinusCircleIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12h7" />
    </IconBase>
  )
}

export function ChevronRightIcon(p: IconProps) {
  return (
    <IconBase strokeWidth={2.25} {...p}>
      <polyline points="9 6 15 12 9 18" />
    </IconBase>
  )
}

export function StoreIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </IconBase>
  )
}

export function TagIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
      <line x1="7" y1="7" x2="7.01" y2="7" />
    </IconBase>
  )
}

export function CameraIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </IconBase>
  )
}

export function GripIcon(p: IconProps) {
  return (
    <svg
      width={p.size ?? 10}
      height={p.size ?? 16}
      viewBox="0 0 10 16"
      fill="currentColor"
      className={p.className}
    >
      <circle cx="3" cy="2.5"  r="1.4" />
      <circle cx="7" cy="2.5"  r="1.4" />
      <circle cx="3" cy="8"    r="1.4" />
      <circle cx="7" cy="8"    r="1.4" />
      <circle cx="3" cy="13.5" r="1.4" />
      <circle cx="7" cy="13.5" r="1.4" />
    </svg>
  )
}

export function CalendarIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <rect x="3" y="4" width="18" height="17" rx="2.5" />
      <path d="M3 9.5h18" />
      <path d="M8 2v4M16 2v4" />
    </IconBase>
  )
}

export function NameSortIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <path d="M3 19L8.5 5l5.5 14" />
      <path d="M5.5 13.5h6" />
      <path d="M19 8v11" />
      <polyline points="16.5,16 19,19 21.5,16" />
    </IconBase>
  )
}

export function GroupingIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <line x1="3" y1="4.5" x2="21" y2="4.5" />
      <line x1="7" y1="9.5" x2="21" y2="9.5" />
      <line x1="7" y1="13.5" x2="16" y2="13.5" />
      <line x1="3" y1="18" x2="21" y2="18" />
      <line x1="7" y1="22" x2="20" y2="22" />
    </IconBase>
  )
}

export function SortingIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <line x1="8" y1="19" x2="8" y2="5" />
      <polyline points="5,9 8,5 11,9" />
      <line x1="16" y1="5" x2="16" y2="19" />
      <polyline points="13,15 16,19 19,15" />
    </IconBase>
  )
}

export function PersonIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      {/* Kopf + Schulter (Bust) – Persönlich-Bereich */}
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 19.5c0-3.6 3.1-6 7-6s7 2.4 7 6" />
    </IconBase>
  )
}

export function EmbraceIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      {/* Zwei angelehnte Köpfe + angedeutete Umarmung – Gemeinsam-Bereich */}
      <circle cx="9" cy="8" r="2.8" />
      <circle cx="15" cy="8" r="2.8" />
      <path d="M3.5 19.8a5 5 0 0 1 10 0" />
      <path d="M10.5 19.8a5 5 0 0 1 10 0" />
      <path d="M8.2 13c2.4 1.7 5.2 1.7 7.6 0" />
    </IconBase>
  )
}

/** Schließen-Kreuz (Dialoge). */
export function CloseIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </IconBase>
  )
}

// ── Tabs des Persönlich-Bereichs ────────────────────────────────────────────
// Bewusst eigene Formen, die sich nicht mit den Gemeinsam-Icons (Korb, €)
// überschneiden — damit auf einen Blick klar ist, in welcher Welt man ist.

/** Übersicht: Kachel-Raster, wie man es von Dashboards kennt. Bewusst die
 *  einzige Form ohne Linienzug oder Rundung — dadurch auf einen Blick von
 *  Korb, Pfeilen, Liste, Kalender und Geldbörse zu unterscheiden. */
export function DashboardIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <rect x="3.5" y="3.5" width="7.5" height="8.5" rx="1.5" />
      <rect x="13" y="3.5" width="7.5" height="5" rx="1.5" />
      <rect x="13" y="11.5" width="7.5" height="9" rx="1.5" />
      <rect x="3.5" y="15" width="7.5" height="5.5" rx="1.5" />
    </IconBase>
  )
}

/** Analyse: Balkendiagramm mit Achse. */
export function ChartIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <path d="M4.25 4.5v15h15.5" />
      {/* Balken enden knapp über der Achse — mit runden Enden sitzen sie
          dadurch optisch genau darauf, statt zu schweben. */}
      <path d="M8.5 18.6V13.5" />
      <path d="M12.5 18.6V9.5" />
      <path d="M16.5 18.6V11.5" />
    </IconBase>
  )
}

/** Umsätze: Liste mit Auf-/Ab-Pfeilen (rein und raus). */
export function TransactionsIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      {/* Pfeil hoch (Einnahme) */}
      <path d="M5 10.5V5.25" />
      <polyline points="3.2,7 5,5.25 6.8,7" />
      {/* Pfeil runter (Ausgabe) */}
      <path d="M5 13.5v5.25" />
      <polyline points="3.2,17 5,18.75 6.8,17" />
      {/* Zeilen */}
      <path d="M10.5 7h9.5" />
      <path d="M10.5 12h9.5" />
      <path d="M10.5 17h9.5" />
    </IconBase>
  )
}

/** Konten: Geldbörse mit seitlichem Kartenfach.
 *  Bewusst NICHT als schlichtes Rechteck — das wäre vom Geldschein-Icon
 *  (MoneyFlyIcon, steckt in jeder Umsatzzeile) kaum zu unterscheiden. */
export function WalletIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <path d="M19.5 9V7a2 2 0 0 0-2-2H5.75A1.75 1.75 0 0 0 4 6.75v10.5A2.75 2.75 0 0 0 6.75 20H17.5a2 2 0 0 0 2-2v-2" />
      <path d="M20.75 11h-3.5a1.75 1.75 0 0 0 0 3.5h3.5a.75.75 0 0 0 .75-.75v-2a.75.75 0 0 0-.75-.75Z" />
    </IconBase>
  )
}

/** "Weitere Optionen": drei Punkte im Kreis. */
export function MoreIcon(p: IconProps) {
  return (
    <IconBase {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M7.9 12h.01M12 12h.01M16.1 12h.01" strokeWidth={2.4} />
    </IconBase>
  )
}

export function QuestionIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.4 9.4a2.7 2.7 0 0 1 5.2 1c0 1.8-2.6 2.2-2.6 3.9" />
      <path d="M12 17.2h.01" />
    </IconBase>
  )
}
