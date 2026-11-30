import { useMemo, useState } from 'react'
import { usePersonal } from '../../context/PersonalContext'
import { formatMoney, todayISO } from '../../lib/utils'
import { indexToMonth, monthIndex } from '../../lib/forecast'
import {
  BUCKET_LABEL,
  DEFAULT_TARGETS,
  bucketStatuses,
  bucketTotals,
  type Bucket,
} from '../../lib/buckets'
import { formatMonth } from '../../lib/format'
import { Group, Row } from '../ui/List'
import EmptyState from '../ui/EmptyState'
import CategorySheet from './CategorySheet'
import { Bar, Info, SectionHead, card } from './planningShared'
import type { PfCategory } from '../../types'

// 50/30/20: wohin das Einkommen geht, gemessen an den drei Toepfen.
//
// Bewusst als Verlauf ueber mehrere Monate statt als Momentaufnahme. Ein
// einzelner Monat sagt wenig — teuer war er, oder ist das die Regel? Die
// Antwort steht erst in der Reihe. Genau das unterscheidet diese Ansicht von
// der Analyse: dort ein Monat centgenau, hier die Richtung ueber ein halbes
// Jahr.

const MONTHS_BACK = 6

const BUCKET_STYLE: Record<Bucket, { bar: string; dot: string }> = {
  fix:      { bar: 'bg-violet-500', dot: 'bg-violet-500' },
  freizeit: { bar: 'bg-pink-500',   dot: 'bg-pink-500' },
  sparen:   { bar: 'bg-teal-500',   dot: 'bg-teal-500' },
}

export default function PlanningGoals() {
  const { categories, transactions: rows, txError, reload } = usePersonal()
  const [editing, setEditing] = useState<PfCategory | null>(null)

  const months = useMemo(() => {
    const now = monthIndex(todayISO().slice(0, 7))
    return Array.from({ length: MONTHS_BACK }, (_, i) => indexToMonth(now - (MONTHS_BACK - 1 - i)))
  }, [])

  /** Je Monat die drei Topfsummen — aus derselben Quelle wie die Kaskade. */
  const series = useMemo(
    () =>
      months.map((month) => {
        const inMonth = rows.filter((t) => t.date.startsWith(month))
        const totals = bucketTotals(inMonth, categories)
        return { month, totals, statuses: bucketStatuses(totals) }
      }),
    [months, rows, categories],
  )

  const current = series[series.length - 1]
  const assigned = categories.filter((c) => !c.parent_id && c.planning_bucket).length
  const unassignedCats = categories.filter(
    (c) => !c.parent_id && c.type === 'expense' && !c.planning_bucket,
  )

  // Zuordnen geht direkt hier — ohne erst die Kategorien-Seite zu suchen.
  const assign = unassignedCats.length > 0 && (
    <Group header="Noch ohne Gruppe" footer="Antippen und eine Gruppe wählen.">
      {unassignedCats.map((c) => (
        <Row key={c.id} title={c.name} chevron onClick={() => setEditing(c)} />
      ))}
    </Group>
  )
  const sheet = (
    <CategorySheet open={editing !== null} onClose={() => setEditing(null)} category={editing} type="expense" parentId={null} />
  )

  if (txError) {
    return (
      <EmptyState
        title="Nicht vollständig geladen"
        text="Ohne alle Buchungen wären die Anteile falsch."
        action={{ label: 'Erneut laden', onClick: () => void reload() }}
      />
    )
  }

  if (assigned === 0) {
    return (
      <div className="space-y-6">
        <EmptyState
          title="Ziele 50 / 30 / 20"
          text="Gib deinen Kategorien eine Gruppe: Fixkosten, Freizeit oder Sparen. Dann siehst du, wie sich dein Einkommen aufteilt."
        />
        {assign}
        {sheet}
      </div>
    )
  }

  const noIncome = current.totals.income <= 0

  return (
    <div className="space-y-6">
      <section>
        <SectionHead title={`Diesen Monat — Ziel 50 / 30 / 20`} />
        <div className={`${card} p-4`}>
          {noIncome ? (
            <p className="text-footnote text-label2">
              Für diesen Monat ist noch keine Einnahme gebucht. Die Anteile messen am Einkommen.
            </p>
          ) : (
            <ul className="space-y-4">
              {current.statuses.map((s) => {
                const over = s.deltaAmount > 0
                return (
                  <li key={s.bucket}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="flex items-center gap-2 text-subhead font-medium text-label">
                        <span
                          className={'h-2.5 w-2.5 shrink-0 rounded-full ' + BUCKET_STYLE[s.bucket].dot}
                        />
                        {BUCKET_LABEL[s.bucket]}
                      </span>
                      <span className="shrink-0 text-subhead tabular-nums text-label">
                        {s.share.toLocaleString('de-DE', { maximumFractionDigits: 1 })} %
                        <span className="text-label2"> von {s.target} %</span>
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <Bar ratio={s.target > 0 ? s.share / s.target : 0} className={BUCKET_STYLE[s.bucket].bar} />
                    </div>
                    <p className="mt-1 text-caption text-label2">
                      {formatMoney(s.amount)} von {formatMoney(s.targetAmount)} ·{' '}
                      <span className={over ? 'text-negative' : 'text-positive'}>
                        {over ? `${formatMoney(s.deltaAmount)} drüber` : `${formatMoney(-s.deltaAmount)} Luft`}
                      </span>
                    </p>
                  </li>
                )
              })}
            </ul>
          )}

          {current.totals.unassigned > 0 && (
            <p className="mt-4 text-footnote text-label2">
              {formatMoney(current.totals.unassigned)} sind keiner Gruppe zugeordnet und fehlen oben.
            </p>
          )}
        </div>
      </section>

      {assign}

      {/* ── Verlauf ─────────────────────────────────────────────────────────
          Der eigentliche Punkt dieser Ansicht: ob es besser wird. */}
      <section>
        <SectionHead title={`Verlauf über ${MONTHS_BACK} Monate`} />
        <div className={`${card} p-4`}>
          <ul className="space-y-3">
            {series.map(({ month, totals, statuses }) => (
              <li key={month}>
                <div className="flex items-baseline justify-between gap-3 text-footnote">
                  <span className="text-label">{formatMonth(month)}</span>
                  <span className="tabular-nums text-label2">
                    {totals.income <= 0
                      ? 'keine Einnahme gebucht'
                      : statuses.map((s) => `${BUCKET_LABEL[s.bucket]} ${Math.round(s.share)} %`).join(' · ')}
                  </span>
                </div>
                {totals.income > 0 && (
                  <span className="mt-1 flex h-2 overflow-hidden rounded-full bg-fill/10" aria-hidden>
                    {statuses.map((s) => (
                      <span key={s.bucket} className={BUCKET_STYLE[s.bucket].bar} style={{ width: `${Math.min(100, s.share)}%` }} />
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-3 border-t border-sep pt-3">
            {(Object.keys(BUCKET_LABEL) as Bucket[]).map((b) => (
              <span key={b} className="flex items-center gap-1.5 text-caption2 text-label2">
                <span className={'h-2 w-2 rounded-full ' + BUCKET_STYLE[b].dot} />
                {BUCKET_LABEL[b]} {DEFAULT_TARGETS[b]} %
              </span>
            ))}
          </div>
        </div>
      </section>

      <Info title="Wie wird gerechnet?">
        Die Anteile messen am gebuchten Einkommen des jeweiligen Monats, nicht an den Ausgaben.
        Getilgtes zählt zu „Sparen“, wenn seine Kategorie dieser Gruppe zugeordnet ist.
      </Info>
      {sheet}
    </div>
  )
}
