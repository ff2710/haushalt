-- ============================================================================
-- Neuigkeiten-Fenster: welche Mitteilung hat eine Person zuletzt gesehen?
--
-- REIN ADDITIV und IDEMPOTENT: eine neue, leere Spalte an public.profiles.
-- Bestehende Zeilen und Zugriffsregeln bleiben, wie sie sind — die vorhandenen
-- Regeln gelten auch fuer die neue Spalte (lesen: angemeldet; aendern: nur das
-- eigene Profil). Die bisher veroeffentlichte App funktioniert unveraendert.
--
-- Solange diese Datei nicht ausgefuehrt ist, zeigt die App das Fenster nicht an.
-- VORHER: in der App "Backup jetzt" ausfuehren.
-- ============================================================================

alter table public.profiles add column if not exists last_seen_notice text;
