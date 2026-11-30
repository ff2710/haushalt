-- ============================================================================
-- Monatsplan (Erweiterung des Persoenlich-Bereichs)
--
-- Voraussetzung: schema-personal.sql wurde bereits ausgefuehrt.
--
-- REIN ADDITIV und IDEMPOTENT: neue Spalten an pf_monthly_plan, eine neue
-- Tabelle pf_plan_items, neue Funktionen. Keine Gemeinsam-Tabelle wird
-- angefasst, keine bestehende Spalte geaendert oder geloescht. Die vorher
-- veroeffentlichte App-Version funktioniert damit unveraendert weiter.
--
-- Alles laeuft in EINER Transaktion: schlaegt irgendetwas fehl, bleibt die
-- Datenbank so, wie sie war.
--
-- VORHER: in der App "Backup jetzt" ausfuehren.
-- ============================================================================

begin;

-- Ziele fuer die zusammengesetzten Fremdschluessel (siehe schema-personal.sql:
-- Fremdschluessel-Pruefungen umgehen RLS, deshalb immer ueber owner_id).
create unique index if not exists pf_pots_owner_id_key
  on public.pf_pots(owner_id, id);
create unique index if not exists pf_monthly_plan_owner_id_key
  on public.pf_monthly_plan(owner_id, id);

-- ---------------------------------------------------------------------------
-- 1. pf_monthly_plan: Kontostand-Check und Monatsabschluss
--    check_accounts ist eine Momentaufnahme der eingetragenen Staende.
--    check_early haelt die Haken fuer schon eingegangenes Geld des
--    Folgemonats. close_free und close_carried duerfen negativ sein.
-- ---------------------------------------------------------------------------
alter table public.pf_monthly_plan add column if not exists check_date date;
-- Zeitpunkt des Eintrags: was danach passiert, steckt noch nicht darin.
alter table public.pf_monthly_plan add column if not exists checked_at timestamptz;
alter table public.pf_monthly_plan
  add column if not exists check_accounts jsonb not null default '[]'::jsonb;
alter table public.pf_monthly_plan
  add column if not exists check_early jsonb not null default '{}'::jsonb;
-- Zaehlt jedes Speichern des Plans: ein veralteter Stand darf nicht
-- ueberschreiben.
alter table public.pf_monthly_plan add column if not exists revision integer not null default 0;
-- Vorlagen, die bewusst nicht in diesem Plan stehen.
alter table public.pf_monthly_plan
  add column if not exists dismissed_sources jsonb not null default '[]'::jsonb;
alter table public.pf_monthly_plan add column if not exists close_date date;
alter table public.pf_monthly_plan add column if not exists close_free numeric(12,2);
alter table public.pf_monthly_plan add column if not exists close_carried numeric(12,2);
alter table public.pf_monthly_plan add column if not exists close_pot_id uuid;
alter table public.pf_monthly_plan add column if not exists close_pot_amount numeric(12,2);

do $$
begin
  alter table public.pf_monthly_plan
    add constraint pf_monthly_plan_check_shape check (
      jsonb_typeof(check_accounts) = 'array' and jsonb_typeof(check_early) = 'object'
      and jsonb_typeof(dismissed_sources) = 'array'
    );
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.pf_monthly_plan
    add constraint pf_monthly_plan_close_pot_amount_check
    check (close_pot_amount is null or close_pot_amount > 0);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.pf_monthly_plan
    add constraint pf_monthly_plan_close_pot_fk
    foreign key (owner_id, close_pot_id)
    references public.pf_pots(owner_id, id)
    on delete set null (close_pot_id);
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- 2. pf_plan_items: die Posten eines Monatsplans
--    kind: income | fixed | area (Lebensbereich) | project (Vorhaben) | saving
--    Betraege sind immer >= 0; die Richtung steckt in kind.
-- ---------------------------------------------------------------------------
create table if not exists public.pf_plan_items (
  id                   uuid primary key default gen_random_uuid(),
  owner_id             uuid not null references auth.users(id) on delete cascade default auth.uid(),
  plan_id              uuid not null,
  kind                 text not null check (kind in ('income','fixed','area','project','saving')),
  name                 text not null,
  amount               numeric(12,2) not null default 0 check (amount >= 0),
  day                  smallint check (day is null or day between 1 and 31),
  day_prev_month       boolean not null default false,
  group_name           text not null default '',
  one_off              boolean not null default false,
  category_id          uuid,
  parent_id            uuid,
  pot_id               uuid,
  pot_amount           numeric(12,2) check (pot_amount is null or pot_amount >= 0),
  planned_date         date,
  source_fixed_cost_id uuid,
  source_income_id     uuid,
  source_estimate_id   uuid,
  source_amount        numeric(12,2),
  settled              boolean,
  done                 boolean not null default false,
  done_at              timestamptz,
  actual_amount        numeric(12,2) check (actual_amount is null or actual_amount >= 0),
  -- Was beim Erledigen tatsaechlich vom Spartopf abgezogen wurde, und von
  -- welchem. Nur pf_finish_project schreibt diese beiden Spalten.
  pot_booked_amount    numeric(12,2) check (pot_booked_amount is null or pot_booked_amount > 0),
  pot_booked_pot_id    uuid,
  position             double precision not null default 0,
  created_at           timestamptz not null default now(),

  constraint pf_plan_items_project_has_area
    check ((kind = 'project') = (parent_id is not null))
);

