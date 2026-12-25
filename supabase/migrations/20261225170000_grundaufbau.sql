-- Spross: Tabellen, Zugriffsregeln und Funktionen.
-- Ein Haushalt teilt sich Einträge und Pflanze. Private Einträge sieht nur, wer sie angelegt hat.
-- Alle Tageswechsel rechnen in Europe/Berlin.

-- ---------- Tabellen ----------

-- 10 Zeichen ohne verwechselbare (0/O, 1/I): etwa 50 Bit Zufall, nicht zu erraten
create function public.spross_new_code() returns text
language sql volatile set search_path to '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (get_byte(b, i) & 31) + 1, 1), '' order by i)
    from (select uuid_send(gen_random_uuid()) as b) r, unnest(array[0,1,2,3,4,5,9,10,11,12]) i
$$;

create table public.spross_households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Zuhause',
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  invite_code text not null unique default public.spross_new_code()
);

create table public.spross_members (
  household_id uuid not null references public.spross_households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index on public.spross_members (user_id);

create table public.spross_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.spross_households(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  kind text not null check (kind in ('routine', 'aufgabe', 'projekt')),
  title text not null,
  emoji text,
  status text not null default 'aktiv' check (status in ('aktiv', 'fertig', 'archiv')),
  checklist jsonb not null default '[]',
  target_minutes int,
  remind_type text not null default 'none' check (remind_type in ('none', 'once', 'daily', 'weekly', 'interval')),
  remind_time text,
  remind_days int[],
  remind_date date,
  remind_every int,
  next_remind_at timestamptz,
  last_reminded_at timestamptz,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  private boolean not null default false,
  assigned_to uuid references auth.users(id) on delete set null,
  done_reset_at timestamptz
);
create index on public.spross_items (household_id);
create index on public.spross_items (next_remind_at) where status = 'aktiv';

create table public.spross_logs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.spross_households(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  item_id uuid references public.spross_items(id) on delete set null,
  kind text not null default 'frei',
  title text not null,
  emoji text,
  minutes int,
  points int not null default 0,
  note text,
  logged_at timestamptz not null default now(),
  private boolean not null default false
);
create index on public.spross_logs (household_id, logged_at desc);
create index on public.spross_logs (item_id);

create table public.spross_push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  sub jsonb not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz default now(),
  last_ok_at timestamptz,
  fail_count int not null default 0,
  user_agent text
);
create index on public.spross_push_subs (user_id);

-- Nur für den Server: Schlüssel der Push-Funktion und ein Protokoll zur Fehlersuche
create table public.spross_push_config (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null,
  tick_secret text not null,
  function_url text not null,
  created_at timestamptz not null default now()
);
create table public.spross_push_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete cascade,
  kind text not null,
  detail text
);
create index on public.spross_push_events (at);
create index on public.spross_push_events (user_id);

-- ---------- Funktionen ----------

create function public.spross_my_households() returns setof uuid
language sql stable security definer set search_path to 'public' as $$
  select household_id from spross_members where user_id = auth.uid()
$$;

-- Haushalt der angemeldeten Person, beim ersten Mal wird er angelegt
create function public.spross_ensure_household(p_name text default null) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  -- zwei Geräte gleichzeitig dürfen nicht zwei Haushalte anlegen
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  select household_id into hid from spross_members where user_id = auth.uid() order by created_at limit 1;
  if hid is null then
    insert into spross_households(created_by) values (auth.uid()) returning id into hid;
    insert into spross_members(household_id, user_id, display_name) values (hid, auth.uid(), p_name);
  end if;
  return hid;
end $$;

