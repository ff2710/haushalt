import { useMemo } from 'react'
import { usePlan } from '../../context/PlanContext'
import { usePersonal } from '../../context/PersonalContext'
import { monthView } from '../../lib/planView'

/** Plan, Check und Buchungen eines Monats, fertig verrechnet. */
export function usePlanMonth(month: string) {
  const { plans, items } = usePlan()
  const { transactions, categories, incomes } = usePersonal()
  return useMemo(
    () => monthView(month, plans, items, transactions, categories, incomes),
    [month, plans, items, transactions, categories, incomes],
  )
}
