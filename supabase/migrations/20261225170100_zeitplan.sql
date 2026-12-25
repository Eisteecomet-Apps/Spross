-- Alle 5 Minuten fällige Erinnerungen verschicken, nachts altes Protokoll löschen.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Adresse und Geheimnis trägt die Push-Funktion beim ersten Aufruf selbst ein. Bis dahin passiert hier nichts.
create function public.spross_push_tick() returns void
language sql security definer set search_path to 'public' as $$
  select net.http_post(url := function_url, body := '{"action":"tick"}'::jsonb,
                       headers := jsonb_build_object('Content-Type', 'application/json', 'x-tick-secret', tick_secret),
                       timeout_milliseconds := 60000)
    from spross_push_config
   where exists (select 1 from spross_items where status = 'aktiv' and remind_type <> 'none' and next_remind_at <= now())
$$;
revoke execute on function public.spross_push_tick() from public, anon, authenticated;

select cron.schedule('spross-push-tick', '*/5 * * * *', 'select public.spross_push_tick()');
select cron.schedule('spross-aufraeumen', '17 3 * * *', $$delete from public.spross_push_events where at < now() - interval '30 days'$$);
