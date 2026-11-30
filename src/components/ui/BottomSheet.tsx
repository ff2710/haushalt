// Sheet fuer Inhalte mit eigener Ueberschrift und eigenem Speichern-Knopf
// (die Formulare im Persoenlich-Bereich). Gleiche Basis wie ui/Sheet.tsx:
// liegt ueber allem, scrollt nativ, hat oben "Abbrechen".
//
// Neue Sheets verwenden direkt ui/Sheet.tsx mit Bestaetigung in der Kopfzeile.

import type { ReactNode } from 'react'
import Sheet, { SheetHost } from './Sheet'

interface Props {
  open: boolean
  onClose: () => void
  children: ReactNode
  /** Ungesicherte Arbeit: vor dem Schliessen nachfragen. */
  dirty?: boolean
}

export default function BottomSheet({ open, onClose, children, dirty }: Props) {
  return (
    <SheetHost open={open}>
      <Sheet title="" onClose={onClose} dirty={dirty}>
        {/* Die Inhalte bringen ihren eigenen Seitenrand mit. */}
        <div className="-mx-4">{children}</div>
      </Sheet>
    </SheetHost>
  )
}
