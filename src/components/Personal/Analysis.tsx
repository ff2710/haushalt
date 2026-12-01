import { useEffect, useMemo, useState } from 'react'
import { usePersonal } from '../../context/PersonalContext'
import { ChartIcon, ChevronRightIcon } from '../ui/Icon'
import Segmented from '../ui/Segmented'
import EmptyState from '../ui/EmptyState'
import TransactionSheet from './TransactionSheet'
import CsvImport from './CsvImport'
import { formatMoney, todayISO } from '../../lib/utils'
import {
  isCurrent,
  periodOf,
  shiftPeriod,
  shortLabel,
  trailingPeriods,
  withKind,
  type Period,
  type PeriodKind,
} from '../../lib/period'
import {
  SURPLUS_ID,
  bookingsForNode,
  buildCashflow,
  type Cashflow,
  type FlowNode,
} from '../../lib/cashflow'
import SankeyChart from './SankeyChart'
import DonutChart, { type DonutSlice } from './DonutChart'
import BookingsSheet from './BookingsSheet'
import MoneySummary from './MoneySummary'

// Analyse-Ansicht: wo ist das Geld hingeflossen. Bewusst nur Ist-Daten —
// die Planung (Ziele, Toepfe) ist eine eigene Ansicht mit anderer Zeitachse
// und anderer Genauigkeit.

const KIND_LABEL: Record<PeriodKind, string> = {
  month: 'Monat',
  quarter: 'Quartal',
  year: 'Jahr',
}

/** Schraffur: Ausgaben sind auch ohne Farbe erkennbar. */
const HATCH = 'repeating-linear-gradient(45deg, rgb(255 255 255 / 0.55) 0 1.5px, transparent 1.5px 4px)'

/** Wie weit der Verlaufsbalken zurueckschaut, je Koernung. */
const TRAIL: Record<PeriodKind, number> = { month: 12, quarter: 8, year: 5 }

function useIsWide(): boolean {
  const [wide, setWide] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 640px)')
    const onChange = () => setWide(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return wide
}

const card = 'rounded-xl bg-surface p-4'
const heading = 'text-body font-semibold text-label'

