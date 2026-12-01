// Das eine Sheet der App.
//
// - liegt ueber allem, auch ueber Tab-Leiste und Kopfzeile
// - feste Kopfzeile: Abbrechen links, Titel, bestaetigende Aktion rechts.
//   Oben statt unten, damit die Tastatur sie nie verdeckt.
// - gezogen wird nur an der Kopfzeile; der Inhalt scrollt nativ
// - mit ungesicherten Aenderungen fragt jeder Weg hinaus nach
// - geschlossen wird erst nach ERFOLGREICHEM Speichern
//
// Benutzung: <SheetHost open={…}><MeinInhalt/></SheetHost>, wobei MeinInhalt
// ein <Sheet> rendert. Der Inhalt entsteht bei jedem Oeffnen neu — Formulare
// brauchen deshalb keine Zuruecksetz-Effekte.

import {
  Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  motion, AnimatePresence, useDragControls, useIsPresent, type PanInfo,
} from 'framer-motion'
import { useLayer } from '../../lib/layer'
import ActionSheet from './ActionSheet'
import { ChevronRightIcon } from './Icon'

export function SheetHost({ open, children }: { open: boolean; children: ReactNode }) {
  // Jedes Oeffnen bekommt einen eigenen Schluessel. Ohne ihn wuerde ein
  // Wiederoeffnen waehrend des Ausblendens die alte Instanz weiterverwenden —
  // mit den Eingaben des vorigen Eintrags.
  const opening = useRef(0)
  const wasOpen = useRef(false)
  if (open && !wasOpen.current) opening.current += 1
  wasOpen.current = open
  return <AnimatePresence>{open && <Fragment key={opening.current}>{children}</Fragment>}</AnimatePresence>
}

/** true, sobald sich die Werte gegenueber dem ersten Rendern geaendert haben. */
export function useDirty(values: unknown): boolean {
  const now = JSON.stringify(values)
  const [initial] = useState(now)
  return now !== initial
}

/** Hoehe, die die Bildschirmtastatur unten verdeckt. */
function useKeyboardInset(): number {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      // Beim Zoomen ist der sichtbare Ausschnitt auch ohne Tastatur kleiner.
      const hidden = vv.scale > 1.01 ? 0 : window.innerHeight - vv.height - vv.offsetTop
      setInset(hidden > 60 ? Math.round(hidden) : 0)
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  return inset
}

export interface SheetConfirm {
  label: string
  disabled?: boolean
  /** `false` = nicht gespeichert; das Sheet bleibt offen. */
  onConfirm: () => unknown
  /** Nach Erfolg offen bleiben (Serienerfassung). */
  keepOpen?: boolean
}

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  confirm?: SheetConfirm
  /** null = kein Knopf links. */
  cancelLabel?: string | null
  /** Ersetzt "Abbrechen" durch einen Zurueck-Knopf (Unterseite im Sheet). */
  onBack?: () => void
  dirty?: boolean
  /** 'large' reicht bis unter die Statusleiste, 'auto' passt sich an. */
  size?: 'auto' | 'large'
  /** Wechselt das Sheet zwischen Unterseiten, merkt es sich je Schluessel die
   *  Scrollposition. */
  page?: string
  /** Der Aufrufer schreibt gerade (bei keepOpen): nichts schliesst oder
   *  blaettert. */
  busy?: boolean
}

export default function Sheet(props: Props) {
  return createPortal(<SheetLayer {...props} />, document.body)
}

