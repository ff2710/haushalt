# CLAUDE.md — All-in-One Finanz- & Haushalts-App

Projektregeln für Claude Code in diesem Repo. Voller Bauplan: `docs/all-in-one-plan.md` (Phasen, Datenmodell, Reihenfolge). Diese Datei = Stack + Konventionen + nicht verhandelbare Regeln.

## Zweck

Ehemals reine „Haushalts-App", jetzt der **Bau-Stamm für die ultimative persönliche Finanz- & Haushalts-WebApp** — für Fidel, und nutzbar von Caro für ihre eigenen persönlichen Finanzen. Zwei Bereiche:

- **Gemeinsam** (geteilt, beide sehen alles): Einkaufsliste + gemeinsame Ausgaben/Saldo. Bestand.
- **Persönlich** (privat pro Person, RLS-isoliert): portierter Finanztracker — Konten, Spar-Kaskade, Budgets, Töpfe, Prognose, Abo-Tracker, Vermögen/ETF, Reports.

Der alte Finanztracker (`dev-workspace/finanztracker/`) ist reine **Logik-Quelle** zum Portieren, wird nicht weitergebaut.

**Stand (Dezember 2026):** Phasen 0–3 und die Backup-Funktion sind live (`main`). Auf den Branches `ux/umbau` und darauf `feat/monatsplan` liegen UI-Umbau und Monatsplan, noch nicht live. Eine Tab-Leiste: Einkauf · Split · Finanzen · Mehr. „Finanzen“ ist die Monatsübersicht mit dem Monatsplan (Kern); unter „Mehr“ liegt alles Weitere: Tracking (Buchungen, Analyse), Vermögen (Konten, Spartöpfe, Schulden) und „Hinter dem Plan“ (Einnahmen & Fixkosten, Verteilung, Kategorien & Budgets, Ziele 50/30/20). Phase 4 liegt auf Eis. Leitprinzip: Übersichtlichkeit der zentralen Optionen vor Funktionsumfang. Wer nie trackt, sieht nirgends leere Diagramme oder Warnungen. Details je Phase: `docs/all-in-one-plan.md` §4.

## Stack & Start