create function public.spross_join_household(p_code text, p_name text default null) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare target uuid; old uuid; nm text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  select id into target from spross_households where invite_code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'));
  if target is null then raise exception 'Code nicht gefunden'; end if;
  if exists (select 1 from spross_members where household_id = target and user_id = auth.uid()) then return target; end if;
  select display_name into nm from spross_members where user_id = auth.uid() order by created_at limit 1;
  -- zuerst Mitglied werden, sonst gehen Zuweisungen an sich selbst beim Umzug verloren
  insert into spross_members(household_id, user_id, display_name) values (target, auth.uid(), coalesce(nullif(trim(p_name), ''), nm));
  for old in select household_id from spross_members where user_id = auth.uid() and household_id <> target loop
    if exists (select 1 from spross_members where household_id = old and user_id <> auth.uid()) then
      -- andere bleiben dort: Gemeinsames bleibt, Privates zieht mit um
      update spross_items set household_id = target where household_id = old and private and user_id = auth.uid();
      update spross_logs  set household_id = target where household_id = old and private and user_id = auth.uid();
      update spross_items set assigned_to = null where household_id = old and assigned_to = auth.uid();
      delete from spross_members where household_id = old and user_id = auth.uid();
    else
      update spross_items set household_id = target where household_id = old;
      update spross_logs  set household_id = target where household_id = old;
      delete from spross_households where id = old;
    end if;
  end loop;
  return target;
end $$;

-- Private Einträge der anderen zählen für die gemeinsame Pflanze, ohne sichtbar zu sein
create function public.spross_hidden_points() returns int
language sql stable security definer set search_path to 'public' as $$
  select coalesce(sum(points), 0)::int from spross_logs
   where private and user_id <> auth.uid() and household_id in (select spross_my_households())
$$;

-- Verlauf vor einem Stichtag, auf dem Server zusammengezählt.
-- Die App lädt nur die letzten Wochen einzeln; alles Ältere kommt fertig gerechnet von hier.
-- security invoker: Es gelten die Zugriffsregeln der angemeldeten Person (fremde private Einträge
-- bleiben unsichtbar, deren Punkte liefert weiter spross_hidden_points).
create function public.spross_history(p_before timestamptz, p_tz text default 'Europe/Berlin')
returns jsonb language sql stable security invoker set search_path to 'public' as $$
  with l as (
    select logged_at, kind, title, emoji, item_id, coalesce(points,0) as pts, coalesce(minutes,0) as min,
           coalesce(item_id::text, 'frei:' || lower(btrim(title))) as key
      from spross_logs
     where logged_at < p_before and household_id in (select spross_my_households())
  ), g as (
    select key, (array_agg(item_id))[1] as item_id,
           (array_agg(title order by logged_at desc))[1] as title,
           (array_agg(emoji order by logged_at desc))[1] as emoji,
           count(*) as n, sum(pts) as pts, sum(min) as min, count(*) filter (where min <> 0) as sess,
           min(logged_at) as first, max(logged_at) as last
      from l group by key
  )
  select jsonb_build_object(
    'points',  (select coalesce(sum(pts),0) from l),
    'count',   (select count(*) from l),
    'minutes', (select coalesce(sum(min),0) from l),
    'last',    (select max(logged_at) from l),
    'days',    (select coalesce(jsonb_object_agg(d, n), '{}') from (select (logged_at at time zone p_tz)::date as d, count(*) as n from l group by 1) x),
    'kinds',   (select coalesce(jsonb_object_agg(kind, jsonb_build_object('n',n,'pts',pts,'min',min)), '{}')
                  from (select kind, count(*) n, sum(pts) pts, sum(min) min from l group by kind) x),
    -- alle Einträge mit eigener Aufgabe, dazu die 300 häufigsten freien Einträge
    'groups',  (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (
                  select * from g where item_id is not null
                  union all (select * from g where item_id is null order by n desc, last desc limit 300)) x))
$$;

-- ---------- Erinnerungen ----------

-- Nächster Termin nach p_after, ohne Termin null
create function public.spross_compute_next(p_type text, p_time text, p_days int[], p_date date, p_every int, p_created timestamptz, p_after timestamptz)
returns timestamptz language plpgsql stable set search_path to 'public' as $$
declare
  tz constant text := 'Europe/Berlin';
  t time := coalesce(nullif(p_time, '')::time, '09:00');
  today date := (p_after at time zone tz)::date;
  base date; cand timestamptz; k int; i int;
