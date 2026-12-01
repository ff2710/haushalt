// Alle Hilfetexte an EINER Stelle: die kleinen Fragezeichen und die Seite
// "Anleitung & Fragen" zeigen dieselben Texte. Aendert sich ein Ablauf oder
// eine Beschriftung in der App, gehoert der Text hier mit geaendert.
//
// Das Repo ist oeffentlich: keine echten Namen oder Betraege.

export interface HelpTopic {
  title: string
  /** Wofuer ist das? */
  what: string
  /** So nutzt du es im Alltag. */
  daily: string[]
  /** Womit es in der App zusammenhaengt. */
  related: HelpId[]
}

export type HelpId =
  | 'monatsplan' | 'proTag' | 'planen' | 'prioritaeten' | 'vorhaben' | 'sparen'
  | 'kontostand' | 'abschluss' | 'buchungen' | 'analyse' | 'konten' | 'spartoepfe'
  | 'schulden' | 'vorlagen' | 'verteilung' | 'kategorien' | 'ziele'

export const HELP: Record<HelpId, HelpTopic> = {
  monatsplan: {
    title: 'Der Monatsplan',
    what: 'Unter „Finanzen“ planst du jeden Monat einmal: Einnahmen minus Fixkosten, Prioritäten und Sparen ergibt deinen Puffer. Daraus siehst du, wie viel dir pro Tag zusätzlich bleibt. Mehr musst du nicht tun; alles Weitere ist freiwillig.',
    daily: [
      'Ab dem 25.: den nächsten Monat planen. Er ist aus dem laufenden vorausgefüllt. Prüf kurz die Beträge, dann „Sichern“.',
      'Zwischendurch: draufschauen. Wenn du wissen willst, was wirklich noch geht, trägst du deinen Kontostand ein.',
      'Am Monatsende: abschließen und sehen, was übrig geblieben ist.',
    ],
    related: ['planen', 'proTag', 'kontostand', 'abschluss'],
  },
  proTag: {
    title: 'Betrag pro Tag',
    what: '„Geplant pro Tag“ ist dein Puffer geteilt durch die Tage des Monats. Er hängt nur am Plan. „noch … pro Tag“ erscheint im laufenden Monat, sobald du einen Kontostand eingetragen hast, und rechnet mit diesem Stand.',
    daily: [
      'Der geplante Wert ist deine Orientierung für alles, was nicht schon im Plan steht.',
      'Der aktuelle Wert: Kontostand minus Rücklagen auf diesen Konten, plus noch erwartete Einnahmen, minus offene Fixkosten, Prioritäten und Sparsumme, minus schon eingegangenes Geld für den nächsten Monat. Das Ergebnis wird durch die Tage vom Eintragstag bis zum Monatsende geteilt, diese beiden mitgezählt.',
      'Er gilt für den Tag, an dem du den Stand eingetragen hast. Für einen frischen Wert trägst du den Stand neu ein.',
    ],
    related: ['kontostand', 'planen'],
  },
  planen: {
    title: 'Einen Monat planen',
    what: 'Beim ersten Mal füllt die App den Plan aus deinen Einnahmen, Fixkosten, Schätzposten und Kategorien vor. Jeder weitere neue Monat entsteht aus dem Plan davor. Erledigte Vorhaben werden nicht übernommen.',
    daily: [
      'Ab dem 25. bietet „Finanzen“ an, den nächsten Monat zu planen. Ändern kannst du einen Plan über „Ändern“ oben rechts.',
      'Beträge änderst du direkt in der Liste. Tipp auf einen Namen für Tag, Gruppe und mehr. Beim ersten Plan sind die Tage noch leer. In älteren Plänen, und in Plänen, die daraus entstanden sind, kann noch der 1. stehen: Stell echte Tage ein oder wähl „Kein Tag“.',
      'Was du in einem Plan änderst, gilt auch in den folgenden neuen Plänen weiter, bis du es wieder änderst oder sich bei „Einnahmen & Fixkosten“ der Betrag ändert.',
      'Soll ein Betrag aus „Einnahmen & Fixkosten“ nur diesen Monat anders sein, schalte beim Posten „Betrag nur in diesem Monat“ ein. Neue Pläne nehmen dann wieder den Betrag von dort; Tag und Gruppe bleiben. Ohne den Schalter steht an der Zeile, welchen Betrag neue Pläne nehmen.',
      'Bei selbst angelegten Posten heißt der Schalter „Nur in diesem Monat“: Sie fehlen dann im nächsten neuen Plan.',
      'Einen entfernten Posten aus „Einnahmen & Fixkosten“ schlagen neue Pläne nicht mehr vor. Unter „Nicht in diesem Plan“ nimmst du ihn mit einem Tipp wieder auf.',
      'Kommt Geld schon kurz vor Monatsbeginn, schalte bei der Einnahme „Kommt schon im Vormonat“ ein.',
      'Erst „Sichern“ speichert.',
    ],
    related: ['prioritaeten', 'sparen', 'vorlagen'],
  },
  prioritaeten: {
    title: 'Prioritäten',
    what: 'Das sind deine Lebensbereiche, zum Beispiel Freunde, Reisen oder Hobbys. Jeder bekommt einen Betrag für den Monat. Dieses Geld ist reserviert und zählt nicht zum Puffer.',
    daily: [
      'Eigene Bereiche legst du beim Planen über das Plus an.',
      'Gebuchte Ausgaben dieses Monats zählen gegen den Bereich, dessen Kategorie sie haben, Unterkategorien eingeschlossen. Welche Kategorie das ist, steht im Bereich unter „Zählt Buchungen aus“. Gehören zur selben Kategorie Fixkosten oder erledigte Vorhaben, werden Buchungen zuerst damit verrechnet.',
      'Ohne Buchungen weiß die App nicht, was du aus einem Bereich schon ausgegeben hast. Dann bleibt der volle Betrag reserviert.',
      '„Betrag aufgebraucht“ hakst du beim Kontostand nur an, wenn aus dem Bereich in diesem Monat wirklich nichts mehr kommt.',
    ],
    related: ['vorhaben', 'buchungen', 'kategorien'],
  },
  vorhaben: {
    title: 'Vorhaben',
    what: 'Etwas Bestimmtes, das du in einem Bereich vorhast, etwa Karten oder ein Ausflug. Ein Vorhaben kommt zum Monatsbetrag des Bereichs dazu.',
    daily: [
      'Leg es beim Planen im Bereich an, auf Wunsch mit Datum.',
      'Zahlt ein Spartopf einen Teil, schalte „Teil aus einem Spartopf“ ein. Solange das Vorhaben offen ist, ist nur der Rest reserviert. Den Teil aus dem Topf überweist du selbst. Holst du ihn schon vor dem Bezahlen auf ein Konto, das du mitzählst, schalte den Topf beim Kontostand unter „Rücklagen“ ein, sonst gilt der Anteil als frei.',
      'Ist es erledigt, tipp in der Übersicht auf den Bereich und dann auf den Kreis. Du kannst den tatsächlichen Betrag eintragen und den Stand des Spartopfs um den Anteil senken lassen. Wieder öffnen nimmt das zurück.',
      'Offene Vorhaben wandern mit, wenn der nächste Plan neu angelegt wird; ein vergangenes Datum entfällt. Erledigst du eines danach noch im alten Monat, entfern es im neuen Plan. Ist der nächste Plan schon gespeichert, kommt nichts von allein dazu.',
    ],
    related: ['prioritaeten', 'spartoepfe'],
  },
  sparen: {
    title: 'Sparen',
    what: 'Ein fester Betrag, den du diesen Monat zurücklegen willst, mit einem Überweisungstag. Er wird abgezogen, bevor der Puffer entsteht.',
    daily: [
      'Trag Betrag und Tag beim Planen ein. Das Geld überweist du selbst, die App bewegt nichts.',
      'Wie sich die Summe verteilen ließe, zeigt „Mehr → Verteilung der Sparsumme“.',
    ],
    related: ['verteilung', 'spartoepfe', 'kontostand'],
  },
  kontostand: {
    title: 'Kontostand eintragen',
    what: 'Damit rechnet die App aus, was für den Rest des Monats frei ist. Buchungen sind dafür nicht nötig, machen den Wert aber genauer.',
    daily: [
      'Trag den aktuellen Stand aus deiner Banking-App ein. Beim ersten Mal ist dein Hauptkonto vorgeschlagen, danach deine letzte Auswahl; weitere Konten stehen unter „Weitere Konten“. Bei einer Kreditkarte trägst du den offenen Betrag ein, er wird abgezogen. Ein Konto im Minus markierst du mit „Im Minus“.',
      'Unter „Rücklagen auf diesen Konten“ stehen deine Spartöpfe. Was eingeschaltet ist, zählt nicht als frei. Hat ein Topf ein Konto, richtet sich der Schalter danach, ob du das Konto mitzählst. Änderst du ihn dort, merkt sich die App deine Wahl, solange der Topf an diesem Konto hängt. Ohne Konto ist er beim ersten Mal an, danach wie zuletzt. Liegt das Geld woanders, schalte ihn aus.',
      'Wähl möglichst jeden Monat dieselben Konten.',
      'Prüf alle Haken. Die App hakt nach den Tagen im Plan vor. Ohne Tag bleiben Fixkosten und Sparen offen, und Einnahmen gelten als schon eingegangen.',
      '„Schon abgebucht“: Ohne Haken bleibt der Betrag reserviert. Das gilt auch für Schätzposten, bei denen du den Haken herausnimmst, solange das Geld noch nicht ausgegeben ist.',
      '„Schon eingegangen“: Ohne Haken rechnet die App damit, dass das Geld noch kommt. Ist es schon auf dem Konto, setz unbedingt den Haken, sonst zählt es doppelt. Bei Geld für den nächsten Monat würde es sonst als frei gelten. Dort erscheint es nur, wenn bei der Einnahme „Kommt schon im Vormonat“ eingeschaltet ist.',
      'Hast du aus einem Bereich schon etwas ausgegeben, aber nicht gebucht, bleibt trotzdem der ganze Bereich reserviert. Der Tageswert ist dann eher zu niedrig. Ist er negativ, reicht das Geld nach dieser Rechnung nicht.',
    ],
    related: ['proTag', 'konten', 'abschluss'],
  },
  abschluss: {
    title: 'Monat abschließen',
    what: 'Ab dem letzten Tag eines Monats kannst du ihn abschließen und siehst, was übrig ist. Nicht Ausgegebenes aus den Prioritäten und offene Vorhaben zählen dabei als übrig.',
    daily: [
      'Findest du keinen Knopf dafür, blätter oben links auf den Monat und tipp dort auf „… abschließen“. Anfang des Monats wird der Vormonat nur dann direkt angeboten, wenn du dort einen Kontostand eingetragen hattest.',
      'Trag den Stand vom Monatsletzten ein, nicht den von einem späteren Tag, und nimm dieselben Konten wie sonst.',
      'Was übrig ist, bleibt auf dem Konto. Wenn du magst, legst du den ganzen übrigen Betrag mit einem Tipp in einen Spartopf. Die App erhöht nur dessen Stand.',
      'Überweisen musst du selbst. Bleibt das Geld auf einem Konto, das du beim Kontostand mitzählst, lass den Spartopf dort unter „Rücklagen“ eingeschaltet. Sonst gilt es weiter als frei, und du könntest es ein zweites Mal in einen Topf legen.',
      'Geld, das schon vorher da war, zeigt die App getrennt. Gibt es keinen vergleichbaren früheren Monatsendstand, etwa beim ersten Abschluss oder bei einem Stand von vor der Rücklagen-Funktion, kennt sie diesen Betrag nicht; dann trägst du selbst ein, wie viel in den Topf soll.',
      'Einen Abschluss kannst du zurücknehmen. Ist ein späterer Monat schon abgeschlossen, nimmst du zuerst dessen Abschluss zurück.',
    ],
    related: ['kontostand', 'spartoepfe'],
  },
  buchungen: {
    title: 'Buchungen',
    what: 'Einzelne Einnahmen und Ausgaben. Buchen ist freiwillig; der Monatsplan funktioniert auch ohne.',
    daily: [
      'Über das Plus erfasst du eine Buchung. Mit einer Kategorie zählt eine Ausgabe gegen den passenden Bereich im Plan.',
      'Statt zu tippen kannst du eine CSV-Datei aus deinem Online-Banking importieren. Mögliche Doppelte zeigt die App vorher an, du entscheidest. Den letzten Import kannst du komplett zurücknehmen.',
      'Importierte Buchungen haben noch keine Kategorie. Gib ihnen eine, sonst zählen sie gegen keinen Bereich.',
      'Zum Löschen wischst du eine Zeile nach links. Kurz danach lässt sich das rückgängig machen.',
    ],
    related: ['kategorien', 'prioritaeten', 'analyse'],
  },
  analyse: {
    title: 'Analyse',
    what: 'Zeigt anhand deiner Buchungen, wohin dein Geld geflossen ist, nach Monat, Quartal oder Jahr. Ohne Buchungen gibt es hier nichts auszuwerten.',
    daily: [
      '„Gespart“ ist der Saldo aus Einnahmen und Ausgaben, dazu das, was du in Kategorien der Gruppe „Sparen“ angelegt hast.',
      'Tipp im Geldfluss oder in der Liste auf eine Kategorie. Am Handy zeigt der Geldfluss zuerst ihre Unterkategorien, falls es welche gibt; sonst siehst du die Buchungen dahinter.',
    ],
    related: ['buchungen', 'kategorien', 'ziele'],
  },
  konten: {
    title: 'Konten',
    what: 'Deine Konten und dein Bargeld. Bei Bankkonten ist der Stand nur die Summe der Buchungen in der App, ohne früheres Guthaben. Bargeld zählst du selbst und trägst es ein, wenn du magst nach Orten getrennt.',
    daily: [
      'Markier dein Alltagskonto als „Hauptkonto“. Es wird beim ersten Kontostand-Eintrag vorgeschlagen.',
      'Ein „Gemeinschaftskonto“ zählt beim Kontostand nicht zu deinem Geld. Deinen Beitrag dazu planst du am besten als Fixkosten. Schalte dann in der „Verteilung der Sparsumme“ eine Stufe für denselben Beitrag, etwa „Gemeinsam-Pauschale“, auf nicht aktiv.',
      'Buchst du nicht alles, weicht der Stand hier von der Bank ab. Für den Monatsplan ist das egal, dort zählt der Stand, den du einträgst.',
    ],
    related: ['kontostand', 'buchungen', 'vorlagen'],
  },
  spartoepfe: {
    title: 'Spartöpfe',
    what: 'Rücklagen für bestimmte Zwecke, zum Beispiel Notgroschen oder Urlaub. Ein Spartopf ist ein Merkzettel: Den Stand pflegst du, echte Konten bewegt die App nicht.',
    daily: [
      'Leg Name und Stand fest, auf Wunsch auch ein Ziel.',
      'Die App ändert den Stand nur, wenn du bei einem erledigten Vorhaben den Anteil abziehen lässt oder das zurücknimmst, und wenn du beim Monatsabschluss etwas hineinlegst oder zurückholst.',
      'Trag beim Topf ein, auf welchem Konto das Geld liegt. Dann weiß der Kontostand-Eintrag, ob er es abziehen muss.',
    ],
    related: ['vorhaben', 'abschluss', 'verteilung'],
  },
  schulden: {
    title: 'Schulden',
    what: 'Beträge, die du abbezahlst. Mit einer monatlichen Rate rechnet die App hoch, wann du fertig bist.',
    daily: [
      'Wenn du etwas zurückgezahlt hast, erhöhst du „Schon getilgt“ selbst.',
      'Soll die Rate in deinem Monatsplan stehen, plan sie als Fixkosten oder rechne sie in deine Sparsumme ein, aber nicht beides. Planst du sie als Fixkosten, schalte die Stufe für Schulden in der „Verteilung der Sparsumme“ auf nicht aktiv.',
    ],
    related: ['verteilung', 'vorlagen'],
  },
  vorlagen: {
    title: 'Einnahmen & Fixkosten',
    what: 'Deine regelmäßigen Einnahmen, festen Ausgaben und Schätzposten. Daraus füllt die App neue Monatspläne vor.',
    daily: [
      'Änderst du hier einen Betrag, übernimmt ihn der nächste neu angelegte Plan. Pausierst oder löschst du einen Eintrag, fehlt er dort. Name, Kategorie und Gruppe bereits geplanter Posten bleiben. Gespeicherte Pläne ändern sich nicht.',
      'Posten, die du aus einem Plan entfernt hast, stehen beim Planen unter „Nicht in diesem Plan“. Von allein kommen sie nicht zurück.',
      'Die App erkennt nicht, ob ein selbst im Plan angelegter Posten derselbe ist wie ein neuer Eintrag hier. Trägst du ihn nach, lösch im nächsten Plan den von Hand angelegten, sonst zählt er doppelt.',
      'Einen Tag kann man hier nicht eintragen; im Plan ist er zuerst leer. Stell ihn dort ein, er wird in die nächsten Pläne übernommen. Verteilte Quartals- oder Jahreskosten, die gar nicht monatlich abgebucht werden, kannst du ohne Tag lassen.',
      'Schätzposten sind grobe Beträge für Ausgaben, die schwanken. Beim Kontostand zählen sie wie Fixkosten. Ist das Geld noch nicht ausgegeben, lass den Haken weg.',
    ],
    related: ['planen', 'kontostand'],
  },
  verteilung: {
    title: 'Verteilung der Sparsumme',
    what: 'Eine Vorschau: In welcher Reihenfolge würde sich deine Sparsumme aus dem Plan auf Stufen wie Schulden oder Spartöpfe verteilen? Es wird nichts gebucht.',
    daily: [
      'Ohne Monatsplan rechnet die Seite mit einer Prognose aus Einnahmen, Fixkosten und Schätzposten.',
      'Steht ein Posten schon bei den Fixkosten, schalte bei der Stufe dafür „Aktiv“ aus, sonst wird er hier ein zweites Mal abgezogen.',
      'Was eine Stufe nicht bekommt, bleibt sichtbar offen.',
    ],
    related: ['sparen', 'spartoepfe', 'schulden'],
  },
  kategorien: {
    title: 'Kategorien & Budgets',
    what: 'Ordnen deine Buchungen. Jeder Lebensbereich im Plan hängt an einer Ausgaben-Hauptkategorie.',
    daily: [
      'Unterkategorien helfen beim Auswerten; im Plan zählen sie zu ihrer Hauptkategorie.',
      'Ein Monatsbudget zeigt hier, wie viel davon schon gebucht ist, bei einer Hauptkategorie mit ihren Unterkategorien. Nur beim allerersten Plan dient es als Vorschlag, abzüglich der Fixkosten dieser Kategorie. Spätere Änderungen ändern keinen Plan.',
      'Die Gruppe (Fixkosten, Freizeit, Sparen) brauchst du für die Ziele 50/30/20.',
    ],
    related: ['prioritaeten', 'buchungen', 'ziele'],
  },
  ziele: {
    title: 'Ziele 50/30/20',
    what: 'Eine Faustregel: rund die Hälfte des Einkommens für Fixes, 30 Prozent für Freizeit, 20 Prozent zum Sparen. Gemessen wird an deinen gebuchten Einnahmen und Ausgaben.',
    daily: [
      'Gib deinen Ausgaben-Hauptkategorien eine Gruppe, das geht direkt auf dieser Seite.',
      'Ohne gebuchtes Einkommen gibt es keine Anteile.',
    ],
    related: ['kategorien', 'buchungen'],
  },
}