create unique index if not exists pf_plan_items_owner_id_key
  on public.pf_plan_items(owner_id, id);
create index if not exists pf_plan_items_owner_plan_idx
  on public.pf_plan_items(owner_id, plan_id, position);
create unique index if not exists pf_plan_items_owner_plan_id_key
  on public.pf_plan_items(owner_id, plan_id, id);

do $$
begin
  alter table public.pf_plan_items add constraint pf_plan_items_plan_fk
    foreign key (owner_id, plan_id)
    references public.pf_monthly_plan(owner_id, id) on delete cascade;
exception when duplicate_object then null;
end $$;

-- deferrable: beim Speichern duerfen Vorhaben vor ihrem Bereich eintreffen.
do $$
begin
  alter table public.pf_plan_items add constraint pf_plan_items_parent_fk
    foreign key (owner_id, plan_id, parent_id)
    references public.pf_plan_items(owner_id, plan_id, id) on delete cascade
    deferrable initially deferred;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.pf_plan_items add constraint pf_plan_items_category_fk
    foreign key (owner_id, category_id)
    references public.pf_categories(owner_id, id) on delete set null (category_id);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.pf_plan_items add constraint pf_plan_items_pot_fk
    foreign key (owner_id, pot_id)
    references public.pf_pots(owner_id, id) on delete set null (pot_id);
exception when duplicate_object then null;
end $$;

-- source_*_id sind bewusst KEINE Fremdschluessel: sie merken nur, aus welcher
-- Vorlage ein Posten entstand. Wird die Vorlage geloescht, muss die id stehen
-- bleiben — sonst liefe der Posten als selbst angelegter ewig weiter.

-- Je Plan und Kategorie hoechstens ein Lebensbereich: zwei wuerden dieselbe
-- Buchung doppelt gegen den Plan rechnen.
create unique index if not exists pf_plan_items_one_area_per_category
  on public.pf_plan_items(owner_id, plan_id, category_id)
  where kind = 'area' and category_id is not null;

do $$
begin
  alter table public.pf_plan_items add constraint pf_plan_items_booked_pot_fk
    foreign key (owner_id, pot_booked_pot_id)
    references public.pf_pots(owner_id, id) on delete set null (pot_booked_pot_id);
exception when duplicate_object then null;
end $$;

alter table public.pf_plan_items enable row level security;
drop policy if exists "owner_only" on public.pf_plan_items;
create policy "owner_only" on public.pf_plan_items
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

do $$
begin
  alter publication supabase_realtime add table public.pf_plan_items;
exception when duplicate_object then null;
end $$;
alter table public.pf_plan_items replica identity full;

-- ---------------------------------------------------------------------------
-- 3. Funktionen. Alle "security invoker": RLS gilt, jede Person erreicht nur
--    ihre eigenen Zeilen. Jede Funktion ist eine Transaktion — es entsteht nie
--    ein halb gespeicherter Plan und nie eine halbe Buchung.
-- ---------------------------------------------------------------------------