begin
  if p_type = 'once' then
    cand := (p_date + t) at time zone tz;
    return case when cand > p_after then cand end;
  elsif p_type = 'daily' then
    for i in 0..2 loop
      cand := (today + i + t) at time zone tz;
      if cand > p_after then return cand; end if;
    end loop;
  elsif p_type = 'weekly' then
    for i in 0..8 loop
      cand := (today + i + t) at time zone tz;
      if extract(isodow from today + i)::int = any(p_days) and cand > p_after then return cand; end if;
    end loop;
  elsif p_type = 'interval' and p_every >= 1 then
    base := coalesce(p_date, (p_created at time zone tz)::date);
    k := greatest(0, (today - base) / p_every);
    for i in k..k + 2 loop
      cand := (base + i * p_every + t) at time zone tz;
      if cand > p_after then return cand; end if;
    end loop;
  end if;
  return null;
end $$;

create function public.spross_items_set_next() returns trigger
language plpgsql set search_path to 'public' as $$
declare reopened boolean := tg_op = 'UPDATE' and new.done_reset_at is not null and new.done_reset_at is distinct from old.done_reset_at;
begin
  if tg_op = 'INSERT' or reopened
     or (new.remind_type, new.remind_time, new.remind_days, new.remind_date, new.remind_every)
        is distinct from (old.remind_type, old.remind_time, old.remind_days, old.remind_date, old.remind_every)
     or (new.last_reminded_at is null and old.last_reminded_at is not null)
     or (new.status = 'aktiv' and old.status is distinct from 'aktiv') then
    new.next_remind_at := spross_compute_next(new.remind_type, new.remind_time, new.remind_days, new.remind_date, new.remind_every, coalesce(new.created_at, now()), now());
    -- wieder geöffnet, Uhrzeit heute aber schon vorbei: ab morgen erinnern wie bei Überfälligem
    if reopened and new.next_remind_at is null and new.remind_type = 'once' and new.remind_date is not null then
      new.next_remind_at := ((now() at time zone 'Europe/Berlin')::date + 1 + coalesce(nullif(new.remind_time, '')::time, '09:00')) at time zone 'Europe/Berlin';
    end if;
  end if;
  if new.status <> 'aktiv' then new.next_remind_at := null; end if;
  return new;
end $$;
create trigger spross_items_next before insert or update on public.spross_items for each row execute function public.spross_items_set_next();

-- Zuweisen geht nur an Mitglieder des Haushalts und nie bei privaten Einträgen
create function public.spross_items_check_assignee() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.assigned_to is not null and (new.private or not exists (
      select 1 from spross_members where household_id = new.household_id and user_id = new.assigned_to)) then
    new.assigned_to := null;
  end if;
  return new;
end $$;
create trigger spross_items_assignee before insert or update on public.spross_items for each row execute function public.spross_items_check_assignee();

-- Ist der fällige Termin schon abgehakt? Bei Einmaligem zählt alles ab dem Termin,
-- bei Wiederholtem alles ab dem fälligen Tag.
create function public.spross_is_done(i public.spross_items) returns boolean
language sql stable set search_path to 'public' as $$
  select i.status <> 'aktiv' or (i.kind <> 'aufgabe' and exists (
    select 1 from spross_logs l
     where l.item_id = i.id and l.household_id = i.household_id
       and (i.done_reset_at is null or l.logged_at > i.done_reset_at)
       and (l.logged_at at time zone 'Europe/Berlin')::date >= case when i.remind_type = 'once'
             then coalesce(i.remind_date, (i.created_at at time zone 'Europe/Berlin')::date)
             else (i.next_remind_at at time zone 'Europe/Berlin')::date end))
$$;

