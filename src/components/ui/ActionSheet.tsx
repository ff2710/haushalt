import { useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence, useIsPresent } from 'framer-motion'
import { useLayer } from '../../lib/layer'

export interface SheetAction {
  label: string
  destructive?: boolean
  disabled?: boolean
  onSelect: () => void
}

interface Props {
  open: boolean
  title: string
  /** Was genau passiert — bei Loeschungen die konkreten Folgen. */
  message?: string
  actions: SheetAction[]
  cancelLabel?: string
  onClose: () => void
}

/** Rueckfrage am unteren Rand, fuer Seltenes und Weitreichendes. */
export default function ActionSheet({ open, ...rest }: Props) {
  return createPortal(
    <AnimatePresence>{open && <Body {...rest} />}</AnimatePresence>,
    document.body,
  )
}

function Body({ title, message, actions, cancelLabel = 'Abbrechen', onClose }: Omit<Props, 'open'>) {
  const ref = useRef<HTMLDivElement>(null)
  const present = useIsPresent()
  const titleId = useId()
  useLayer(ref, onClose, present)

  const btn =
    'flex min-h-[3.2rem] w-full items-center justify-center px-4 text-center text-body disabled:opacity-40'

  return (
    <div ref={ref} className="frame z-[150] flex items-end justify-center">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="frame-backdrop"
      />
      <motion.div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '110%' }}
        transition={{ type: 'spring', stiffness: 420, damping: 40 }}
        className="sheet-surface relative flex max-h-full w-full max-w-md flex-col px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)]"
      >
        <div data-scroll className="min-h-0 overflow-y-auto rounded-2xl bg-surface">
          <div className="px-4 py-3 text-center">
            <p id={titleId} className="text-footnote font-semibold text-label2">{title}</p>
            {message && <p className="mt-1 text-footnote text-label2">{message}</p>}
          </div>
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              disabled={a.disabled}
              onClick={() => {
                onClose()
                a.onSelect()
              }}
              className={`${btn} border-t border-sep active:bg-fill/15 ${a.destructive ? 'text-negative' : 'text-tint'}`}
            >
              {a.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          data-layer-focus
          onClick={onClose}
          className={`${btn} mt-2 flex-none rounded-2xl bg-surface font-semibold text-tint active:bg-fill/15`}
        >
          {cancelLabel}
        </button>
      </motion.div>
    </div>
  )
}
