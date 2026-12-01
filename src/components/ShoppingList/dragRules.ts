// Verschieben in der Einkaufsliste: kurz halten, dann ziehen — wie in Apples
// Erinnerungen. Wer vorher den Finger bewegt, scrollt ganz normal.

/** So lange muss der Finger ruhig liegen, bevor sich ein Artikel anheben laesst. */
export const HOLD_MS = 350
/** Mehr Bewegung waehrend des Haltens gilt als Scrollen oder Wischen. */
export const HOLD_TOLERANCE = 6
/** Im Modus "Reihenfolge bearbeiten" (Griffe) beginnt das Ziehen sofort. */
export const GRIP_DISTANCE = 3

export const activation = (reordering: boolean) =>
  reordering ? { distance: GRIP_DISTANCE } : { delay: HOLD_MS, tolerance: HOLD_TOLERANCE }

/** Angehoben, aber nicht bewegt: dann war das Menue gemeint. */
export const wasHeldOnly = (delta: { x: number; y: number }) =>
  Math.hypot(delta.x, delta.y) < 8
