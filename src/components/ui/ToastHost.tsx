import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { toastEmitter } from '../../lib/toastEmitter'
import { pending } from '../../lib/pending'
import { usePending } from '../../lib/usePending'

interface ErrorEntry { id: number; msg: string }
let nextId = 0

/** Die einzigen beiden Hinweise der App: Rueckgaengig (unten), Fehler (oben).
 *  Haengt an der Wurzel und bleibt deshalb ueber Tab-Wechsel hinweg stehen. */
export default function ToastHost() {
  const { top } = usePending()
  const [errors, setErrors] = useState<ErrorEntry[]>([])

  useEffect(
    () =>
      toastEmitter.on((msg) => {
        const id = ++nextId
        setErrors((prev) => [...prev.filter((e) => e.msg !== msg), { id, msg }])
        setTimeout(() => setErrors((prev) => prev.filter((e) => e.id !== id)), 6000)
      }),
    [],
  )

  return (
    <>
      <div className="frame pointer-events-none z-[200]">
      <div role="alert" className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {errors.map((t) => (
            <motion.button
              key={t.id}
              type="button"
              onClick={() => setErrors((prev) => prev.filter((e) => e.id !== t.id))}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-2xl bg-toast px-4 py-3 text-left text-footnote text-white shadow-float"
            >
              <span aria-hidden>⚠️</span>
              <span>{t.msg}</span>
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
      </div>

      {/* Ueber der Tab-Leiste und ueber dem Plus-Knopf. */}
      <div className="frame pointer-events-none z-[90]">
      <div role="status" className="frame-toast-bottom absolute inset-x-0 flex justify-center px-4">
        <AnimatePresence>
          {top && (
            <motion.div
              key="undo"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-toast py-1 pl-4 pr-1 shadow-float"
            >
              <span className="line-clamp-2 min-w-0 flex-1 py-2 text-subhead text-white">{top.label}</span>
              <button
                type="button"
                onClick={() => pending.undo(top.key)}
                className="min-h-[44px] flex-none px-3 text-subhead font-semibold text-white underline underline-offset-4"
              >
                Rückgängig
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </div>
    </>
  )
}
