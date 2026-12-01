// DIE EINE Stelle, die misst, was man vom Bildschirm sieht. Kein anderer Teil
// der App liest window.visualViewport.
//
// Oeffnet sich die Tastatur, wird der sichtbare Ausschnitt niedriger, und iOS
// schiebt ihn zusaetzlich nach oben (offsetTop). Beides landet als
// CSS-Variable am <html>; alles, was ueber der App liegt, haengt sich ueber die
// Klasse `.frame` (index.css) genau an diesen Ausschnitt.
//
// Regeln fuer jedes Fenster darin:
//   1. nie hoeher als der Rahmen
//   2. Kopfzeile mit den Aktionen bleibt stehen, nur die Mitte scrollt
//   3. der scrollende Teil traegt `data-scroll`; ein verdecktes Eingabefeld
//      wird dort — und nur dann — ins Sichtfeld geholt

export interface Frame {
  top: number
  height: number
  /** Vermutlich ist die Bildschirmtastatur offen. */
  keyboard: boolean
}

export interface Measure {
  layoutHeight: number
  visualHeight?: number
  offsetTop?: number
  scale?: number
}

/** Ab so viel fehlender Hoehe gilt die Tastatur als offen (Adressleisten
 *  allein sind niedriger). */
const KEYBOARD_MIN = 150

/** null = kein besonderer Ausschnitt: der Rahmen fuellt den ganzen Bildschirm. */
export function computeFrame(m: Measure): Frame | null {
  if (m.visualHeight === undefined || m.visualHeight <= 0) return null
  // Beim Zoomen ist der Ausschnitt auch ohne Tastatur kleiner — dann nichts
  // nachfuehren, sonst wandern Fenster beim Vergroessern herum.
  if ((m.scale ?? 1) > 1.01) return null
  const height = Math.round(m.visualHeight)
  return {
    top: Math.max(0, Math.round(m.offsetTop ?? 0)),
    height,
    keyboard: m.layoutHeight - height > KEYBOARD_MIN,
  }
}

interface Span {
  top: number
  bottom: number
}

/** Wie weit muss gescrollt werden, damit `field` in `box` sichtbar ist?
 *  0, wenn es schon ganz zu sehen ist — dann bewegt sich nichts. */
export function scrollNeeded(field: Span, box: Span, margin = 12): number {
  const below = field.bottom + margin - box.bottom
  const above = box.top + margin - field.top
  if (below > 0) return Math.min(below, field.top - margin - box.top)
  if (above > 0) return -above
  return 0
}

let frame: Frame | null = null

/** Der sichtbare Bereich in Koordinaten von getBoundingClientRect(). */
export const visibleArea = () => ({
  top: frame?.top ?? 0,
  height: frame?.height ?? window.innerHeight,
})

function measure() {
  const vv = window.visualViewport
  frame = computeFrame({
    layoutHeight: window.innerHeight,
    visualHeight: vv?.height,
    offsetTop: vv?.offsetTop,
    scale: vv?.scale,
  })
  const root = document.documentElement
  if (frame) {
    root.style.setProperty('--frame-top', `${frame.top}px`)
    root.style.setProperty('--frame-height', `${frame.height}px`)
  } else {
    root.style.removeProperty('--frame-top')
    root.style.removeProperty('--frame-height')
  }
  root.toggleAttribute('data-keyboard', !!frame?.keyboard)
}

/** Das gerade benutzte Eingabefeld ins Sichtfeld holen, falls verdeckt. */
function revealFocused() {
  const field = document.activeElement
  if (!(field instanceof HTMLElement) || !field.matches('input, textarea, select')) return
  const box = field.closest<HTMLElement>('[data-scroll]')
  if (!box) return
  const area = visibleArea()
  const rect = box.getBoundingClientRect()
  const delta = scrollNeeded(field.getBoundingClientRect(), {
    top: Math.max(rect.top, area.top),
    bottom: Math.min(rect.bottom, area.top + area.height),
  })
  if (delta !== 0) box.scrollTop += delta
}

let reveal: ReturnType<typeof setTimeout> | undefined
const revealSoon = () => {
  clearTimeout(reveal)
  // Erst wenn Tastatur und Fenster zur Ruhe gekommen sind.
  reveal = setTimeout(revealFocused, 350)
}

let started = false

/** Einmal beim Start der App. */
export function startViewport() {
  if (started) return
  started = true
  const update = () => measure()
  // Nur wenn der Platz deutlich kleiner wird (Tastatur oeffnet sich, Drehen).
  // Sonst spraenge der Inhalt zurueck, nachdem man selbst weggescrollt hat.
  const resized = () => {
    const before = visibleArea().height
    measure()
    if (before - visibleArea().height > 60) revealSoon()
  }
  window.visualViewport?.addEventListener('resize', resized)
  window.visualViewport?.addEventListener('scroll', update)
  window.addEventListener('resize', update)
  window.addEventListener('orientationchange', resized)
  // iOS meldet nach dem Oeffnen und Schliessen der Tastatur mitunter erst
  // verspaetet richtige Werte, ohne ein weiteres Ereignis: nachmessen.
  const settle = () => {
    for (const ms of [60, 300, 700]) setTimeout(measure, ms)
  }
  document.addEventListener('focusin', () => {
    settle()
    revealSoon()
  })
  document.addEventListener('focusout', settle)
  // Zurueck aus dem Hintergrund: gespeicherte Werte koennen veraltet sein.
  window.addEventListener('pageshow', settle)
  document.addEventListener('visibilitychange', settle)
  measure()
}
