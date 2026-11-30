// Merkt, ob sich der Bestand waehrend eines Ladevorgangs bewegt hat.
//
// Das stille Nachladen darf einen frischeren Stand nie mit einem aelteren
// ueberschreiben. Jeder Schreibvorgang (gezaehlt in lib/supabase.ts) und jedes
// Realtime-Ereignis erhoeht die Version; angewendet wird nur ein Ergebnis,
// waehrend dessen sich nichts getan hat.

let version = 0
let inflight = 0

export const writeTracker = {
  touch() {
    version += 1
  },
  async track<T>(write: Promise<T>): Promise<T> {
    inflight += 1
    version += 1
    try {
      return await write
    } finally {
      inflight -= 1
      version += 1
    }
  },
  /** Liefert eine Pruefung: "ist seit jetzt nichts passiert?" */
  watch(): () => boolean {
    const start = version
    return () => version === start && inflight === 0
  },
}

/** Fuer den Supabase-Client: zaehlt alle schreibenden Datenbank-Aufrufe. */
export const trackedFetch: typeof fetch = (input, init) => {
  const method = (init?.method ?? 'GET').toUpperCase()
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const request = fetch(input, init)
  return method !== 'GET' && method !== 'HEAD' && url.includes('/rest/')
    ? writeTracker.track(request)
    : request
}