-- Plan eines Monats speichern. Haken und Erledigt-Zustand bleiben erhalten.
-- p_base_revision: Stand, auf dem bearbeitet wurde; null = den Plan darf es
-- noch nicht geben.
create or replace function public.pf_save_plan(
  p_month text, p_base_revision integer, p_items jsonb, p_dismissed jsonb,
  p_planned_income numeric, p_planned_expense numeric
) returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  v_plan uuid;
  v_revision integer;
  v_count integer;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'p_items muss eine nicht leere Liste sein' using errcode = 'invalid_parameter_value';
  end if;

  select id, revision into v_plan, v_revision
    from public.pf_monthly_plan
   where year_month = p_month and owner_id = auth.uid()
     for update;

  if v_plan is null then
    if p_base_revision is not null then
      raise exception 'plan_changed' using errcode = 'check_violation';
    end if;
    -- Legt ein zweites Geraet gleichzeitig an, greift der Unique-Index.
    insert into public.pf_monthly_plan (year_month, planned_income, planned_expense, dismissed_sources)
    values (p_month, p_planned_income, p_planned_expense, p_dismissed)
    returning id into v_plan;
  else
    if p_base_revision is distinct from v_revision then
      raise exception 'plan_changed' using errcode = 'check_violation';
    end if;
    update public.pf_monthly_plan
       set planned_income = p_planned_income, planned_expense = p_planned_expense,
           dismissed_sources = p_dismissed, revision = revision + 1
     where id = v_plan;
  end if;

  -- Ein Vorhaben mit Abbuchung darf nicht verschwinden oder zu etwas anderem
  -- werden: sonst gaebe es keinen Weg zurueck. Erst wieder oeffnen.
  if exists (
    select 1 from public.pf_plan_items i
     where i.plan_id = v_plan and i.pot_booked_amount is not null
       and not exists (
         select 1 from jsonb_array_elements(p_items) x
          where (x->>'id')::uuid = i.id and x->>'kind' = 'project')
  ) then
    raise exception 'project_booked' using errcode = 'check_violation';
  end if;

  -- Erst alle Zuordnungen loesen: sonst scheitert ein Tausch zwischen zwei
  -- Bereichen am Index "ein Bereich je Kategorie". Das Speichern darunter setzt
  -- sie neu.
  update public.pf_plan_items set category_id = null
   where plan_id = v_plan and kind = 'area';

  insert into public.pf_plan_items as t (
    id, plan_id, kind, name, amount, day, day_prev_month, group_name, one_off,
    category_id, parent_id, pot_id, pot_amount, planned_date,
    source_fixed_cost_id, source_income_id, source_estimate_id, source_amount, position
  )
  select
    x.id, v_plan, x.kind, x.name, x.amount, x.day, x.day_prev_month, x.group_name, x.one_off,
    x.category_id, x.parent_id, x.pot_id, x.pot_amount, x.planned_date,
    x.source_fixed_cost_id, x.source_income_id, x.source_estimate_id, x.source_amount, x.position
  from jsonb_to_recordset(p_items) as x(
    id uuid, kind text, name text, amount numeric, day smallint, day_prev_month boolean,
    group_name text, one_off boolean, category_id uuid, parent_id uuid, pot_id uuid,
    pot_amount numeric, planned_date date, source_fixed_cost_id uuid, source_income_id uuid,
    source_estimate_id uuid, source_amount numeric, "position" double precision
  )
  on conflict (id) do update set
    kind = excluded.kind, name = excluded.name, amount = excluded.amount,
    day = excluded.day, day_prev_month = excluded.day_prev_month,
    group_name = excluded.group_name, one_off = excluded.one_off,
    category_id = excluded.category_id, parent_id = excluded.parent_id,
    pot_id = excluded.pot_id, pot_amount = excluded.pot_amount,
    planned_date = excluded.planned_date,
    source_fixed_cost_id = excluded.source_fixed_cost_id,
    source_income_id = excluded.source_income_id,
    source_estimate_id = excluded.source_estimate_id,
    source_amount = excluded.source_amount, "position" = excluded."position"
  where t.plan_id = v_plan;

  -- Eine uebersprungene Zeile (id gehoert zu einem anderen Plan) waere still
  -- verloren — lieber alles abbrechen.
  get diagnostics v_count = row_count;
  if v_count <> jsonb_array_length(p_items) then
    raise exception 'plan_items_conflict' using errcode = 'check_violation';
  end if;

  -- Loeschen NACH dem Speichern: ein verschobenes Vorhaben haengt dann schon
  -- am neuen Bereich und wird vom Cascade des alten nicht mitgerissen.
  delete from public.pf_plan_items i
   where i.plan_id = v_plan
     and not exists (select 1 from jsonb_array_elements(p_items) x where (x->>'id')::uuid = i.id);

  return v_plan;
end $$;

