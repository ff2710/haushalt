// Die Regel "eine Quelle, ein Rahmen" — faellt auf, wenn jemand sie umgeht.
import { describe, expect, it } from 'vitest'

const files = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.test.ts'], {
  query: '?raw', import: 'default', eager: true,
}) as Record<string, string>

const code = (source: string) =>
  // Blockkommentare nur dort, wo wirklich einer beginnt — "image/*" ist keiner.
  source.replace(/(^|[\s{])\/\*[\s\S]*?\*\//g, '$1').replace(/(^|\s)\/\/.*$/gm, '$1')

const offenders = (pattern: RegExp, allowed: string[]) =>
  Object.entries(files)
    .filter(([path, source]) => !allowed.some((a) => path.endsWith(a)) && pattern.test(code(source)))
    .map(([path]) => path)

describe('Regeln fuer den Bildschirm', () => {
  it('findet die Dateien ueberhaupt', () => {
    expect(Object.keys(files).length).toBeGreaterThan(40)
  })
  it('nur lib/viewport.ts misst den sichtbaren Ausschnitt', () => {
    expect(offenders(/visualViewport/, ['/viewport.ts', '/ViewportDiagnostics.tsx'])).toEqual([])
  })
  it('Ueberlagerungen benutzen .frame statt eigener Vollbild-Positionen', () => {
    expect(offenders(/\bfixed\b[^"'`]*\binset-(0|x-0|y-0)\b/, ['/ViewportDiagnostics.tsx'])).toEqual([])
  })
  it('keine eigenen Bildschirmhoehen (vh/dvh) ausser dem App-Geruest', () => {
    // lib/supabase.ts: Hinweisseite ohne App, bevor irgendetwas geladen ist.
    expect(
      offenders(/\d+(d|s|l)?vh\b|\b(min-|max-)?h-screen\b/, ['/App.tsx', '/supabase.ts']),
    ).toEqual([])
  })
})
