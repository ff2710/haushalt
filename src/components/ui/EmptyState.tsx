import type { ReactNode } from 'react'

interface Action { label: string; onClick: () => void }

/** Leer- und Fehlerzustand: Symbol, Titel, ein Satz, die passende Aktion. */
export default function EmptyState({
  icon, title, text, action, secondary,
}: {
  icon?: ReactNode
  title: string
  text?: string
  action?: Action
  secondary?: Action
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 text-label2" aria-hidden>{icon}</div>}
      <p className="text-title3 font-semibold text-label">{title}</p>
      {text && <p className="mt-1 max-w-xs text-subhead text-label2">{text}</p>}
      {action && (
        <button type="button" onClick={action.onClick} className="mt-5 min-h-[44px] rounded-full bg-tint px-5 text-body font-semibold text-on-tint active:opacity-80">
          {action.label}
        </button>
      )}
      {secondary && (
        <button type="button" onClick={secondary.onClick} className="mt-1 min-h-[44px] px-4 text-body text-tint">
          {secondary.label}
        </button>
      )}
    </div>
  )
}