function SheetLayer({
  title, onClose, children, confirm, cancelLabel = 'Abbrechen', onBack, dirty = false, size = 'auto', page = '',
  busy: working = false,
}: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const scrolled = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = scrolled.current.get(page) ?? 0
  }, [page])
  const present = useIsPresent()
  const controls = useDragControls()
  const keyboard = useKeyboardInset()
  const titleId = useId()
  const [askDiscard, setAskDiscard] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const busyRef = useRef(false)

  const requestClose = () => {
    if (busyRef.current || working) return
    if (dirty) {
      ;(document.activeElement as HTMLElement | null)?.blur?.()
      setAskDiscard(true)
    } else onClose()
  }
  useLayer(ref, requestClose, present)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!confirm || confirm.disabled || busyRef.current) return
    // Serienerfassung blockiert nicht: der Aufrufer sperrt selbst.
    if (confirm.keepOpen) {
      void confirm.onConfirm()
      return
    }
    busyRef.current = true
    setBusy(true)
    setFailed(false)
    let ok: unknown = false
    try {
      ok = await confirm.onConfirm()
    } catch {
      ok = false
    } finally {
      busyRef.current = false
      setBusy(false)
    }
    if (ok === false) setFailed(true)
    else onClose()
  }

  // Ohne bestaetigende Aktion kein <form>: Inhalte duerfen dann ihr eigenes
  // mitbringen, ohne dass Formulare ineinander stecken.
  const Wrapper = (confirm ? 'form' : 'div') as 'form'

  const headerBtn = 'flex min-h-[44px] items-center text-body text-tint disabled:opacity-35'

  return (
    <div ref={ref} className="fixed inset-0 z-[100]">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={requestClose}
        className="absolute inset-0 bg-black/40"
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : 'Dialog'}
        initial={{ y: '105%' }}
        animate={{ y: 0 }}
        exit={{ y: '105%' }}
        transition={{ type: 'spring', stiffness: 420, damping: 40 }}
        drag="y"
        dragControls={controls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.5 }}
        onDragEnd={(_: unknown, info: PanInfo) => {
          if (info.offset.y > 90 || info.velocity.y > 600) requestClose()
        }}
        className="sheet-surface absolute inset-x-0 mx-auto flex max-w-2xl flex-col overflow-hidden rounded-t-[1.25rem] bg-bg shadow-float"
        style={{
          bottom: keyboard,
          maxHeight: `calc(100% - ${keyboard}px - max(env(safe-area-inset-top), 0.75rem))`,
          height: size === 'large' ? '100%' : undefined,
        }}
      >
        <Wrapper
          {...(confirm ? { onSubmit: (e: FormEvent) => void submit(e), noValidate: true } : {})}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div
            onPointerDown={(e) => {
              if (!(e.target as HTMLElement).closest('button')) controls.start(e)
            }}
            className="flex-none touch-none px-4"
          >
            <div className="flex justify-center pt-2" aria-hidden>
              <div className="h-[5px] w-9 rounded-full bg-label3" />
            </div>
            <div className="grid min-h-[3rem] grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="justify-self-start">
                {onBack ? (
                  <button type="button" onClick={onBack} disabled={busy || working} className={headerBtn}>
                    <ChevronRightIcon size={18} className="-ml-1 rotate-180" />
                    Zurück
                  </button>
                ) : cancelLabel ? (
                  <button type="button" data-layer-focus onClick={requestClose} disabled={working} className={headerBtn}>
                    {cancelLabel}
                  </button>
                ) : null}
              </div>
              <h2 id={titleId} className="max-w-[13rem] truncate text-center text-body font-semibold text-label">
                {title}
              </h2>
              <div className="justify-self-end">
                {confirm && (
                  <button
                    type="submit"
                    disabled={confirm.disabled || busy}
                    // Der Tipp darf dem Eingabefeld den Fokus nicht nehmen,
                    // sonst schliesst sich bei der Serienerfassung die Tastatur.
                    onPointerDown={confirm.keepOpen ? (e) => e.preventDefault() : undefined}
                    className={headerBtn + ' font-semibold'}
                  >
                    {busy ? 'Sichert …' : confirm.label}
                  </button>
                )}
              </div>
            </div>
          </div>
          <div
            ref={bodyRef}
            onScroll={(e) => scrolled.current.set(page, e.currentTarget.scrollTop)}
            aria-busy={busy || working}
            // Waehrend des Sicherns nichts mehr aendern oder weiterblaettern.
            className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-1 ${busy || working ? 'pointer-events-none' : ''}`}
          >
            {failed && (
              <p role="alert" className="mb-3 rounded-xl bg-negative/10 px-3 py-2 text-footnote text-negative">
                Nicht gespeichert. Deine Eingaben sind noch da, versuch es noch einmal.
              </p>
            )}
            {children}
          </div>
        </Wrapper>
      </motion.div>
      <ActionSheet
        open={askDiscard}
        title="Änderungen verwerfen?"
        cancelLabel="Weiter bearbeiten"
        onClose={() => setAskDiscard(false)}
        actions={[{ label: 'Verwerfen', destructive: true, onSelect: onClose }]}
      />
    </div>
  )
}
