// Texte und kleine Formate des Monatsplans.

import { formatMoney } from './utils'
import { formatMonth } from './format'

/** 'März' ohne Jahr. */
export const monthName = (month: string) => formatMonth(month).replace(/ \d{4}$/, '')

/** '2027-03-09' -> '9. März' */
export function dayText(iso: string): string {
  return `${Number(iso.slice(8, 10))}. ${monthName(iso.slice(0, 7))}`
}

/** Negative Betraege mit echtem Minuszeichen. */
export const signedMoney = (value: number) =>
  value < 0 ? `−${formatMoney(Math.abs(value))}` : formatMoney(value)