export const FIRST_STEPS: string[] = [
  'Optional vorab: unter „Mehr → Einnahmen & Fixkosten“ eintragen, was jeden Monat kommt und geht, und unter „Mehr → Konten“ dein Hauptkonto markieren.',
  'Unter „Finanzen“ auf „Plan erstellen“ tippen, Beträge prüfen, Tage eintragen, „Sichern“.',
  'Wann immer du willst: „Kontostand eintragen“ und die Haken prüfen.',
  'Ab dem 25. den nächsten Monat planen, am Monatsende den alten abschließen.',
]

export const FAQ: { question: string; answer: string }[] = [
  {
    question: 'Muss ich jede Ausgabe eintragen?',
    answer: 'Nein. Plan und Kontostand reichen. Ohne Buchungen bleiben deine Prioritäten aber voll reserviert, auch wenn du schon etwas davon ausgegeben hast. Mit Buchungen wird der Tageswert genauer, und du siehst, wohin dein Geld geht.',
  },
  {
    question: 'Kann die andere Person im Haushalt meine Finanzen sehen?',
    answer: 'In der App nicht: Alles unter „Finanzen“ und „Mehr“ sieht nur dein eigenes Konto. Wer die Datenbank oder die Sicherungen verwaltet, kann technisch an Daten kommen.',
  },
  {
    question: 'Fließen die gemeinsamen Ausgaben aus „Split“ in meinen Plan?',
    answer: 'Nein, die beiden Bereiche sind getrennt. Plane deinen Anteil an gemeinsamen Kosten selbst, zum Beispiel als Fixkosten. Zahlst du ohnehin auf ein Gemeinschaftskonto ein, aus dem diese Kosten bezahlt werden, plane dasselbe Geld nicht zweimal.',
  },
  {
    question: 'Warum wirkt der Tagesbetrag zu niedrig?',
    answer: 'Offene Fixkosten, Prioritäten, die Sparsumme und eingeschaltete Rücklagen sind reserviert, schon eingegangenes Geld für den nächsten Monat wird abgezogen. Prüf, ob alles Bezahlte abgehakt ist und ob unter „Rücklagen“ nur Töpfe an sind, deren Geld auf den gezählten Konten liegt. Ausgaben aus Prioritäten, die du nicht gebucht hast, werden praktisch doppelt berücksichtigt: Der Kontostand ist schon niedriger, der Bereich bleibt voll reserviert.',
  },
  {
    question: 'Warum wirkt der Tagesbetrag zu hoch?',
    answer: 'Prüf: Ist unter „Schon abgebucht“ etwas abgehakt, das noch nicht abgebucht ist? Fehlt unter „Schon eingegangen“ ein Haken bei Geld, das schon da ist? Ist unter „Rücklagen“ ein Spartopf ausgeschaltet, dessen Geld auf einem gezählten Konto liegt? Fehlt „Im Minus“ oder die Kreditkarte? Ist ein Bereich als aufgebraucht abgehakt, aus dem noch Ausgaben kommen? Fehlt ein Posten im Plan?',
  },
  {
    question: 'Ich habe meine Fixkosten geändert, im Plan steht noch der alte Betrag.',
    answer: 'Gespeicherte Pläne ändern sich nicht von allein; passe sie über „Ändern“ an. Neu angelegte Pläne übernehmen den neuen Betrag, außer bei Posten, die du aus einem Plan entfernt hattest. Die findest du beim Planen unter „Nicht in diesem Plan“.',
  },
  {
    question: 'Kann ich zwischen heller und dunkler Ansicht wechseln?',
    answer: 'Ja, in den Einstellungen unter „Darstellung“: „Automatisch“ folgt deinem Gerät, „Hell“ und „Dunkel“ bleiben fest. Die Wahl gilt nur für dieses Gerät.',
  },
  {
    question: 'Bewegt die App echtes Geld?',
    answer: 'Nein. Sie rechnet und merkt sich Stände. Überweisen musst du immer selbst.',
  },
  {
    question: 'Ich habe etwas versehentlich gelöscht.',
    answer: 'Bei einzelnen Einträgen wie Buchungen oder Fixkosten erscheint kurz „Rückgängig“. Bei Konten, Kategorien, Importen und Spartöpfen, an denen etwas hängt, fragt die App vorher nach. Was du im Plan entfernst, kannst du nur verwerfen, solange du nicht gesichert hast. „Backup jetzt“ in den Einstellungen speichert deine Daten als Datei; in der App wieder einspielen lässt sie sich nicht.',
  },
]
