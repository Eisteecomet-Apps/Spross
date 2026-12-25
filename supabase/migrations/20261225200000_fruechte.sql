-- Jedes Projekt trägt seine eigene Frucht. Ohne Eintrag vergibt die App der Reihe nach eine.
alter table public.spross_items add column fruit text
  check (fruit in ('apfel', 'birne', 'orange', 'zitrone', 'pfirsich', 'kirsche', 'blaubeere', 'erdbeere'));
