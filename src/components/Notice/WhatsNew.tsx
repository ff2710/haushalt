// Das Neuigkeiten-Fenster. Anders als ui/Sheet laesst es sich weder wegtippen
// noch herunterziehen; der Knopf wird erst am Ende des Textes frei.

import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../../context/AuthContext'
import { useLayer } from '../../lib/layer'
import { isNoticeDue, NOTICE } from '../../content/whatsNew'

export default function WhatsNew() {
  const { profile, markNoticeSeen } = useAuth()
  // Auch wenn das Speichern scheitert: in dieser Sitzung nicht noch einmal.
  const [closed, setClosed] = useState(false)
  if (closed || !isNoticeDue(profile)) return null
  return createPortal(
    <NoticeDialog
      onDone={() => {
        setClosed(true)
        void markNoticeSeen(NOTICE.id)
      }}
    />,
    document.body,
  )
}

/** Rundungsspielraum beim Scrollen (Zoom, Bruchteile von Pixeln). */
const SLACK = 8

function NoticeDialog({ onDone }: { onDone: () => void }) {
  const layer = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLParagraphElement>(null)
  const [read, setRead] = useState(false)
  const titleId = useId()
  const hintId = useId()

  // Escape tut hier bewusst nichts.
  useLayer(layer, () => {})

  const check = () => {
    const el = scroller.current
    // Ohne Hoehe ist noch nichts gezeichnet — das waere kein "passt ganz".
    if (el && el.clientHeight > 0 && el.scrollHeight - el.scrollTop - el.clientHeight <= SLACK)
      setRead(true)
  }

  // Passt alles ohne Scrollen, ist der Knopf sofort frei — auch nach Drehen
  // oder geaenderter Schriftgroesse.
  useLayoutEffect(() => {
    check()
    const watch = new ResizeObserver(check)
    if (scroller.current) watch.observe(scroller.current)
    if (content.current) watch.observe(content.current)
    return () => watch.disconnect()
  }, [])

  const jumpToEnd = () => {
    end.current?.scrollIntoView({ block: 'end' })
    end.current?.focus({ preventScroll: true })
    setRead(true)
  }

  return (
    <div ref={layer} className="frame z-[190] flex items-end justify-center sm:items-center">
      <div aria-hidden className="frame-backdrop" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[calc(100%-max(env(safe-area-inset-top),0.75rem))] w-full max-w-lg flex-col overflow-y-auto rounded-t-[1.25rem] bg-bg shadow-float sm:max-h-[85%] sm:rounded-[1.25rem]"
      >
        <h2
          id={titleId}
          tabIndex={-1}
          data-layer-focus
          className="flex-none border-b border-sep px-5 pb-3 pt-5 text-center text-title2 font-bold text-label focus:outline-none"
        >
          {NOTICE.title}
        </h2>

        <div
          ref={scroller}
          data-scroll
          onScroll={check}
          tabIndex={0}
          role="region"
          aria-label="Text der Mitteilung"
          className="min-h-[8rem] flex-1 overflow-y-auto overscroll-contain px-5"
        >
          <div ref={content} className="relative space-y-5 py-4">
            <div>
              {/* Fuer VoiceOver und Tastatur: ans Ende, ohne zu wischen. */}
              <button
                type="button"
                onClick={jumpToEnd}
                className="sr-only focus:not-sr-only focus:block focus:min-h-[44px] focus:w-full focus:text-body focus:text-tint"
              >
                Zum Ende der Mitteilung springen
              </button>
              <p className="text-body text-label">{NOTICE.intro}</p>
            </div>
            {NOTICE.points.map((point) => (
              <section key={point.heading}>
                <h3 className="text-body font-semibold text-label">{point.heading}</h3>
                <p className="mt-1 text-body text-label">{point.text}</p>
              </section>
            ))}
            {NOTICE.outro.map((text) => (
              <p key={text} className="text-subhead text-label2">{text}</p>
            ))}
            <p
              ref={end}
              tabIndex={-1}
              onFocus={() => setRead(true)}
              className="text-center text-footnote text-label2 focus:outline-none"
            >
              Ende der Mitteilung
            </p>
          </div>
        </div>

        <div className="flex-none border-t border-sep bg-surface px-5 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3">
          <p id={hintId} role="status" className="mb-2 min-h-[1.25rem] text-center text-footnote text-label2">
            {read ? '' : 'Bitte bis zum Ende lesen'}
          </p>
          {/* aria-disabled statt disabled: der Knopf bleibt fuer VoiceOver
              erreichbar und nennt den Hinweis. */}
          <button
            type="button"
            aria-disabled={!read}
            aria-describedby={read ? undefined : hintId}
            onClick={() => { if (read) onDone() }}
            className={`min-h-[3rem] w-full rounded-xl text-body font-semibold ${
              read ? 'bg-tint text-on-tint active:opacity-80' : 'cursor-default bg-fill/20 text-label2'
            }`}
          >
            {NOTICE.button}
          </button>
        </div>
      </div>
    </div>
  )
}
