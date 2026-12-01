import { useEffect, useMemo, useRef, useState } from 'react'
import { layoutSankey } from '../../lib/sankeyLayout'
import { formatMoney } from '../../lib/utils'
import { SURPLUS_ID, type Cashflow, type FlowNode } from '../../lib/cashflow'

interface Props {
  flow: Cashflow
  /**
   * Bezugswerte der Prozentansicht, getrennt nach Seite.
   *
   * Ein Ausgabenposten wird an den Ausgaben gemessen, ein Einnahmeposten an
   * den Einnahmen. Beides gegen einen gemeinsamen Nenner zu rechnen klingt
   * einheitlicher, waere aber falsch: der Donut darunter zeigt Anteile an den
   * Ausgaben, und dieselbe Kategorie stuende dann mit zwei verschiedenen
   * Prozentzahlen auf einem Bildschirm.
   */
  totals: { income: number; expense: number }
  mode: 'eur' | 'pct'
  /** Wird beim Antippen eines Knotens gerufen. */
  onSelect: (node: FlowNode) => void
}

const NODE_WIDTH = 9
/** Abstand zwischen zwei Knoten: so haben zweizeilige Etiketten immer Platz —
 *  auch bei Winzigposten, die sonst unbeschriftet blieben. */
const NODE_PADDING = 24
const LABEL_SIZE = 11

/** Breite der Randspalten fuer die Beschriftungen. */
const marginFor = (width: number) => Math.min(128, Math.round(width * 0.3))

const clip = (name: string, room: number) => {
  const max = Math.max(6, Math.floor(room / 6.1))
  return name.length > max ? name.slice(0, max - 1).trimEnd() + '…' : name
}

