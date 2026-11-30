import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence, useIsPresent } from 'framer-motion'
import { useLayer } from '../../lib/layer'

export type MenuEntry =
  | { header: string }
  | 'separator'
  | {
      label: string
      icon?: ReactNode
      /** Gesetzt = Auswahleintrag mit Haken. */
      checked?: boolean
      destructive?: boolean
      disabled?: boolean
      onSelect: () => void
    }

interface Props {
  /** Rechteck des Ausloesers; null = geschlossen. */
  anchor: DOMRect | null
  entries: MenuEntry[]
  label: string
  onClose: () => void
}

const WIDTH = 256

/** Aufklappmenue am Ausloeser — fuer "…" und als Kontextmenue. */
export default function Menu({ anchor, ...rest }: Props) {
  return createPortal(
    <AnimatePresence>{anchor && <Body anchor={anchor} {...rest} />}</AnimatePresence>,
    document.body,
  )
}

function Body({ anchor, entries, label, onClose }: Props & { anchor: DOMRect }) {
  const ref = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const present = useIsPresent()
  const [height, setHeight] = useState(0)
  useLayer(ref, onClose, present)
  useLayoutEffect(() => setHeight(list.current?.offsetHeight ?? 0), [])

  const above = anchor.bottom + height + 16 > window.innerHeight && anchor.top > height
  const left = Math.max(12, Math.min(anchor.right - WIDTH, window.innerWidth - WIDTH - 12))

  return (
    <div ref={ref} className="fixed inset-0 z-[120]">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 touch-none bg-black/20"
      />
      <motion.div
        ref={list}
        role="menu"
        aria-label={label}
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.16 }}
        className="sheet-surface absolute max-h-[75dvh] overflow-y-auto rounded-2xl bg-surface py-1 shadow-float"
        style={{
          width: WIDTH,
          left,
          transformOrigin: above ? 'bottom right' : 'top right',
          ...(above
            ? { bottom: window.innerHeight - anchor.top + 6 }
            : { top: anchor.bottom + 6 }),
        }}
      >
        {entries.map((e, i) =>
          e === 'separator' ? (
            <div key={i} role="separator" className="my-1 h-px bg-sep" />
          ) : 'header' in e ? (
            <p key={i} className="px-4 pb-1 pt-2 text-caption text-label2">{e.header}</p>
          ) : (
            <button
              key={i}
              type="button"
              role={e.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={e.checked}
              disabled={e.disabled}
              data-layer-focus={i === 0 || undefined}
              onClick={() => {
                onClose()
                e.onSelect()
              }}
              className={`flex min-h-[44px] w-full items-center gap-2 px-3 text-left text-body active:bg-fill/15 disabled:opacity-40 ${
                e.destructive ? 'text-negative' : 'text-label'
              }`}
            >
              <span className="w-5 flex-none text-center text-tint" aria-hidden>
                {e.checked ? '✓' : ''}
              </span>
              <span className="min-w-0 flex-1">{e.label}</span>
              {e.icon}
            </button>
          ),
        )}
      </motion.div>
    </div>
  )
}
