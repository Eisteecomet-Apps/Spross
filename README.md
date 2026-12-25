# Spross 🌱

Eine To-do-App, bei der alles Erledigte zählt: Mit jedem Abhaken wächst eine Pflanze. Noch in Entwicklung.

- `app/` – die App. `config.js` nennt den Server; ohne Eintrag läuft sie als Vorschau ohne Server, alles bleibt dann im Browser.
- `supabase/` – Datenbankaufbau (`migrations/`) und Push-Funktion. Wird von `main` aus automatisch in das Supabase-Projekt übernommen.
- `tests/` – Browsertests mit erfundenen Daten: `node tests/nr1-5.cjs` usw. (Playwright muss global installiert sein).
- `tests/server.cjs` – prüft App, Datenbank und Push-Funktion zusammen gegen ein lokales Postgres (Aufruf steht oben in der Datei).
- `vorschau-bauen.py` – baut aus `app/` eine einzelne HTML-Datei zum Ausprobieren.

Schriften Fraunces und Nunito: SIL Open Font License. supabase-js: MIT. Lizenztexte in `app/vendor/`.
