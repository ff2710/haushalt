// Stapel der offenen Overlays (Sheet, Aktions-Sheet, Menue).
//
// Nur die oberste Ebene ist bedienbar: alles darunter — auch die App selbst —
// wird `inert` (fuer Tippen, Tastatur und VoiceOver), und Escape gehoert der
// obersten Ebene.

import { useEffect, useRef, type RefObject } from 'react'

interface Layer {
  el: HTMLElement
  close: () => void
}

const stack: Layer[] = []

function apply() {
  const root = document.getElementById('root')
  if (root) root.toggleAttribute('inert', stack.length > 0)
  stack.forEach((l, i) => l.el.toggleAttribute('inert', i !== stack.length - 1))
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') stack[stack.length - 1]?.close()
  })
}

/** `ref` zeigt auf den aeussersten Knoten der Ebene (direkt unter <body>). */
export function useLayer(ref: RefObject<HTMLElement>, onClose: () => void, active = true) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const el = ref.current
    if (!el || !active) return
    const before = document.activeElement as HTMLElement | null
    const layer: Layer = { el, close: () => closeRef.current() }
    stack.push(layer)
    apply()
    // Fokus in die Ebene holen, falls dort nichts ihn schon hat (autoFocus).
    if (!el.contains(document.activeElement)) {
      el.querySelector<HTMLElement>('[data-layer-focus]')?.focus({ preventScroll: true })
    }
    return () => {
      const i = stack.indexOf(layer)
      if (i > -1) stack.splice(i, 1)
      el.setAttribute('inert', '')
      apply()
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [ref, active])
}