export default function SankeyChart({ flow, totals, mode, onSelect }: Props) {
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [focus, setFocus] = useState<string | null>(null)

  // Die Breite kommt aus dem Layout, nicht aus Annahmen — die Ansicht steckt
  // mal in einem Telefon, mal in einer breiten Karte.
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  // Hoehe waechst mit der Zahl der Knoten in der vollsten Spalte, damit auch
  // bei vielen Kategorien noch Luft zwischen den Baendern bleibt.
  const height = useMemo(() => {
    const perColumn = new Map<number, number>()
    for (const n of flow.nodes) perColumn.set(n.depth, (perColumn.get(n.depth) ?? 0) + 1)
    const max = Math.max(1, ...perColumn.values())
    // Waechst mit der Zahl der Knoten statt bei einem festen Deckel
    // abzuschneiden — die Seite scrollt ohnehin, und ein gedeckeltes Diagramm
    // mit sechzig Kategorien waere ein Strichmuster.
    return Math.max(260, max * (NODE_PADDING + 20))
  }, [flow])

  const margin = marginFor(width)
  const inner = Math.max(0, width - 2 * margin)

  const layout = useMemo(
    () =>
      layoutSankey(flow, {
        width: inner,
        height,
        nodeWidth: NODE_WIDTH,
        nodePadding: NODE_PADDING,
      }),
    [flow, inner, height],
  )

  // Hervorheben: der angetippte Knoten, seine Kanten und die Knoten daran.
  const highlighted = useMemo(() => {
    if (!focus) return null
    const nodes = new Set<string>([focus])
    const links = new Set<string>()
    for (const l of flow.links) {
      if (l.source === focus || l.target === focus) {
        links.add(l.source + '>' + l.target)
        nodes.add(l.source)
        nodes.add(l.target)
      }
    }
    return { nodes, links }
  }, [focus, flow])

  // "Uebrig geblieben" ist kein Ausgabenposten, sondern der Teil der Einnahmen,
  // der liegen blieb — und wird deshalb an den Einnahmen gemessen.
  const referenceFor = (n: FlowNode) =>
    n.kind === 'income' || n.id === 'surplus' ? totals.income : totals.expense

  const label = (n: FlowNode) => {
    if (mode === 'eur') return formatMoney(n.value)
    const ref = referenceFor(n)
    if (ref <= 0) return '–'
    return `${((n.value / ref) * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`
  }

  const lastColumn = Math.max(0, ...layout.nodes.map((n) => n.column))

  const dim = (on: boolean) => (highlighted && !on ? 0.16 : 1)

  return (
    <div ref={wrap} className="w-full">
      {width > 0 && layout.nodes.length > 0 && (
        <svg
          role="img"
          aria-label={`Geldfluss: Einnahmen ${formatMoney(totals.income)}, Ausgaben ${formatMoney(totals.expense)}. Alle Posten stehen in der Kategorienliste darunter.`}
          width="100%"
          height={layout.height + 16}
          viewBox={`${-margin} -8 ${width} ${layout.height + 16}`}
          className="block touch-manipulation"
          onPointerLeave={() => setFocus(null)}
        >
          <g>
            {layout.links.map((l) => {
              const on = highlighted?.links.has(l.source + '>' + l.target) ?? true
              // Ein Band traegt die Farbe des Ziels — der Strom faechert sich ja
              // dorthin auf. Nur was ins Budget hineinfliesst, behaelt die Farbe
              // seiner Quelle; das Budget selbst ist bewusst neutral, und
              // graue Baender dorthin wuerden die Einnahmen unkenntlich machen.
              const target = layout.nodes.find((n) => n.id === l.target)
              const source = layout.nodes.find((n) => n.id === l.source)
              const tint = target?.kind === 'budget' ? source : target
              return (
                <path
                  key={l.source + '>' + l.target}
                  d={l.path}
                  fill={tint?.color ?? '#94a3b8'}
                  fillOpacity={0.38 * dim(on)}
                  className="transition-opacity duration-150"
                />
              )
            })}
          </g>

          <g>
            {layout.nodes.map((n) => {
              const on = highlighted?.nodes.has(n.id) ?? true
              // Budget und "Uebrig geblieben" sind Rechengroessen: hinter dem
              // einen liegt der gesamte Monat, hinter dem anderen ueberhaupt
              // keine Buchung. Ein Buchungsblatt dazu koennte nur eine Summe
              // zeigen, die nicht zum Knoten passt — also gar nicht erst
              // anbieten.
              const selectable = n.kind !== 'budget' && n.id !== SURPLUS_ID
              return (
                <rect
                  key={n.id}
                  x={n.x0}
                  y={n.y0}
                  width={n.x1 - n.x0}
                  height={n.y1 - n.y0}
                  rx={2}
                  fill={n.color}
                  opacity={dim(on)}
                  className={
                    'transition-opacity duration-150 ' + (selectable ? 'cursor-pointer' : '')
                  }
                  onPointerEnter={() => setFocus(n.id)}
                  onClick={selectable ? () => onSelect(n) : undefined}
                />
              )
            })}
          </g>

          {/* Beschriftungen stehen in festen Randspalten neben dem Diagramm —
              erste Spalte links, letzte rechts, nie auf den Baendern. Nur
              Zwischenspalten (breite Ansicht) beschriften davor. */}
          <g>
            {layout.nodes.map((n) => {
              // Der Budget-Knoten bleibt unbeschriftet: seine Zahl steht als
              // "Einnahmen" in der Kopfzeile.
              if (n.kind === 'budget') return null
              const on = highlighted?.nodes.has(n.id) ?? true
              const first = n.column === 0
              const last = n.column === lastColumn
              const x = last && !first ? n.x1 + 6 : n.x0 - 6
              const y = (n.y0 + n.y1) / 2
              const selectable = n.id !== SURPLUS_ID
              return (
                <text
                  key={n.id}
                  textAnchor={last && !first ? 'start' : 'end'}
                  fontSize={LABEL_SIZE}
                  className={'select-none fill-label transition-opacity duration-150 ' + (selectable ? 'cursor-pointer' : '')}
                  opacity={dim(on)}
                  stroke="rgb(var(--c-surface))"
                  strokeWidth={3}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  onClick={selectable ? () => onSelect(n) : undefined}
                >
                  <title>{n.name}</title>
                  <tspan x={x} y={y - 2}>{clip(n.name, margin)}</tspan>
                  <tspan x={x} y={y + LABEL_SIZE} className="fill-label2">{label(n)}</tspan>
                </text>
              )
            })}
          </g>
        </svg>
      )}
    </div>
  )
}