-- Vorhaben erledigen bzw. wieder oeffnen, auf Wunsch mit Abzug vom Spartopf.
-- Eine fruehere Abbuchung wird immer zuerst zurueckgenommen, deshalb kann
-- nichts doppelt abgezogen werden.
create or replace function public.pf_finish_project(
  p_item uuid, p_done boolean, p_actual numeric, p_book_pot boolean
) returns void
language plpgsql security invoker set search_path = public
as $$
declare
  v_item public.pf_plan_items%rowtype;
  v_book numeric(12,2);
  v_have numeric(12,2);
begin
  select * into v_item from public.pf_plan_items
   where id = p_item and kind = 'project' for update;
  if not found then
    raise exception 'Vorhaben nicht gefunden' using errcode = 'no_data_found';
  end if;

  -- Erstattet wird immer an den Topf, von dem abgebucht wurde.
  if v_item.pot_booked_amount is not null and v_item.pot_booked_pot_id is not null then
    update public.pf_pots
       set current_amount = current_amount + v_item.pot_booked_amount
     where id = v_item.pot_booked_pot_id;
  end if;

  v_book := null;
  if p_done and p_book_pot and v_item.pot_id is not null and coalesce(v_item.pot_amount, 0) > 0 then
    v_book := least(v_item.pot_amount, coalesce(p_actual, v_item.amount));
    if v_book <= 0 then
      v_book := null;
    else
      select current_amount into v_have from public.pf_pots where id = v_item.pot_id for update;
      if v_have is null or v_have < v_book then
        raise exception 'pot_too_low' using errcode = 'check_violation';
      end if;
      update public.pf_pots set current_amount = current_amount - v_book where id = v_item.pot_id;
    end if;
  end if;

  update public.pf_plan_items
     set done = p_done,
         done_at = case when p_done then now() end,
         actual_amount = case when p_done then coalesce(p_actual, v_item.amount) end,
         pot_booked_amount = v_book,
         pot_booked_pot_id = case when v_book is not null then v_item.pot_id end
   where id = p_item;
end $$;

-- Kontostand-Check: Staende, Haken und erledigte Vorhaben in einem Schritt.
-- p_ticks: [{"id": uuid, "settled": true|false|null}]
-- p_projects: [{"id": uuid, "done": true|false}] — nur geaenderte
create or replace function public.pf_save_check(
  p_plan uuid, p_date date, p_accounts jsonb, p_early jsonb, p_ticks jsonb, p_projects jsonb
) returns void
language plpgsql security invoker set search_path = public
as $$
declare
  v_row record;
begin
  -- Ein Abschluss haelt den Stand fest; ein neuer Kontostand darunter wuerde
  -- ihm widersprechen.
  if exists (select 1 from public.pf_monthly_plan where id = p_plan and close_date is not null) then
    raise exception 'month_closed' using errcode = 'check_violation';
  end if;

  update public.pf_monthly_plan
     set check_date = p_date, checked_at = now(),
         check_accounts = p_accounts, check_early = p_early
   where id = p_plan;
  if not found then
    raise exception 'Plan nicht gefunden' using errcode = 'no_data_found';
  end if;

  for v_row in select * from jsonb_to_recordset(p_ticks) as x(id uuid, settled boolean) loop
    update public.pf_plan_items set settled = v_row.settled
     where id = v_row.id and plan_id = p_plan;
  end loop;

  for v_row in select * from jsonb_to_recordset(p_projects) as x(id uuid, done boolean) loop
    if exists (select 1 from public.pf_plan_items
                where id = v_row.id and plan_id = p_plan and done is distinct from v_row.done) then
      perform public.pf_finish_project(v_row.id, v_row.done, null, false);
    end if;
  end loop;
end $$;

-- Abschluesse bauen aufeinander auf: jeder merkt sich, was aus dem vorigen auf
-- dem Konto lag. Ist ein spaeterer Monat abgeschlossen, bleibt der fruehere wie
-- er ist — sonst liesse sich dasselbe Geld zweimal in einen Topf buchen.
create or replace function public.pf_require_latest_close(p_plan uuid)
returns void
language plpgsql security invoker set search_path = public
as $$
begin
  if exists (
    select 1 from public.pf_monthly_plan p
      join public.pf_monthly_plan later
        on later.owner_id = p.owner_id and later.year_month > p.year_month
     where p.id = p_plan and later.close_date is not null
  ) then
    raise exception 'close_later' using errcode = 'check_violation';
  end if;