- **Frontend:** React + TypeScript + Vite + Tailwind. Animationen framer-motion, Drag&Drop dnd-kit.
- **Backend:** Supabase — Auth, Postgres, Realtime, Storage. Schema: `supabase/schema.sql` (Gemeinsam), `supabase/schema-personal.sql` (Persönlich, alles `pf_`), danach `supabase/schema-monatsplan.sql` (Monatsplan). SQL führt der Mensch im Supabase-Editor aus, vorher „Backup jetzt“.
- **Diagramme:** bewusst ohne Chart-Bibliothek. Sankey-Layout in `src/lib/sankeyLayout.ts`, Donut in `DonutChart.tsx`, gerendert als eigenes SVG — passend zu den handgezeichneten Icons in `ui/Icon.tsx`.
- **Start:** `npm install`, `.env` aus `.env.example` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`), `npm run dev`. Prüfen: `npm run lint` (Typen), `npm test` (Rechenlogik).
- **Test-Login:** Zugangsdaten für manuelle Funktionstests (localhost) in `docs/test-credentials.md` (gitignored, nicht im Repo).
- **Deploy:** Push auf `main` → GitHub Actions → GitHub Pages. Automatisch.
- **Sprache im UI:** Deutsch. Beträge in Euro, deutsches Zahlenformat.

## Konventionen

- **Hilfe:** alle Erklärtexte in `src/content/help.ts` (Fragezeichen über `components/Help/HelpButton`, Seite „Anleitung & Fragen“). Ändert sich ein Ablauf oder eine Beschriftung, den Text mit ändern.
- **Darstellung:** Hell/Dunkel über `data-theme` am `<html>` (`lib/theme.ts`, dieselbe Regel als Startskript in `index.html`). Dunkle Werte nur dort bzw. in `index.css` unter `[data-theme='dark']`, nie über `prefers-color-scheme` im CSS.
- **Bildschirm und Tastatur — eine Quelle, ein Rahmen:** Nur `src/lib/viewport.ts` misst den sichtbaren Ausschnitt. Alles, was über der App liegt, nutzt die CSS-Klasse `.frame` (plus `.frame-backdrop`), nie eigene `fixed inset-0`, `vh`/`dvh` oder `visualViewport`. Im Rahmen gilt: nie höher als er, Kopfzeile mit den Aktionen bleibt stehen, nur die Mitte scrollt und trägt `data-scroll`. `src/lib/viewportRules.test.ts` prüft das. Zum Messen auf einem echten Gerät die Adresse mit `?diagnose` aufrufen, in der App vom Home-Bildschirm in den Einstellungen fünfmal unten auf „Haushalt“ tippen. Änderungen hier immer auf einem echten iPhone testen.
- **Prüfen:** `npm run lint` (Typen), `npm test`.
- **Neuigkeiten-Fenster:** Text und Kennung in `src/content/whatsNew.ts`; neue Mitteilung = Text ersetzen und Kennung ändern. Gesehen wird in `profiles.last_seen_notice` gespeichert (`supabase/schema-neuigkeiten.sql`); ohne die Spalte bleibt das Fenster weg.
- Supabase ist die Quelle der Wahrheit; keine Geschäftslogik doppelt.
- **Gemeinsam-Tabellen:** RLS `authenticated_all` (Bestand: `settings`, `stores`, `categories`, `shopping_items`, `expenses`, `settlements`).
- **Persönlich-Tabellen:** Prefix `pf_`, Spalte `owner_id uuid not null references auth.users(id) default auth.uid()`, RLS `using (owner_id = auth.uid()) with check (owner_id = auth.uid())`. Bestand: `pf_accounts`, `pf_cash_locations`, `pf_categories`, `pf_transactions`, `pf_import_batches`, `pf_fixed_costs`, `pf_recurring_income`, `pf_variable_estimates`, `pf_monthly_plan`, `pf_plan_items`, `pf_pots`, `pf_debts`, `pf_allocation_steps`.
- **Fremdschlüssel zwischen `pf_`-Tabellen immer zusammengesetzt über `(owner_id, id)`.** FK-Prüfungen umgehen RLS; ein reiner FK auf `(id)` ließe sich mit einer fremden UUID unterlaufen.
- Das Frontend sendet `owner_id` **nie** selbst mit — der Default `auth.uid()` setzt sie serverseitig.
- Schema-Änderungen idempotent (`create table if not exists`, Policies `drop policy if exists` davor).
- Neue realtime-relevante Tabellen zur Publication + `replica identity full` hinzufügen (Muster siehe `schema.sql`).
- Datum ISO `YYYY-MM-DD`, Monat `YYYY-MM`.
- **Eine Aggregationskette, keine zweite Rechenstelle:** Buchung → Unterkategorie → Hauptkategorie → Topf (`pf_categories.planning_bucket`). Wer eine Topf-Summe braucht, holt sie aus `src/lib/buckets.ts`; Ist-Ansicht und Planung dürfen nicht getrennt rechnen, sonst driften die Zahlen auseinander.
- **UI-Bausteine statt Eigenbau:** `ui/Sheet` (Abbrechen links, bestätigende Aktion rechts, schließt erst nach Erfolg; Inhalt über `SheetHost`, Verwerfen-Rückfrage über `useDirty`), `ui/Page`, `ui/List` (`Group`, `Row`, `SwipeRow`), `ui/Fields`, `ui/Segmented`, `ui/Menu`, `ui/ActionSheet`, `ui/EmptyState`.
- **Farben und Schriftgrößen** nur über die Tokens (`tailwind.config.ts`, Werte für Hell/Dunkel in `index.css`). Keine festen Pixelgrößen.
- **Rückgängig** läuft app-weit über `lib/pending.ts`, nie über Timer in Ansichten. Schreibfunktionen der Contexts melden Erfolg zurück. **Löschregel:** einzelne Einträge sofort mit Rückgängig (`lib/deleteWithUndo.ts`); Konto, Kategorie, Laden, Einheit und Import mit Rückfrage, die die Folgen nennt.
- **Monatsplan:** gerechnet wird nur in `lib/plan.ts` und `lib/planView.ts` (reine Funktionen mit Tests), was der Kontostand-Check speichert in `lib/checkPayload.ts`. Zusammengesetzte Schreibvorgänge laufen über die Datenbankfunktionen `pf_save_plan`, `pf_save_check`, `pf_finish_project`, `pf_save_close`, `pf_book_close`, `pf_undo_close` — nie als Einzelschreiber nachbauen. Ist ein späterer Monat abgeschlossen, bleibt der frühere unveränderbar (sonst ließe sich Geld doppelt in Spartöpfe buchen).
- **Begriffe:** Buchung, Spartopf, Gruppe (50/30/20), Verteilung, Einnahmen & Fixkosten, Hauptkonto, Ausgleich.
- **Handeingaben von Geld** immer über `parseEuroInput` bzw. `ui/Fields` → `AmountRow`. `parseAmount` ist nur für den CSV-Import.
- **Summen nur aus vollständigen Daten:** Laden über `lib/fetchAll.ts`; bei `txError`/`loadError` keine Summe zeigen.
- **Neues anlegen:** überall der kleine graue Plus-Button (`ui/AddButton.tsx`), nie eine gestrichelte Ghost-Karte. Anlege-Dialoge sind kontextbestimmt — „+ Ausgaben-Kategorie" legt genau das an und fragt Typ/Elternteil nicht noch einmal ab.

## Nicht verhandelbar (bei Geld)

- **Bestandsdaten unantastbar:** Live-Daten der Gemeinsam-Tabellen (Einkaufsliste, `expenses`, `settlements` → Saldo/Schuldenstand) werden nie gelöscht/überschrieben. Alle Schema-Änderungen additiv & idempotent — kein `drop`/`rewrite` bestehender Tabellen/Spalten, keine destruktiven Migrationen. Vor der ersten Schema-Änderung Voll-Backup ziehen.
- Transaktionsbeträge **immer positiv**; Richtung über `type` (`income`|`expense`). Nie negativ in der DB.
- Dubletten-Erkennung **deterministisch/regelbasiert** (Betrag + Datum ±3 Tage + normalisierter Text), nie geraten. Verdächtiges → Review-Screen, Mensch entscheidet, nichts still doppelt/gelöscht.
- Löschen/Überschreiben nachvollziehbar: Import = rückgängig machbarer Batch (`pf_import_batches`).
- **RLS-Isolation strikt:** Privatdaten sieht die Partnerin nie. Kein Service-Role-Key im Frontend. Gegen Leaks testen (User B darf Zeilen von User A nie lesen).
- **Repo ist öffentlich:** Backups/Exporte mit echten Daten (Namen, E-Mails, Ausgaben) dürfen **nie** in den Repo-Baum. Außerhalb ablegen; `docs/backups/` ist gitignored. Gilt auch für „Backup jetzt" — die Funktion schreibt in den Download-Ordner des Browsers, nie ins Repo.
- **Backup:** Export-Funktion (kompletter Bestand als JSON) ist Pflichtteil, kein Nice-to-have. Gebaut in `src/lib/backup.ts` + `src/services/backupService.ts`, Einstiegspunkt Einstellungen → „Backup jetzt". Beim Erweitern um neue Tabellen: `ALL_TABLES` in `lib/backup.ts` mitpflegen, sonst fehlen sie stillschweigend. Und **nie `select('*')` ohne Seitenlogik** — PostgREST deckelt die Antwort serverseitig und meldet dabei keinen Fehler; eine so entstandene Datei behauptet vollständig zu sein und ist es nicht. Deshalb seitenweise laden und gegen `count: 'exact'` gegenprüfen.

## Review

Vor „fertig" je Feature-Häppchen den globalen `code-reviewer`-Agent über die Änderungen laufen lassen; er liest diese Datei als Projektregeln.
