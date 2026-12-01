import { formatMoney } from '../../lib/utils'
import { signedMoney } from '../../lib/planText'
import type { Cashflow } from '../../lib/cashflow'

// Die Kennzahlen eines Zeitraums. "Gespart" ist die Leitzahl; darunter steht,
// wie sie aus dem Saldo entsteht.

const toneOf = (n: number) => (n > 0 ? 'text-positive' : n < 0 ? 'text-negative' : 'text-label')

export default function MoneySummary({ flow }: { flow: Cashflow }) {
  const percent =
    flow.income > 0
      ? `${(flow.savingsRate * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`
      : null

  const line = (label: string, value: string, tone = 'text-label', strong = false) => (
    <div className={`flex items-baseline justify-between gap-3 ${strong ? 'border-t border-sep pt-1.5 font-semibold' : ''}`}>
      <dt className="text-subhead text-label2">{label}</dt>
      <dd className={`text-subhead tabular-nums ${tone}`}>{value}</dd>
    </div>
  )

  return (
    <>
      <p className="text-footnote text-label2">{flow.saved >= 0 ? 'Gespart' : 'Mehr ausgegeben als eingenommen'}</p>
      <p className={`text-title1 font-bold tabular-nums ${flow.saved < 0 ? 'text-negative' : 'text-label'}`}>
        {formatMoney(Math.abs(flow.saved))}
        {percent && flow.saved >= 0 && <span className="ml-2 text-subhead font-normal text-label2">{percent} vom Einkommen</span>}
      </p>
      <dl className="mt-3 space-y-1.5">
        {line('Einnahmen', formatMoney(flow.income))}
        {line('Ausgaben', formatMoney(flow.expense))}
        {line('Saldo', signedMoney(flow.saldo), toneOf(flow.saldo), true)}
        {flow.savedDeliberate > 0 && (
          <>
            {line('+ gezielt angelegt', formatMoney(flow.savedDeliberate))}
            {line('= Gespart', signedMoney(flow.saved), toneOf(flow.saved), true)}
          </>
        )}
      </dl>
    </>
  )
}
