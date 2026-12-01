// Nur zum Testen: Adresse mit ?diagnose aufrufen (oder fuenfmal auf den
// Schriftzug unten in den Einstellungen tippen). Zeigt, was DIESES Geraet
// wirklich meldet (gruener Rand = Rahmen der App). Misst absichtlich selbst
// und regelmaessig, damit auch veraltete oder ausbleibende Meldungen auffallen.

import { useEffect, useState } from 'react'

const FLAG = 'app.diagnose'

const stored = () => {
  try {
    return localStorage.getItem(FLAG) === '1'
  } catch {
    return false
  }
}

export const diagnosticsWanted = () =>
  new URLSearchParams(window.location.search).has('diagnose') || stored()

/** Die App vom Home-Bildschirm hat keine Adresszeile: dort schaltet fuenfmal
 *  Tippen auf den Schriftzug unten in den Einstellungen um. */
export function toggleDiagnostics() {
  try {
    if (stored()) localStorage.removeItem(FLAG)
    else localStorage.setItem(FLAG, '1')
  } catch {
    return
  }
  window.location.reload()
}

function read() {
  const vv = window.visualViewport
  const root = document.documentElement
  const field = document.activeElement
  const rect = field instanceof HTMLElement && field.matches('input, textarea, select')
    ? field.getBoundingClientRect()
    : null
  const n = (v: number | undefined) => (v === undefined ? '–' : String(Math.round(v)))
  return [
    `Fenster ${window.innerHeight} · sichtbar ${n(vv?.height)} ab ${n(vv?.offsetTop)}`,
    `Zoom ${vv ? vv.scale.toFixed(2) : '–'} · Seite gescrollt ${n(window.scrollY)}`,
    `Rahmen oben ${root.style.getPropertyValue('--frame-top') || '–'} · Höhe ${root.style.getPropertyValue('--frame-height') || '–'}`,
    `Tastatur erkannt: ${root.hasAttribute('data-keyboard') ? 'ja' : 'nein'}`,
    rect ? `Feld ${n(rect.top)}–${n(rect.bottom)}` : 'kein Feld aktiv',
  ]
}

export default function ViewportDiagnostics() {
  const [lines, setLines] = useState(read)
  useEffect(() => {
    const timer = setInterval(() => setLines(read()), 250)
    return () => clearInterval(timer)
  }, [])
  return (
    <>
      <div aria-hidden className="frame pointer-events-none z-[300] border-2 border-emerald-400" />
      <div aria-hidden className="frame pointer-events-none z-[301]">
        <pre className="absolute left-1 top-1/3 rounded-lg bg-black/80 p-2 text-[11px] leading-snug text-emerald-300">
          {lines.join('\n')}
        </pre>
      </div>
    </>
  )
}
