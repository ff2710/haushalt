# Haushalts-App

Eine private WebApp für zwei Personen. Zwei Bereiche unter einem Dach:

- **Gemeinsam** — geteilte Einkaufsliste und Ausgabenverwaltung à la Splitwise. Beide sehen alles, Änderungen erscheinen dank Supabase Realtime sofort bei beiden.
- **Persönlich** — die eigenen Finanzen, pro Person strikt getrennt. Konten, Umsätze, Analyse, Planung. Was hier drin steht, sieht nur die jeweilige Person selbst (Postgres Row Level Security auf `owner_id`).

**Live:** [ff2710.github.io/haushalts-app](https://ff2710.github.io/haushalts-app)

Bauplan der weiteren Phasen: [`docs/all-in-one-plan.md`](docs/all-in-one-plan.md).

---

## Features

### Gemeinsam

**Einkaufsliste**
- Artikel mit Menge, Einheit, Laden und Kategorie erfassen
- Gruppieren nach Laden oder Kategorie; die Darstellung bleibt je Gerät gemerkt
- Antippen bearbeitet, Wischen löscht, mit Rückgängig
- Sortierung: Manuell per Drag-and-Drop, nach Datum oder Name
- Artikel abhaken und löschen

**Split** (gemeinsame Ausgaben)
- Ausgaben erfassen (Betrag, Beschreibung, Datum, wer bezahlt, wer profitiert)
- Live-Saldo: wer schuldet wem wie viel
- „Ausgleichen“ mit vorausgefülltem Betrag und Richtung, Verlauf nach Monaten

### Persönlich

**Übersicht** — Einnahmen, Ausgaben, Saldo und Gespart inkl. Sparquote für den gewählten Zeitraum, dazu die Monatsend-Prognose und der Budget-Stand je Kategorie.

**Analyse** — Sankey-Diagramm vom Einkommen über die Haupt- bis in die Unterkategorien, Donut darunter, Umschalter € / %, Zeitraum als Monat / Quartal / Jahr zum Blättern. Tippen auf einen Knoten zeigt die Buchungen, die darin stecken.

**Umsätze** — Schnellerfassung, Liste, Filter. CSV-Import mit regelbasierter Dubletten-Erkennung (gleicher Betrag + Datum ±3 Tage + normalisierter Text → Review, nie automatisch verworfen); jeder Import bleibt als Batch rückgängig machbar.

**Planung** — sechs Unteransichten:
- *Ziele* — 50/30/20 (Fixkosten / Freizeit / Sparen) gegen die Einnahmen gemessen
- *Kaskade* — konfigurierbare Stufen, die das prognostizierte Restgeld der Reihe nach verteilen
- *Töpfe* — Rücklagen mit Zielbetrag und Befüllreihenfolge
- *Schulden* — offene Beträge, monatliche Rate, Restlaufzeit als Fortschritt
- *Fixkosten* — wiederkehrende Ausgaben, Einnahmen und variable Schätzungen
- *Kategorien* — Haupt- und Unterkategorien, Farbe, Budget, Topf-Zuordnung

**Konten** — Giro, Tagesgeld, Depot etc.; Stand aus den Umsätzen gerechnet. Bargeld ist ein Sonderfall: der Stand wird eingetragen statt gebucht, optional aufgeteilt auf Orte.

### Übergreifend

**Einstellungen** (global im Header)
- Eigenes Profilbild und Name, Partner-Profil einsehen
- Läden, Kategorien und Einheiten verwalten
- **Backup jetzt** — kompletter Datenbestand als JSON-Datei in den Download-Ordner. Lädt seitenweise und prüft gegen die echte Zeilenzahl; lieber keine Datei als eine unvollständige, die sich für vollständig hält.
- Haushalt zurücksetzen

---

## Tech-Stack

React · TypeScript · Vite · Tailwind CSS · Supabase (Auth, PostgreSQL, Realtime, Storage) · GitHub Pages

Bewusst ohne Chart-Bibliothek: Sankey-Layout und Donut sind handgerechnet (`src/lib/sankeyLayout.ts`, `src/components/Personal/DonutChart.tsx`) und werden als eigenes SVG gerendert — im Stil der ebenfalls handgezeichneten Icons.

---

## Datenmodell

Zwei Sicherheitsmodelle nebeneinander, beide per RLS:

| | Tabellen | Policy |
|---|---|---|
| Gemeinsam | `settings`, `stores`, `categories`, `units`, `profiles`, `shopping_items`, `expenses`, `settlements` | `authenticated_all` — beide sehen alles |
| Persönlich | `pf_accounts`, `pf_cash_locations`, `pf_categories`, `pf_transactions`, `pf_import_batches`, `pf_fixed_costs`, `pf_recurring_income`, `pf_variable_estimates`, `pf_monthly_plan`, `pf_pots`, `pf_debts`, `pf_allocation_steps` | `owner_only` — `owner_id = auth.uid()` |

Schema: [`supabase/schema.sql`](supabase/schema.sql) (Gemeinsam) und [`supabase/schema-personal.sql`](supabase/schema-personal.sql) (Persönlich). Beide sind idempotent und rein additiv — mehrfaches Ausführen ist gefahrlos, bestehende Tabellen werden nie umgeschrieben.

---

## Lokaler Start

```bash
npm install
cp .env.example .env   # VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY eintragen
npm run dev
```

---

## Deployment

Push auf `main` → GitHub Actions baut und deployt automatisch auf GitHub Pages. Keine manuellen Schritte nötig.

Voraussetzungen (einmalig in den Repo-Settings):
- **Pages → Source:** "GitHub Actions"
- **Secrets → Actions:** `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY`
