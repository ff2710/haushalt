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
  id: 'mitteilung-2026-12-01',
  title: 'Unbedingt durchlesen!',
  intro: 'Die App wurde gründlich überarbeitet. Hier steht, was jetzt anders ist.',
  points: [
    {
      heading: 'Unten wechselst du den Bereich',
      text: 'Ganz unten gibt es jetzt vier Bereiche: Einkauf, Split, Finanzen und Mehr. Einkauf und Split seht ihr gemeinsam, Finanzen und Mehr sind nur für dich. Die Einstellungen öffnest du oben rechts über dein Profilbild.',
    },
    {
      heading: 'Einkaufsliste',
      text: 'Tipp auf einen Artikel, um ihn zu bearbeiten. Abgehakt wird er über den Kreis davor. Zum Löschen wischst du nach links und tippst auf „Löschen“ (oder wischst ganz durch); kurz danach kannst du das noch rückgängig machen. Wie du sortierst und gruppierst (oben rechts über die drei Punkte), bleibt auf deinem Gerät gemerkt.',
    },
    {
      heading: 'Artikel hinzufügen',
      text: 'Das Fenster bleibt nach dem Hinzufügen offen, damit du gleich den nächsten Artikel eintippen kannst. Solange etwas im Feld steht, heißt der Knopf oben rechts „Hinzufügen“. Ist das Feld leer, heißt er „Fertig“ und schließt das Fenster.',
    },
    {
      heading: 'Split',
      text: 'Die Karte oben zeigt, wer wem wie viel schuldet; der Pfeil zeigt zu der Person, die Geld bekommt. „Ausgleichen“ füllt Betrag und Richtung schon aus, du tippst nur noch auf „Eintragen“. Seid ihr quitt, steht dort „Ausgeglichen“.',
    },
    {
      heading: 'Beträge eingeben',
      text: 'Beträge mit Tausenderpunkt wie „1.234,50“ werden jetzt richtig gespeichert. Ist eine Eingabe nicht eindeutig, zum Beispiel „1,500“, nimmt die App sie nicht an und zeigt dir einen Hinweis. Schaut bei Gelegenheit nach, ob ältere hohe Beträge stimmen.',
    },
    {
      heading: 'Deine Finanzen',
      text: 'Kontostände und Summen werden jetzt aus allen deinen Buchungen berechnet, nicht mehr nur aus den letzten 100. Deshalb können sie anders aussehen als bisher.',
    },
  ],
  outro: [
    'Außerdem sieht die App aufgeräumter aus, mit neuen Farben, ruhigeren Abständen und einer dunklen Ansicht, die sich nach deinem Gerät richtet.',
    'Als Nächstes kommt der Monatsplan.',
  ],
  button: 'Alles klar',
}

/** Faellig, wenn es die Spalte gibt und diese Kennung noch nicht gesehen wurde.
 *  Fehlt die Spalte (SQL noch nicht ausgefuehrt), bleibt das Fenster still weg. */
export const isNoticeDue = (
  profile: { last_seen_notice?: string | null } | null,
  id: string = NOTICE.id,
) => !!profile && profile.last_seen_notice !== undefined && profile.last_seen_notice !== id
