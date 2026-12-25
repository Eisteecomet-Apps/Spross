# Spross 🌱

Eine To-do-App, bei der alles Erledigte zählt: Mit jedem Abhaken wächst eine Pflanze. Noch in Entwicklung.

- `app/` – die App. Ohne Eintrag in `config.js` läuft sie als Vorschau ohne Server, alles bleibt dann im Browser.
- `server/` – SQL für die Datenbank (Supabase).
- `tests/` – Browsertests mit erfundenen Daten: `node tests/nr1-5.cjs` usw. (Playwright muss global installiert sein).
- `vorschau-bauen.py` – baut aus `app/` eine einzelne HTML-Datei zum Ausprobieren.

Schriften Fraunces und Nunito: SIL Open Font License. supabase-js: MIT. Lizenztexte in `app/vendor/`.
