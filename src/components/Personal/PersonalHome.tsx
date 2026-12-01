import { useMemo } from 'react'
import { usePersonal } from '../../context/PersonalContext'
import { SkeletonBlock } from '../ui/Skeleton'
import { MoneyFlyIcon } from '../ui/Icon'
import { formatMoney, todayISO } from '../../lib/utils'
import { computeForecast } from '../../lib/forecast'
import { expenseTotalsByMonth } from '../../lib/balances'
import { budgetStatus } from '../../lib/budget'
import { buildCashflow } from '../../lib/cashflow'
import MoneySummary from './MoneySummary'

// Übersicht des Persönlich-Bereichs: Monatsend-Prognose + Ist-Stand.
// Die Prognose rechnet ausschließlich mit den Funktionen aus lib/forecast.ts,
// die 1:1 aus dem Finanztracker portiert und gegen das Original getestet sind.

export default function PersonalHome() {
  const {
    loading, accounts, transactions, monthTransactions,
    fixedCosts, incomes, estimates, categories, txError,
  } = usePersonal()

  const month = todayISO().slice(0, 7)

  // Für den Vorschlagswert: Ausgaben-Summen der Vormonate.
  const expenseTotals = useMemo(() => expenseTotalsByMonth(transactions), [transactions])

  const forecast = useMemo(
    () =>
      computeForecast(
        {
          fixedCosts,
          recurringIncomes: incomes,
          variableEstimates: estimates,
          monthlyExpenseTotals: expenseTotals,
        },
        month,
      ),
    [fixedCosts, incomes, estimates, expenseTotals, month],
  )

  // Ist-Stand des laufenden Monats — dieselbe Rechnung wie in der Analyse.
  // Zwei eigene Summierungen für dieselben Zahlen wären zwei Gelegenheiten,
  // auseinanderzulaufen.
  const actual = useMemo(
    () => buildCashflow(monthTransactions, categories),
    [monthTransactions, categories],
  )

  // Budgets, die diesen Monat Aufmerksamkeit brauchen.
  const budgetAlerts = useMemo(() => {
    const spent = new Map<string, number>()
    for (const t of monthTransactions) {
      if (t.type !== 'expense' || !t.category_id) continue
      spent.set(t.category_id, (spent.get(t.category_id) ?? 0) + Number(t.amount))
    }
    return categories
      .filter((c) => c.type === 'expense')
      .map((c) => {
        const budget = c.monthly_budget == null ? null : Number(c.monthly_budget)
        const used = spent.get(c.id) ?? 0
        const status = budgetStatus(used, budget, Number(c.warn_ratio))
        return { id: c.id, name: c.name, budget: budget ?? 0, used, ...status }
      })
      // Nur zeigen, was Aufmerksamkeit braucht.
      .filter((b) => b.level === 'warn' || b.level === 'over')
      .sort((a, b) => b.ratio - a.ratio)
  }, [monthTransactions, categories])

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        <SkeletonBlock className="h-40 w-full rounded-3xl" />
        <SkeletonBlock className="h-28 w-full rounded-3xl" />
      </div>
    )
  }

  const monthLabel = new Date().toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
  const hasPlan = fixedCosts.length > 0 || incomes.length > 0 || estimates.length > 0

  const line = (label: string, value: string, cls = 'text-label') => (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-subhead text-label2">{label}</span>
      <span className={`text-body font-medium tabular-nums ${cls}`}>{value}</span>
    </div>
  )

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      {/* ── Prognose ──────────────────────────────────────────────────────── */}
      <section className="rounded-3xl bg-surface p-6 shadow-soft">
        <p className="text-caption font-medium uppercase tracking-wide text-label2">
          Prognose {monthLabel}
        </p>

        {hasPlan ? (
          <>
            <p className="mt-1 text-caption text-label2">Bleibt am Monatsende übrig</p>
            <p
              className={
                'mt-1 text-large font-semibold leading-none tracking-[-0.8px] tabular-nums ' +
                (forecast.leftover >= 0 ? 'text-positive' : 'text-negative')
              }
            >
              {forecast.leftover >= 0 ? '+' : '−'}
              {formatMoney(Math.abs(forecast.leftover))}
            </p>

            <div className="mt-4 border-t border-sep pt-2">
              {line('Erwartete Einnahmen', formatMoney(forecast.expectedIncome), 'text-positive')}
              {line('Fixkosten', '− ' + formatMoney(forecast.fixedMonthly))}
              {line('Variable Schätzung', '− ' + formatMoney(forecast.variableEstimate))}
            </div>

            {!txError && forecast.variableSuggestion !== null && (
              <p className="mt-3 rounded-2xl bg-fill/10 px-4 py-3 text-caption leading-snug text-label2">
                Deine tatsächlichen Ausgaben lagen zuletzt im Schnitt bei{' '}
                <span className="font-semibold text-label">
                  {formatMoney(forecast.variableSuggestion)}
                </span>{' '}
                pro Monat.
              </p>
            )}
          </>
        ) : (
          <p className="mt-2 text-footnote leading-snug text-label2">
            Noch keine Planung hinterlegt. Trage unter „Mehr → Planung" deine Einnahmen und Fixkosten
            ein — dann rechnet dir die Prognose aus, was am Monatsende übrig bleibt.
          </p>
        )}
      </section>

      {/* ── Budget-Warnungen ──────────────────────────────────────────────── */}
      {!txError && budgetAlerts.length > 0 && (
        <section className="rounded-3xl bg-surface p-5 shadow-soft">
          <p className="text-caption font-medium uppercase tracking-wide text-label2">
            Budgets im Blick
          </p>
          <ul className="mt-2 space-y-2">
            {budgetAlerts.map((b) => {
              const over = b.level === 'over'
              return (
                <li key={b.id}>
                  <div className="flex items-baseline justify-between">
                    <span className="truncate text-subhead font-medium text-label">{b.name}</span>
                    <span
                      className={
                        'shrink-0 text-footnote tabular-nums ' +
                        (over ? 'text-negative' : 'text-warning')
                      }
                    >
                      {formatMoney(b.used)} / {formatMoney(b.budget)}
                    </span>
                  </div>
                  <span className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-fill/10">
                    <span
                      className={'block h-full rounded-full ' + (over ? 'bg-negative/100' : 'bg-warning/100')}
                      style={{ width: `${Math.min(100, b.ratio * 100)}%` }}
                    />
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* ── Ist-Stand ─────────────────────────────────────────────────────── */}
      <section className="rounded-3xl bg-surface p-6 shadow-soft">
        <p className="text-caption font-medium uppercase tracking-wide text-label2">
          Tatsächlich diesen Monat
        </p>

        <div className="mt-3">
          {txError ? (
            <p role="alert" className="text-footnote text-negative">
              Die Umsätze konnten nicht vollständig geladen werden.
            </p>
          ) : (
            <MoneySummary flow={actual} hint />
          )}
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-surface p-5 shadow-soft">
          <div className="flex items-center gap-2">
            <MoneyFlyIcon size={16} className="text-label2" />
            <div className="text-footnote text-label2">
              {accounts.length === 1 ? 'Konto' : 'Konten'}
            </div>
          </div>
          <div className="mt-1 text-title1 font-semibold leading-none tracking-[-0.5px] text-label">
            {accounts.length}
          </div>
        </div>
        <div className="rounded-3xl bg-surface p-5 shadow-soft">
          <div className="text-footnote text-label2">Umsätze</div>
          <div className="mt-1 text-title1 font-semibold leading-none tracking-[-0.5px] text-label">
            {txError ? '–' : transactions.length}
          </div>
        </div>
      </section>
    </div>
  )
}
