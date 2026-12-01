// Die Neuigkeiten-Mitteilung. Jede Person sieht sie genau einmal; gemerkt wird
// die Kennung in profiles.last_seen_notice.
//
// Neue Mitteilung: Text ersetzen UND die Kennung aendern — dann erscheint das
// Fenster wieder, einmal pro Person.
//
// Das Repo ist oeffentlich: keine echten Namen oder Betraege.

export interface Notice {
  id: string
  title: string
  intro: string
  points: { heading: string; text: string }[]
  outro: string[]
  button: string
}

export const NOTICE: Notice = {
  id: 'mitteilung-monatsplan',
  title: 'Neu: der Monatsplan',
  intro: 'Unter „Finanzen“ findest du jetzt deinen Monatsplan. Er ist privat, nur für dich.',
  points: [
    {
      heading: 'So funktioniert er',
      text: 'Du planst jeden Monat einmal: Einnahmen minus Fixkosten, Prioritäten und Sparen ergibt deinen Puffer. Daraus siehst du, wie viel dir pro Tag zusätzlich bleibt. Beim ersten Mal tippst du auf „Plan erstellen“, prüfst Beträge und Tage und sicherst.',
    },
    {
      heading: 'Was wirklich noch geht',
      text: 'Trag ab und zu deinen Kontostand ein und prüf die Haken, was schon abgebucht oder eingegangen ist. Dann zeigt die App, wie viel dir für den Rest des Monats pro Tag bleibt. Buchen musst du dafür nicht; ohne Buchungen bleiben deine Prioritäten aber voll reserviert.',
    },
    {
      heading: 'Am Monatsende',
      text: 'Ab dem 25. kannst du den nächsten Monat planen, er ist schon vorausgefüllt. Am Monatsende schließt du den Monat ab und siehst, was übrig ist. Auf Wunsch merkst du es in einem Spartopf vor; überweisen musst du selbst.',
    },
    {
      heading: 'Alles andere',
      text: 'Buchungen, Analyse, Konten, Spartöpfe und die Einstellungen zum Plan liegen unter „Mehr“. Das Tracken ist freiwillig.',
    },
    {
      heading: 'Wenn du Fragen hast',
      text: 'Tipp auf das kleine Fragezeichen, um eine Erklärung zu bekommen. Eine ausführliche Anleitung mit häufigen Fragen steht unter „Mehr → Anleitung & Fragen“.',
    },
  ],
  outro: ['Neu in den Einstellungen: Unter „Darstellung“ wählst du Hell, Dunkel oder Automatisch.'],
  button: 'Alles klar',
}

/** Faellig, wenn es die Spalte gibt und diese Kennung noch nicht gesehen wurde.
 *  Fehlt die Spalte (SQL noch nicht ausgefuehrt), bleibt das Fenster still weg. */
export const isNoticeDue = (
  profile: { last_seen_notice?: string | null } | null,
  id: string = NOTICE.id,
) => !!profile && profile.last_seen_notice !== undefined && profile.last_seen_notice !== id
