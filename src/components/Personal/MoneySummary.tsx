import { formatMoney } from '../../lib/utils'
import type { Cashflow } from '../../lib/cashflow'

// Die fuenf Kennzahlen eines Zeitraums. Steht an einer Stelle, weil Uebersicht
// und Analyse sie beide zeigen — zwei Fassungen derselben Zahlen wuerden
// irgendwann auseinanderlaufen, und dann glaubt man der App keine mehr.
//
// Gespart und Sparquote stehen bewusst abgesetzt auf eigener Flaeche: sie sind
// keine vierte Zahl derselben Art, sondern die Folge aus den dreien darueber.

interface Props {
  flow: Cashflow
  /** Erklaersatz unter dem Sparen-Kasten. In der Analyse waere er bei jedem
   *  Zeitraumwechsel im Weg, dort bleibt er weg. */
  hint?: boolean
}

export default function MoneySummary({ flow, hint = false }: Props) {
  const percent =
    flow.income > 0
      ? `${(flow.savingsRate * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`
      : '–'

  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <p className="text-caption text-label2">Einnahmen</p>
          <p className="mt-0.5 text-body font-semibold tabular-nums text-positive">
            {formatMoney(flow.income)}
          </p>
        </div>
        <div>
          <p className="text-caption text-label2">Ausgaben</p>
          <p className="mt-0.5 text-body font-semibold tabular-nums text-label">
            {formatMoney(flow.expense)}
          </p>
        </div>
        <div>
          <p className="text-caption text-label2">Saldo</p>
          <p
            className={
              'mt-0.5 text-body font-semibold tabular-nums ' +
              (flow.saldo >= 0 ? 'text-positive' : 'text-negative')
            }
          >
            {flow.saldo >= 0 ? '+' : '−'}
            {formatMoney(Math.abs(flow.saldo))}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-4 rounded-2xl bg-fill/10 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-caption text-label2">{flow.saved >= 0 ? 'Gespart' : 'Entspart'}</p>
          <p
            className={
              'mt-0.5 text-body font-semibold tabular-nums ' +
              (flow.saved >= 0 ? 'text-label' : 'text-negative')
            }
          >
            {formatMoney(Math.abs(flow.saved))}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-caption text-label2">Sparquote</p>
          <p
            className={
              'mt-0.5 text-body font-semibold tabular-nums ' +
              (flow.savingsRate >= 0 ? 'text-label' : 'text-negative')
            }
          >
            {percent}
          </p>
        </div>
      </div>

      {hint && (
        <p className="mt-1.5 px-1 text-caption2 leading-snug text-label2">
          {flow.savedDeliberate > 0
            ? `Übriggebliebenes plus ${formatMoney(flow.savedDeliberate)}, die gezielt angelegt wurden.`
            : 'Was am Monatsende übrig blieb. Markierst du eine Kategorie im Editor als „Sparen", zählt sie hier mit statt als Ausgabe.'}
        </p>
      )}
    </>
  )
}
