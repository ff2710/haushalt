// Gruppierte Liste: Ueberschrift, Karte mit Zeilen, Fussnote.

import {
  useRef, useState, type ReactNode, type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { motion, useMotionValue, useTransform, animate, type PanInfo } from 'framer-motion'
import { ChevronRightIcon } from './Icon'

export function Group({
  header, action, footer, children, className = '',
}: {
  header?: ReactNode
  /** Rechts neben der Ueberschrift, z. B. der kleine Plus-Knopf. */
  action?: ReactNode
  footer?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={className}>
      {(header || action) && (
        <div className="mb-1.5 flex min-h-[1.75rem] items-end justify-between gap-3 px-4">
          <h3 className="text-footnote text-label2">{header}</h3>
          {action}
        </div>
      )}
      <div className="divide-y divide-sep overflow-hidden rounded-xl bg-surface">{children}</div>
      {footer && <p className="mt-1.5 px-4 text-footnote text-label2">{footer}</p>}
    </section>
  )
}

interface RowProps {
  onClick?: (e: ReactMouseEvent<HTMLButtonElement>) => void
  leading?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  value?: ReactNode
  valueClass?: string
  chevron?: boolean
  titleClass?: string
}

export function Row({
  onClick, leading, title, subtitle, value, valueClass = 'text-label2', chevron, titleClass = 'text-label',
}: RowProps) {
  const content = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className={`block break-words text-body ${titleClass}`}>{title}</span>
        {subtitle && <span className="mt-0.5 block text-footnote text-label2">{subtitle}</span>}
      </span>
      {value !== undefined && (
        <span className={`flex-none text-right text-body tabular-nums ${valueClass}`}>{value}</span>
      )}
      {chevron && <ChevronRightIcon size={16} className="-mr-1 flex-none text-label3" />}
    </>
  )
  const cls = 'flex min-h-[2.75rem] w-full items-center gap-3 px-4 py-2.5 text-left'
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} active:bg-fill/15`}>
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  )
}

const ACTION_W = 88
const LONG_PRESS_MS = 450

/**
 * Zeile mit Wisch nach links zum Loeschen und optionalem Long-Press.
 *
 * Beides sind Abkuerzungen: was hier geht, muss auch ueber einen sichtbaren
 * Weg gehen (Antippen oeffnet die Zeile, dort steht "Loeschen").
 */
export function SwipeRow({
  onDelete, onLongPress, onSecondaryClick, onTap, children, disabled = false, deleteLabel = 'Löschen',
}: {
  onDelete: () => void
  onLongPress?: (rect: DOMRect) => void
  /** Rechtsklick am Rechner. Ohne Angabe gilt `onLongPress`. */
  onSecondaryClick?: (rect: DOMRect) => void
  onTap?: () => void
  children: ReactNode
  disabled?: boolean
  deleteLabel?: string
}) {
  const x = useMotionValue(0)
  // Nur beim Wischen sichtbar — sonst blitzt am Zeilenrand Rot durch.
  const reveal = useTransform(x, (v) => (v < -1 ? 'visible' : 'hidden'))
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  /** War die Zeile irgendwann waehrend dieser Geste gesperrt (wird gerade
   *  verschoben), darf das Loslassen nie loeschen. */
  const blocked = useRef(false)
  if (disabled) blocked.current = true
  /** Liegt gerade ein Finger auf der Zeile? */
  const touching = useRef(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  /** Nach Wischen oder Long-Press darf der folgende Klick nichts oeffnen. */
  const swallow = useRef(false)

  const settle = (to: number) => {
    setOpen(to !== 0)
    void animate(x, to, { type: 'spring', stiffness: 500, damping: 45 })
  }
  const clear = () => clearTimeout(timer.current)

  const down = (e: ReactPointerEvent) => {
    swallow.current = false
    blocked.current = disabled
    touching.current = e.pointerType === 'touch'
    if (e.button !== 0) return
    start.current = { x: e.clientX, y: e.clientY }
    clear()
    if (onLongPress) {
      timer.current = setTimeout(() => {
        swallow.current = true
        if (box.current) onLongPress(box.current.getBoundingClientRect())
      }, LONG_PRESS_MS)
    }
  }
  const move = (e: ReactPointerEvent) => {
    const s = start.current
    if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) clear()
  }

  return (
    <div ref={box} className="relative overflow-hidden">
      <motion.div className="absolute inset-y-0 right-0 flex bg-danger" style={{ width: ACTION_W, visibility: reveal }}>
        <button
          type="button"
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          onClick={() => {
            settle(0)
            onDelete()
          }}
          className="w-full text-subhead font-semibold text-white"
        >
          {deleteLabel}
        </button>
      </motion.div>
      <motion.div
        style={{ x, touchAction: 'pan-y' }}
        drag={disabled ? false : 'x'}
        dragDirectionLock
        dragConstraints={{ left: -ACTION_W, right: 0 }}
        dragElastic={{ left: 0.6, right: 0 }}
        dragMomentum={false}
        onDragStart={() => {
          clear()
          swallow.current = true
        }}
        onDragEnd={(_: unknown, info: PanInfo) => {
          // Wird die Zeile gerade verschoben, darf ein schraeger Zug nie loeschen.
          if (disabled || blocked.current) {
            settle(0)
            return
          }
          const width = box.current?.offsetWidth ?? 360
          if (info.offset.x < -width * 0.6) {
            settle(0)
            onDelete()
          } else settle(x.get() < -ACTION_W / 2 ? -ACTION_W : 0)
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => {
          touching.current = false
          clear()
        }}
        onPointerLeave={clear}
        onPointerCancel={clear}
        onContextMenu={(e) => {
          e.preventDefault()
          // Langes Druecken meldet sich auf manchen Handys auch so. Rechtsklick
          // und Menuetaste kommen ohne aufliegenden Finger.
          const open = touching.current ? onLongPress : (onSecondaryClick ?? onLongPress)
          if (open && !disabled && !swallow.current && box.current) {
            clear()
            open(box.current.getBoundingClientRect())
          }
        }}
        onClickCapture={(e) => {
          if (swallow.current || open) {
            e.preventDefault()
            e.stopPropagation()
            if (!swallow.current) settle(0)
            swallow.current = false
          }
        }}
        onClick={onTap}
        className="relative bg-surface"
      >
        {children}
      </motion.div>
    </div>
  )
}
