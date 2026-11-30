import { supabase } from '../lib/supabase'
import { TABLE } from '../constants'
import { fetchAll } from '../lib/fetchAll'
import type { Expense, Settlement } from '../types'

// Vollstaendig laden: aus diesen Zeilen entsteht der gemeinsame Saldo.
const fetchByDate = <T>(table: string) =>
  fetchAll<T>((from, to) =>
    supabase
      .from(table)
      .select('*', { count: 'exact' })
      .order('date', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to),
  )

export const fetchExpenses = () => fetchByDate<Expense>(TABLE.EXPENSES)
export const fetchSettlements = () => fetchByDate<Settlement>(TABLE.SETTLEMENTS)

export async function addExpense(data: Omit<Expense, 'id' | 'created_at'>) {
  return supabase.from(TABLE.EXPENSES).insert(data).select().single()
}

export async function updateExpense(
  id: string,
  data: Partial<Omit<Expense, 'id' | 'created_at'>>
) {
  return supabase.from(TABLE.EXPENSES).update(data).eq('id', id)
}

export async function deleteExpense(id: string) {
  return supabase.from(TABLE.EXPENSES).delete().eq('id', id)
}

export async function addSettlement(data: Omit<Settlement, 'id' | 'created_at'>) {
  return supabase.from(TABLE.SETTLEMENTS).insert(data).select().single()
}

export async function deleteSettlement(id: string) {
  return supabase.from(TABLE.SETTLEMENTS).delete().eq('id', id)
}
