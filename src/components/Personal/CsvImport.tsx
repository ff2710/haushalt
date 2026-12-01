import { useMemo, useRef, useState } from 'react'
import Sheet, { SheetHost } from '../ui/Sheet'
import { Group } from '../ui/List'
import { SelectRow } from '../ui/Fields'
import { CheckCircle } from '../ui/CheckCircle'
import { plural } from '../../lib/format'
import { pending } from '../../lib/pending'
import { usePersonal } from '../../context/PersonalContext'
import * as personalService from '../../services/personalService'
import { parseCsv, parseDate } from '../../lib/csv'
import { parseAmount } from '../../lib/amount'
import { dedupWindow, findDuplicate, type DedupRow } from '../../lib/dedup'
import { formatDate, formatMoney } from '../../lib/utils'
import type { ImportRow, PfTransaction } from '../../types'

// CSV-Import in drei Schritten: Datei -> Spalten zuordnen -> Review -> Import.
//
// NICHT VERHANDELBAR (CLAUDE.md): Die Dubletten-Erkennung ist deterministisch
// (Betrag + Datum +/-3 Tage + normalisierter Text). Was sie findet, wird dem
// Menschen im Review gezeigt und standardmaessig ABGEWAEHLT — nichts wird still
// doppelt angelegt, nichts still geloescht. Der Import ist ein Batch und
// dadurch komplett rueckgaengig machbar.

type Step = 'pick' | 'map' | 'review'

interface Props {
  open: boolean
  onClose: () => void
}

/** Rät die passende Spalte anhand typischer Bank-Überschriften. */
function guessColumn(headers: string[], candidates: string[]): number {
  const lower = headers.map((h) => h.toLowerCase())
  for (const c of candidates) {
    const i = lower.findIndex((h) => h.includes(c))
    if (i !== -1) return i
  }
  return -1
}

export default function CsvImport({ open, onClose }: Props) {
  return (
    <SheetHost open={open}>
      <Form onClose={onClose} />
    </SheetHost>
  )
}

