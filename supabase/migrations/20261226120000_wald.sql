-- Wald: Ist der Baum ausgewachsen, kann der Haushalt einen neuen Spross pflanzen.
-- Einträge und fertige Projekte merken sich ihren Baum (tree_id). Ohne Baum gehören sie zur Pflanze, die gerade wächst.
create table public.spross_trees (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.spross_households(id) on delete cascade,
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  points int not null
);
create index on public.spross_trees (household_id, finished_at);
alter table public.spross_trees enable row level security; -- keine Regel: nur über die Funktionen unten
revoke all on public.spross_trees from public, anon, authenticated;
grant all on public.spross_trees to service_role;

alter table public.spross_logs add column tree_id uuid references public.spross_trees(id) on delete set null;
alter table public.spross_items add column tree_id uuid references public.spross_trees(id) on delete set null;
create index on public.spross_logs (tree_id);
create index on public.spross_items (tree_id);

-- Wieder geöffnete Projekte wachsen an der aktuellen Pflanze weiter
create function public.spross_items_leave_tree() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if new.status <> 'fertig' then new.tree_id := null; end if;
  return new;
end $$;
create trigger spross_items_tree before update on public.spross_items for each row execute function public.spross_items_leave_tree();

-- Alle Bäume des Haushalts. base sind die Punkte früherer Bäume, die die App nicht selbst sieht:
-- Einträge vor p_before und private Einträge der anderen.
create function public.spross_forest(p_before timestamptz) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'base', (select coalesce(sum(points), 0) from spross_logs
              where household_id in (select spross_my_households()) and tree_id is not null
                and (logged_at < p_before or (private and user_id <> auth.uid()))),
    'trees', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'started_at', started_at, 'finished_at', finished_at, 'points', points) order by finished_at), '[]')
                from spross_trees where household_id in (select spross_my_households())))
$$;

create function public.spross_plant() returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare hid uuid; pts int; since timestamptz; tid uuid;
begin
  select household_id into hid from spross_members where user_id = auth.uid() order by created_at limit 1;
  if hid is null then raise exception 'kein Haushalt'; end if;
  -- tippen zwei gleichzeitig, pflanzt nur der erste
  perform 1 from spross_households where id = hid for update;
  select coalesce(sum(points), 0), min(logged_at) into pts, since from spross_logs where household_id = hid and tree_id is null;
  if pts < 3600 then raise exception 'Der Baum ist noch nicht ausgewachsen'; end if;
  insert into spross_trees(household_id, started_at, points) values (hid, since, pts) returning id into tid;
  update spross_logs set tree_id = tid where household_id = hid and tree_id is null;
  update spross_items set tree_id = tid where household_id = hid and tree_id is null and kind = 'projekt' and status = 'fertig';
  return tid;
end $$;

-- Verpflanzt? Der neueste Baum lässt sich eine Woche lang zurückholen.
create function public.spross_unplant() returns void
language plpgsql security definer set search_path to 'public' as $$
declare hid uuid; tid uuid;
begin
  select household_id into hid from spross_members where user_id = auth.uid() order by created_at limit 1;
  perform 1 from spross_households where id = hid for update;
  select id into tid from spross_trees where household_id = hid and finished_at > now() - interval '7 days' order by finished_at desc limit 1;
  if tid is null then raise exception 'Zurückholen geht nur eine Woche lang'; end if;
  delete from spross_trees where id = tid; -- Einträge und Projekte werden dabei wieder frei
end $$;

-- wie bisher, zusätzlich zieht der Wald mit um
create or replace function public.spross_join_household(p_code text, p_name text default null) returns uuid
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
      update spross_trees set household_id = target where household_id = old;
      delete from spross_households where id = old;
    end if;
  end loop;
  return target;
end $$;

revoke execute on function public.spross_forest(timestamptz), public.spross_plant(), public.spross_unplant(), public.spross_items_leave_tree() from public, anon, authenticated;
grant execute on function public.spross_forest(timestamptz), public.spross_plant(), public.spross_unplant() to authenticated, service_role;
