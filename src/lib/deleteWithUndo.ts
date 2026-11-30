// Die eine Loeschregel fuer einzelne Eintraege: sofort weg, mit Rueckgaengig.
// Konto, Kategorie, Laden und Import fragen stattdessen vorher nach und nennen
// die Folgen.

import { pending } from './pending'

export function deleteWithUndo(id: string, label: string, commit: () => unknown) {
  pending.schedule({ key: 'pf:' + id, label, hide: [id], commit })
}