export default function Analysis() {
  const { categories, transactions, txError, reload } = usePersonal()
  const [adding, setAdding] = useState<'booking' | 'import' | null>(null)
  const isWide = useIsWide()

  const [kind, setKind]     = useState<PeriodKind>('month')
  const [period, setPeriod] = useState<Period>(() => periodOf('month', todayISO()))
  const [mode, setMode]     = useState<'eur' | 'pct'>('eur')
  const [side, setSide]     = useState<'expense' | 'income' | 'sub'>('expense')
  const [drill, setDrill]   = useState<string | null>(null)
  const [picked, setPicked] = useState<FlowNode | null>(null)

  const trail = useMemo(() => trailingPeriods(period, TRAIL[kind]), [period, kind])

  // Dieselben, vollstaendig geladenen Buchungen wie ueberall — keine zweite
  // Abfrage, die andere Zahlen liefern koennte.
  const rows = useMemo(
    () => transactions.filter((t) => t.date >= trail[0].start && t.date < period.endExclusive),
    [transactions, trail, period.endExclusive],
  )

  // Zeitraumwechsel verlaesst den Hineinzoom — sonst stuende man in einer
  // Kategorie, die es im neuen Zeitraum vielleicht gar nicht gibt.
  useEffect(() => setDrill(null), [period.start, period.kind])

  const periodRows = useMemo(
    () => rows.filter((t) => t.date >= period.start && t.date < period.endExclusive),
    [rows, period],
  )

  const flow = useMemo(() => buildCashflow(periodRows, categories), [periodRows, categories])

  const history = useMemo(
    () =>
      trail.map((p) => {
        let income = 0
        let expense = 0
        for (const t of rows) {
          if (t.date < p.start || t.date >= p.endExclusive) continue
          if (t.type === 'income') income += Number(t.amount)
          else expense += Number(t.amount)
        }
        return { period: p, income, expense }
      }),
    [trail, rows],
  )
  const historyMax = Math.max(1, ...history.map((h) => Math.max(h.income, h.expense)))

  const hasChildren = (nodeId: string) => flow.links.some((l) => l.source === nodeId)

  /** Was im Diagramm tatsaechlich gezeichnet wird. */
  const visible: Cashflow = useMemo(() => {
    if (drill) {
      const rootId = `cat:${drill}`
      const childIds = new Set(
        flow.links.filter((l) => l.source === rootId).map((l) => l.target),
      )
      return {
        ...flow,
        nodes: flow.nodes.filter((n) => n.id === rootId || childIds.has(n.id)),
        links: flow.links.filter((l) => l.source === rootId),
      }
    }
    // Schmaler Screen: die Unterkategorie-Ebene bliebe unlesbar gequetscht.
    // Sie ist per Antippen einer Hauptkategorie erreichbar.
    const maxDepth = isWide ? 3 : 2
    const keep = new Set(flow.nodes.filter((n) => n.depth <= maxDepth).map((n) => n.id))
    return {
      ...flow,
      nodes: flow.nodes.filter((n) => keep.has(n.id)),
      links: flow.links.filter((l) => keep.has(l.source) && keep.has(l.target)),
    }
  }, [flow, drill, isWide])

  // Die Zuordnung "welche Buchung steckt in diesem Knoten" liegt bewusst in
  // lib/cashflow.ts direkt neben dem Summieren — zweimal formuliert koennten
  // die beiden auseinanderlaufen, und dann zeigte das Buchungsblatt andere
  // Zahlen als die Kante, aus der es geoeffnet wurde.
  const bookingsFor = (node: FlowNode) => bookingsForNode(node, periodRows, categories)

  const onSelect = (node: FlowNode) => {
    // Auf schmalen Screens fuehrt das Antippen einer Hauptkategorie mit
    // Unterkategorien hinein statt zur Buchungsliste — die erreicht man dort
    // ueber den Elternknoten. So ist die Geste nie mehrdeutig.
    if (!drill && !isWide && node.kind === 'category' && hasChildren(node.id)) {
      setDrill(node.categoryId)
      return
    }
    setPicked(node)
  }

  const slices: DonutSlice[] = useMemo(() => {
    const pick =
      side === 'income'
        ? flow.nodes.filter((n) => n.depth === 0)
        : side === 'sub'
          ? flow.nodes.filter((n) => n.depth === 3)
          : flow.nodes.filter((n) => n.depth === 2 && n.id !== SURPLUS_ID)
    return pick.map((n) => ({
      id: n.id,
      name: n.name,
      value: n.value,
      color: n.color,
      count: bookingsFor(n).length,
      indented: side === 'sub',
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow, side, periodRows, categories])

  const sliceSum = slices.reduce((s, x) => s + x.value, 0)
  // Bezugswert des Donuts ist die Summe der Seite, nicht die der gezeigten
  // Segmente — sonst naennte er fuer eine Unterkategorie eine andere
  // Prozentzahl als der Sankey direkt darueber.
  const donutTotal = side === 'income' ? flow.income : flow.expense

  const drillNode = drill ? flow.nodes.find((n) => n.id === `cat:${drill}`) : null

  const modeToggle = (
    <div className="flex gap-0.5 rounded-lg bg-fill/15 p-0.5" data-no-swipe>
      {(['eur', 'pct'] as const).map((m) => (
        <button
          key={m}
          onClick={() => setMode(m)}
          aria-pressed={mode === m}
          aria-label={m === 'eur' ? 'In Euro' : 'In Prozent'}
          className={
            'hit rounded-md px-2 py-0.5 text-caption font-medium transition-colors duration-150 ' +
            (mode === m ? 'bg-surface text-label shadow-soft' : 'text-label2')
          }
        >
          {m === 'eur' ? '€' : '%'}
        </button>
      ))}
    </div>
  )

  const sheets = (
    <>
      <TransactionSheet open={adding === 'booking'} onClose={() => setAdding(null)} transaction={null} />
      <CsvImport open={adding === 'import'} onClose={() => setAdding(null)} />
    </>
  )

  // Ohne alle Buchungen waere jede Summe falsch — dann gar keine zeigen.
  if (txError) {
    return (
      <EmptyState
        title="Nicht vollständig geladen"
        text="Ohne alle Buchungen wären die Summen falsch."
        action={{ label: 'Erneut laden', onClick: () => void reload() }}
      />
    )
  }

  if (transactions.length === 0) {
    return (
      <>
        <EmptyState
          icon={<ChartIcon size={44} />}
          title="Noch nichts auszuwerten"
          text="Sobald du Ausgaben buchst oder importierst, siehst du hier, wohin dein Geld fließt."
          action={{ label: 'Buchung erfassen', onClick: () => setAdding('booking') }}
          secondary={{ label: 'CSV aus dem Banking importieren', onClick: () => setAdding('import') }}
        />
        {sheets}
      </>
    )
  }

  const selected = history[history.length - 1]

  return (
    <div className="space-y-4">
      <Segmented
        label="Zeitraum"
        options={(['month', 'quarter', 'year'] as PeriodKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
        value={kind}
        onChange={(k) => {
          setKind(k)
          setPeriod((p) => withKind(p, k))
        }}
      />

      {/* ── Zeitraum ──────────────────────────────────────────────────────── */}
      <section className={card}>
        <div className="flex items-center gap-2" data-no-swipe>
          <button
            onClick={() => setPeriod((p) => shiftPeriod(p, -1))}
            aria-label="Vorheriger Zeitraum"
            className="hit flex h-9 w-9 shrink-0 rotate-180 items-center justify-center text-tint"
          >
            <ChevronRightIcon size={18} />
          </button>
          <span className="min-w-0 flex-1 truncate text-center text-body font-semibold text-label">
            {period.label}
          </span>
          <button
            onClick={() => setPeriod((p) => shiftPeriod(p, 1))}
            aria-label="Nächster Zeitraum"
            className="hit flex h-9 w-9 shrink-0 items-center justify-center text-tint"
          >
            <ChevronRightIcon size={18} />
          </button>
        </div>
        {!isCurrent(period, todayISO()) && (
          <button
            onClick={() => setPeriod(periodOf(kind, todayISO()))}
            className="mx-auto block min-h-[44px] px-3 text-subhead font-semibold text-tint"
          >
            Heute
          </button>
        )}

        <div className="mt-3">
          <MoneySummary flow={flow} />
        </div>

        {/* Verlauf: gibt dem einzelnen Zeitraum einen Bezug. Antippen springt
            hin. Ausgaben sind zusaetzlich zur Farbe schraffiert. */}
        <div className="mt-4 flex items-end gap-[3px] border-t border-sep pt-3" data-no-swipe>
          {history.map((h) => {
            const active = h.period.start === selected.period.start
            return (
              <button
                key={h.period.start}
                onClick={() => setPeriod(h.period)}
                className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-md py-1 ${active ? 'bg-fill/15' : ''}`}
                aria-label={`${h.period.label}: Einnahmen ${formatMoney(h.income)}, Ausgaben ${formatMoney(h.expense)}`}
                aria-pressed={active}
              >
                <span className="flex h-14 w-full items-end justify-center gap-[2px]" aria-hidden>
                  <span
                    className="w-1/3 rounded-t-[2px] bg-positive"
                    style={{ height: `${Math.max(2, (h.income / historyMax) * 56)}px` }}
                  />
                  <span
                    className="w-1/3 rounded-t-[2px] bg-negative"
                    style={{ height: `${Math.max(2, (h.expense / historyMax) * 56)}px`, backgroundImage: HATCH }}
                  />
                </span>
                <span className={'truncate text-caption2 leading-none ' + (active ? 'font-semibold text-label' : 'text-label2')}>
                  {shortLabel(h.period)}
                </span>
              </button>
            )
          })}
        </div>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-caption text-label2">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-positive" aria-hidden />
            Einnahmen {formatMoney(selected.income)}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-negative" style={{ backgroundImage: HATCH }} aria-hidden />
            Ausgaben {formatMoney(selected.expense)}
          </span>
        </p>
      </section>

      {/* ── Sankey ────────────────────────────────────────────────────────── */}
      <section className={card}>
        <div className="flex items-center justify-between gap-2">
          {drillNode ? (
            <button
              onClick={() => setDrill(null)}
              className="flex min-w-0 items-center gap-1 text-body font-semibold tracking-[-0.3px] text-label"
            >
              <ChevronRightIcon size={15} strokeWidth={2.5} className="rotate-180 text-label2" />
              <span className="truncate">{drillNode.name}</span>
            </button>
          ) : (
            <h2 className={heading}>Geldfluss</h2>
          )}
          {modeToggle}
        </div>

        {flow.nodes.length === 0 ? (
          <p className="mt-3 text-footnote text-label2">Für {period.label} ist nichts gebucht.</p>
        ) : (
          <>
            <div className="mt-2">
              <SankeyChart
                flow={visible}
                totals={{ income: flow.income, expense: flow.expense }}
                mode={mode}
                onSelect={onSelect}
              />
            </div>
            {!isWide && !drill && flow.nodes.some((n) => n.depth === 3) && (
              <p className="mt-1 text-center text-caption text-label2">
                Kategorie antippen zeigt ihre Unterkategorien
              </p>
            )}
          </>
        )}
      </section>

      {/* ── Donut ─────────────────────────────────────────────────────────── */}
      <section className={card}>
        <div className="flex items-center justify-between gap-2">
          <h2 className={heading}>Kategorien</h2>
        </div>
        <div className="mt-3">
          <Segmented
            label="Aufteilung nach"
            options={[
              { value: 'expense', label: 'Ausgaben' },
              { value: 'income', label: 'Einnahmen' },
              { value: 'sub', label: 'Unterkategorien' },
            ]}
            value={side}
            onChange={setSide}
          />
        </div>

        <div className="mt-4">
          <DonutChart
            slices={slices}
            total={donutTotal}
            centerValue={sliceSum}
            mode={mode}
            centerLabel={
              side === 'income' ? 'Einnahmen' : side === 'sub' ? 'Unterkategorien' : 'Ausgaben'
            }
            onSelect={(s) => {
              const node = flow.nodes.find((n) => n.id === s.id)
              if (node) setPicked(node)
            }}
          />
        </div>
      </section>

      {flow.uncategorizedExpense > 0 && (
        <p className="px-1 text-caption leading-snug text-label2">
          {formatMoney(flow.uncategorizedExpense)} an Ausgaben haben noch keine Kategorie und
          stehen als „Ohne Kategorie“ im Fluss.
        </p>
      )}

      <BookingsSheet
        open={picked !== null}
        onClose={() => setPicked(null)}
        title={picked?.name ?? ''}
        color={picked?.color ?? '#94a3b8'}
        periodLabel={period.label}
        transactions={picked ? bookingsFor(picked) : []}
      />
      {sheets}
    </div>
  )
}