function Form({ onClose }: { onClose: () => void }) {
  const { accounts, importRows } = usePersonal()
  const fileInput = useRef<HTMLInputElement>(null)

  const [step, setStep]       = useState<Step>('pick')
  const [filename, setFile]   = useState('')
  const [headers, setHeaders] = useState<string[]>([])
  const [rawRows, setRawRows] = useState<string[][]>([])
  const [colDate, setColDate] = useState(-1)
  const [colAmount, setColAmt] = useState(-1)
  const [colDesc, setColDesc] = useState(-1)
  const [rows, setRows]       = useState<ImportRow[]>([])
  const [accountId, setAcc]   = useState<string | null>(null)
  const [busy, setBusy]       = useState(false)
  const [error, setError]     = useState('')

  const onFile = async (file: File) => {
    setError('')
    const text = await file.text()
    const parsed = parseCsv(text)
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      setError('Die Datei enthält keine auswertbaren Zeilen.')
      return
    }
    setFile(file.name)
    setHeaders(parsed.headers)
    setRawRows(parsed.rows)
    setColDate(guessColumn(parsed.headers, ['buchungstag', 'datum', 'date', 'valuta']))
    setColAmt(guessColumn(parsed.headers, ['betrag', 'amount', 'umsatz', 'wert']))
    setColDesc(
      guessColumn(parsed.headers, ['verwendungszweck', 'beschreibung', 'buchungstext', 'description', 'empfänger', 'empfaenger']),
    )
    setStep('map')
  }

  const mappingValid = colDate >= 0 && colAmount >= 0

  /** Zuordnung anwenden, Zeilen prüfen und gegen den Bestand auf Dubletten testen. */
  const buildReview = async () => {
    if (!mappingValid || busy) return
    setBusy(true)
    setError('')
    // Ausstehende Loeschungen zuerst ausfuehren: sonst gaelte eine geloeschte
    // Buchung noch als Dublette.
    await pending.flush()

    const candidates: ImportRow[] = []
    let skipped = 0

    for (const r of rawRows) {
      const iso = parseDate(r[colDate] ?? '')
      const amt = parseAmount(r[colAmount] ?? '')
      // Betrag 0 wird wie in der Referenz verworfen — eine Buchung ohne Betrag
      // ist kein Umsatz, sondern Rauschen (z. B. Saldo-Zeilen der Bank).
      if (!iso || amt === null || amt === 0) {
        skipped++
        continue
      }
      candidates.push({
        date: iso,
        // Vorzeichen der Bank -> Richtung. In der DB liegt der Betrag positiv.
        type: amt < 0 ? 'expense' : 'income',
        amount: Math.abs(amt),
        description: (colDesc >= 0 ? r[colDesc] ?? '' : '').trim(),
        duplicateOf: null,
        include: true,
      })
    }

    if (candidates.length === 0) {
      setBusy(false)
      setError('Keine Zeile hatte ein erkennbares Datum und einen Betrag. Stimmt die Zuordnung?')
      return
    }

    // Vergleichsdaten nur im relevanten Zeitfenster laden (+/-3 Tage).
    const win = dedupWindow(candidates)
    let existing: PfTransaction[] = []
    if (win) {
      const { data, error: err } = await personalService.fetchTransactionsInRange(win.from, win.to)
      if (err) {
        setBusy(false)
        setError('Bestand konnte für die Dubletten-Prüfung nicht geladen werden.')
        return
      }
      existing = (data ?? []) as PfTransaction[]
    }

    // Bereits im selben Import enthaltene Zeilen zählen mit, damit auch
    // Dubletten INNERHALB der Datei auffallen.
    const seen: DedupRow[] = [...existing]
    const checked = candidates.map((c) => {
      const hit = findDuplicate(seen, c)
      if (!hit) seen.push(c)
      return { ...c, duplicateOf: hit, include: !hit } // Dubletten standardmäßig AUS
    })

    setRows(checked)
    setStep('review')
    setBusy(false)
    if (skipped > 0) {
      setError(
        `${plural(skipped, 'Zeile', 'Zeilen')} ohne erkennbares Datum oder Betrag ${skipped === 1 ? 'wird' : 'werden'} übersprungen.`,
      )
    }
  }

  const stats = useMemo(() => {
    const dups = rows.filter((r) => r.duplicateOf).length
    const sel = rows.filter((r) => r.include).length
    return { dups, sel, total: rows.length }
  }, [rows])

  const toggle = (i: number) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, include: !r.include } : r)))

  const runImport = async () => {
    if (busy || stats.sel === 0) return false
    setBusy(true)
    const batch = await importRows(rows, filename, accountId)
    setBusy(false)
    if (batch) onClose()
    return !!batch
  }

  // Ab der Spaltenzuordnung steckt Arbeit drin — ein Tipp daneben darf sie
  // nicht still verwerfen. keepOpen: geschlossen wird erst nach dem Import.
  const confirm =
    step === 'map'
      ? { label: busy ? 'Prüft …' : 'Weiter', disabled: !mappingValid || busy, keepOpen: true, onConfirm: buildReview }
      : step === 'review'
        ? { label: busy ? 'Importiert …' : 'Importieren', disabled: busy || stats.sel === 0, keepOpen: true, onConfirm: runImport }
        : undefined

  return (
    <Sheet
      title="CSV importieren"
      size="large"
      onClose={onClose}
      onBack={
        step === 'review' ? () => { setError(''); setStep('map') }
        : step === 'map' ? () => { setError(''); setStep('pick') }
        : undefined
      }
      dirty={step !== 'pick'}
      busy={busy}
      confirm={confirm}
    >
      <div className="space-y-5 pt-2">
        {error && (
          <p role="alert" className="rounded-xl bg-warning/10 px-4 py-3 text-footnote text-warning">
            {error}
          </p>
        )}

        {/* ---------- Schritt 1: Datei ---------- */}
        {step === 'pick' && (
          <Group footer="Nichts wird sofort gespeichert, du siehst vorher jede Zeile.">
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv,text/plain"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void onFile(f)
                e.target.value = ''
              }}
            />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="min-h-[2.75rem] w-full text-body font-semibold text-tint active:bg-fill/15"
            >
              CSV-Datei aus dem Banking wählen
            </button>
          </Group>
        )}

        {/* ---------- Schritt 2: Spalten zuordnen ---------- */}
        {step === 'map' && (
          <>
            <Group header={`${filename} · ${plural(rawRows.length, 'Zeile', 'Zeilen')}`} footer="Welche Spalte enthält was?">
              {[
                { label: 'Datum', value: colDate, set: setColDate },
                { label: 'Betrag', value: colAmount, set: setColAmt },
                { label: 'Beschreibung', value: colDesc, set: setColDesc },
              ].map((f) => (
                <SelectRow key={f.label} label={f.label} value={String(f.value)} onChange={(v) => f.set(Number(v))}>
                  <option value="-1">Nicht zugeordnet</option>
                  {headers.map((h, i) => <option key={i} value={i}>{h || `Spalte ${i + 1}`}</option>)}
                </SelectRow>
              ))}
            </Group>
            {accounts.length > 0 && (
              <Group>
                <SelectRow label="Konto" value={accountId ?? ''} onChange={(v) => setAcc(v || null)}>
                  <option value="">Ohne Konto</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </SelectRow>
              </Group>
            )}
          </>
        )}

        {/* ---------- Schritt 3: Review ---------- */}
        {step === 'review' && (
          <Group
            header={`${stats.sel} von ${plural(stats.total, 'Zeile', 'Zeilen')} ausgewählt`}
            footer={
              stats.dups > 0
                ? `${plural(stats.dups, 'mögliche Dublette', 'mögliche Dubletten')} vorsorglich abgewählt. Du entscheidest.`
                : undefined
            }
          >
            {rows.map((r, i) => (
              <button
                key={i}
                type="button"
                role="checkbox"
                aria-checked={r.include}
                onClick={() => toggle(i)}
                className="flex min-h-[3.25rem] w-full items-center gap-3 px-4 py-2 text-left active:bg-fill/15"
              >
                <CheckCircle checked={r.include} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body text-label">{r.description || 'Ohne Beschreibung'}</span>
                  <span className="block text-footnote text-label2">{formatDate(r.date)}</span>
                  {r.duplicateOf && (
                    <span className="block text-footnote text-warning">
                      Sieht aus wie „{r.duplicateOf.description || 'ohne Beschreibung'}“ vom {formatDate(r.duplicateOf.date)}
                    </span>
                  )}
                </span>
                <span className={'flex-none text-body tabular-nums ' + (r.type === 'income' ? 'text-positive' : 'text-label')}>
                  {r.type === 'income' ? '+' : '−'}
                  {formatMoney(r.amount)}
                </span>
              </button>
            ))}
          </Group>
        )}
      </div>
    </Sheet>
  )
}