create function public.spross_mark_reminded(p_id uuid) returns void
language sql set search_path to 'public' as $$
  update spross_items
     set last_reminded_at = now(),
         next_remind_at = case when remind_type = 'once'
           then ((now() at time zone 'Europe/Berlin')::date + 1 + coalesce(nullif(remind_time, '')::time, '09:00')) at time zone 'Europe/Berlin'
           else spross_compute_next(remind_type, remind_time, remind_days, remind_date, remind_every, created_at, now() + interval '1 minute') end
   where id = p_id
$$;

-- Fällige Erinnerungen samt Empfängern. Schon Erledigtes bekommt nur seinen nächsten Termin.
create function public.spross_due_items(p_limit int default 100)
returns table (id uuid, title text, emoji text, kind text, overdue boolean, users uuid[])
language plpgsql set search_path to 'public' as $$
begin
  update spross_items i set next_remind_at = null
   where i.status = 'aktiv' and i.remind_type = 'once' and i.next_remind_at <= now() and spross_is_done(i);
  perform spross_mark_reminded(i.id) from spross_items i
   where i.status = 'aktiv' and i.remind_type <> 'none' and i.next_remind_at <= now() and spross_is_done(i);
  return query
    select i.id, i.title, i.emoji, i.kind,
           coalesce(i.remind_type = 'once' and i.remind_date < (now() at time zone 'Europe/Berlin')::date, false),
           array(select m.user_id from spross_members m
                  where m.household_id = i.household_id
                    and case when i.private then m.user_id = i.user_id
                             else i.assigned_to is null or m.user_id = i.assigned_to end)
      from spross_items i
     where i.status = 'aktiv' and i.remind_type <> 'none' and i.next_remind_at <= now()
     order by i.next_remind_at limit p_limit;
end $$;

-- ---------- Rechte ----------
-- Alles ausdrücklich vergeben: Neue Supabase-Projekte geben Tabellen nicht mehr von allein frei,
-- ältere geben zu viel frei.

revoke all on public.spross_households, public.spross_members, public.spross_items, public.spross_logs,
  public.spross_push_subs, public.spross_push_config, public.spross_push_events from public, anon, authenticated;
grant all on public.spross_households, public.spross_members, public.spross_items, public.spross_logs,
  public.spross_push_subs, public.spross_push_config, public.spross_push_events to service_role;

grant select on public.spross_households, public.spross_members to authenticated;
-- nur der Name: Den Haushalt wechselt man ausschließlich mit Einladungscode
grant update (display_name) on public.spross_members to authenticated;
grant select, insert, update, delete on public.spross_items, public.spross_logs, public.spross_push_subs to authenticated;

do $$
declare f regprocedure;
begin
  for f in select oid from pg_proc where pronamespace = 'public'::regnamespace and proname like 'spross\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant execute on function public.spross_my_households(), public.spross_ensure_household(text), public.spross_join_household(text, text),
  public.spross_hidden_points(), public.spross_history(timestamptz, text),
  public.spross_compute_next(text, text, int[], date, int, timestamptz, timestamptz) to authenticated;

alter table public.spross_households enable row level security;
alter table public.spross_members enable row level security;
alter table public.spross_items enable row level security;
alter table public.spross_logs enable row level security;
alter table public.spross_push_subs enable row level security;
alter table public.spross_push_config enable row level security; -- keine Regel: nur der Server
alter table public.spross_push_events enable row level security; -- keine Regel: nur der Server

create policy hh_select on public.spross_households for select to authenticated using (id in (select public.spross_my_households()));
create policy mem_select on public.spross_members for select to authenticated using (household_id in (select public.spross_my_households()));
create policy mem_update_self on public.spross_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy items_all on public.spross_items for all to authenticated
  using (household_id in (select public.spross_my_households()) and (not private or user_id = (select auth.uid())))
  with check (household_id in (select public.spross_my_households()) and (not private or user_id = (select auth.uid())));
create policy logs_all on public.spross_logs for all to authenticated
  using (household_id in (select public.spross_my_households()) and (not private or user_id = (select auth.uid())))
  with check (household_id in (select public.spross_my_households()) and (not private or user_id = (select auth.uid())));
create policy subs_all on public.spross_push_subs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