end $$;

-- Abschluss festhalten. p_checked_at: der Kontostand, mit dem gerechnet wurde;
-- wurde inzwischen ein anderer gespeichert, gelten die Zahlen nicht mehr.
create or replace function public.pf_save_close(
  p_plan uuid, p_date date, p_free numeric, p_carried numeric, p_checked_at timestamptz
) returns void
language plpgsql security invoker set search_path = public
as $$
begin
  perform public.pf_require_latest_close(p_plan);
  update public.pf_monthly_plan
     set close_date = p_date, close_free = p_free, close_carried = p_carried
   where id = p_plan and close_date is null and close_pot_amount is null
     and checked_at is not distinct from p_checked_at;
  if not found then
    raise exception 'plan_changed' using errcode = 'check_violation';
  end if;
end $$;

-- Uebrig Gebliebenes in einen Spartopf. Nur einmal je Abschluss, nie mehr als
-- beim Abschluss frei war.
create or replace function public.pf_book_close(p_plan uuid, p_pot uuid, p_amount numeric)
returns void
language plpgsql security invoker set search_path = public
as $$
begin
  perform public.pf_require_latest_close(p_plan);
  update public.pf_monthly_plan
     set close_pot_id = p_pot, close_pot_amount = p_amount
   where id = p_plan and close_date is not null and close_pot_amount is null
     and p_amount > 0
     -- Nur was aus diesem Monat uebrig ist, nie mehr als frei war.
     and p_amount <= least(close_free, close_free - coalesce(close_carried, 0));
  if not found then
    raise exception 'close_not_bookable' using errcode = 'check_violation';
  end if;

  update public.pf_pots set current_amount = current_amount + p_amount where id = p_pot;
  if not found then
    raise exception 'Spartopf nicht gefunden' using errcode = 'no_data_found';
  end if;
end $$;

-- Abschluss zuruecknehmen: erst die Topfbuchung (falls vorhanden), dann der
-- Abschluss selbst, wenn p_reopen.
create or replace function public.pf_undo_close(p_plan uuid, p_reopen boolean)
returns void
language plpgsql security invoker set search_path = public
as $$
declare
  v_plan public.pf_monthly_plan%rowtype;
begin
  select * into v_plan from public.pf_monthly_plan where id = p_plan for update;
  if not found then
    raise exception 'Plan nicht gefunden' using errcode = 'no_data_found';
  end if;
  perform public.pf_require_latest_close(p_plan);

  if v_plan.close_pot_amount is not null and v_plan.close_pot_id is not null then
    update public.pf_pots
       set current_amount = current_amount - v_plan.close_pot_amount
     where id = v_plan.close_pot_id and current_amount >= v_plan.close_pot_amount;
    if not found then
      raise exception 'pot_too_low' using errcode = 'check_violation';
    end if;
  end if;

  update public.pf_monthly_plan
     set close_pot_id = null, close_pot_amount = null,
         close_date = case when p_reopen then null else close_date end,
         close_free = case when p_reopen then null else close_free end,
         close_carried = case when p_reopen then null else close_carried end
   where id = p_plan;
end $$;

revoke execute on function public.pf_save_plan(text, integer, jsonb, jsonb, numeric, numeric) from public, anon;
revoke execute on function public.pf_finish_project(uuid, boolean, numeric, boolean) from public, anon;
revoke execute on function public.pf_save_check(uuid, date, jsonb, jsonb, jsonb, jsonb) from public, anon;
revoke execute on function public.pf_book_close(uuid, uuid, numeric) from public, anon;
revoke execute on function public.pf_undo_close(uuid, boolean) from public, anon;
revoke execute on function public.pf_require_latest_close(uuid) from public, anon;
revoke execute on function public.pf_save_close(uuid, date, numeric, numeric, timestamptz) from public, anon;
grant execute on function public.pf_save_plan(text, integer, jsonb, jsonb, numeric, numeric) to authenticated;
grant execute on function public.pf_finish_project(uuid, boolean, numeric, boolean) to authenticated;
grant execute on function public.pf_save_check(uuid, date, jsonb, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.pf_book_close(uuid, uuid, numeric) to authenticated;
grant execute on function public.pf_undo_close(uuid, boolean) to authenticated;
grant execute on function public.pf_require_latest_close(uuid) to authenticated;
grant execute on function public.pf_save_close(uuid, date, numeric, numeric, timestamptz) to authenticated;

commit;
