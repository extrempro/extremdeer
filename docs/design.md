# Gestaltung

Terminal-Stil: Festbreitenschrift, dunkler Grund, dünne Linien statt Karten. Alle Werte stehen als Variablen in `src/app.css`, ein Test prüft das.

| Variable | Verwendung |
|---|---|
| `--bg`, `--ink`, `--mut` | Grund, Text, Nebentext |
| `--line`, `--field` | Trennlinien, Ränder von Bedienelementen (mindestens 3:1) |
| `--acc` | Links, Fokus |
| `--ok`, `--warn` | Zustände, immer mit Text |
| `--gap-1` … `--gap-8` | Abstände; keine festen Werte |
| `--target` | Klickfläche, 44 px |

- Zurzeit nur das Schema „Nacht“. Papier, Sand, Bernstein, Grün, Blau, Beere und Kontrast folgen in Etappe 3.
- Logo: `static/logo.svg`, läuft einmal fünf Sekunden und steht dann still; bei „Bewegung reduzieren“ nur das Schlussbild. Favicon: `static/favicon.svg`. Beide selbst gezeichnet.
- Fußzeile mit der Version: am PC fest am unteren Rand, am Handy am Seitenende, damit sie keine Knöpfe verdeckt.
- Verwaltung: Werkzeugleiste, Ordnerbaum und Detailspalte bleiben beim Scrollen stehen. Unter 1100 px entfällt die Detailspalte, unter 700 px der Baum; dort führen Pfad und Liste durch die Ordner.
- Knöpfe (`.btn`): ein gefüllter Hauptknopf je Bereich, Gefährliches nur im Dialog rot. Rückfragen und Eingaben über `Dialog.svelte`, Meldungen über `say()`.
- Titelfarben: neun Farbtöne `c0`–`c8` mit gleicher Helligkeit.
- Handy unter 700 px: Listen aus Name und Wert stehen untereinander.
