-- Verlauf vor einem Stichtag, auf dem Server zusammengezählt.
-- Die App lädt nur die letzten Wochen einzeln; alles Ältere kommt fertig gerechnet von hier.
-- security invoker: Es gelten die Zugriffsregeln der angemeldeten Person (fremde private Einträge
-- bleiben unsichtbar, deren Punkte liefert weiter spross_hidden_points).
create or replace function public.spross_history(p_before timestamptz, p_tz text default 'Europe/Berlin')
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
revoke execute on function public.spross_history(timestamptz, text) from public, anon;
grant execute on function public.spross_history(timestamptz, text) to authenticated;
