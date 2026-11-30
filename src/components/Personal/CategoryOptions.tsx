// Kategorien als Auswahlliste: Unterkategorien eingerueckt unter ihrer
// Hauptkategorie.

import { orderedCategories } from '../../lib/categoryTree'
import type { PfCategory } from '../../types'

export default function CategoryOptions({ categories }: { categories: PfCategory[] }) {
  return (
    <>
      {orderedCategories(categories).map(({ category, depth }) => (
        <option key={category.id} value={category.id}>
          {depth === 1 ? '   ' : ''}{category.name}
        </option>
      ))}
    </>
  )
}
