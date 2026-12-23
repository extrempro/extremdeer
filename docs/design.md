# Gestaltung

Terminal-Stil: Festbreitenschrift, dunkler Grund, dünne Linien statt Karten. Alle Werte stehen als Variablen in `src/app.css` und `src/schemes.css`, ein Test prüft das.

| Variable | Verwendung |
|---|---|
| `--bg`, `--ink`, `--mut` | Grund, Text, Nebentext |
| `--line`, `--field` | Trennlinien, Ränder von Bedienelementen (mindestens 3:1) |
| `--acc` | Links, Fokus |
| `--raise` | hervorgehobene Zeile, Code |
| `--ok`, `--warn`, `--bad` | Zustände, immer mit Text |
| `--gap-1` … `--gap-8` | Abstände; keine festen Werte |
| `--target` | Klickfläche, 44 px |

- Acht Farbschemas in `src/schemes.css`, Namen in `src/lib/schemes.ts`; „Nacht“ gilt ab Werk. Ein neues Schema braucht beide Einträge, ein Test prüft die Kontraste.
- Liste: Emoji (nur wenn es welche gibt), Titel in seiner Farbe, Beschreibung, Art, Datum, Pfeil für die eigene Seite. Am Handy Beschreibung und Art unter dem Titel.
- Links: unter dem Titel steht klein der Zielrechner, bei Treffern in der Adresse die ganze Adresse. Pfeil wie bei Werkzeugen.
- Suchzeile als Eingabeaufforderung, Rahmen nur als Linie. Treffer fett und unterstrichen, nie nur farbig.
- Effekte: nur auf der Liste, nie beim Suchen; ab Werk an. `src/lib/client/matrix.ts`, `crt.ts`.
- Lesen: wenig Rahmen, der Inhalt bekommt den Platz. Markdown-Seiten übernehmen die Farben des Portals.
- Logo: `static/logo.svg`, läuft einmal fünf Sekunden und steht dann still; bei „Bewegung reduzieren“ nur das Schlussbild. Favicon: `static/favicon.svg`. Beide selbst gezeichnet.
- Fußzeile mit der Version am Seitenende, bei kurzen Seiten am unteren Rand. Sie schwebt nicht, sonst verdeckt sie Zeilen und Knöpfe.
- Verwaltung: Werkzeugleiste, Ordnerbaum und Detailspalte bleiben beim Scrollen stehen. Unter 1100 px entfällt die Detailspalte, unter 700 px der Baum; dort führen Pfad und Liste durch die Ordner.
- Knöpfe (`.btn`): ein gefüllter Hauptknopf je Bereich, Gefährliches nur im Dialog rot. Rückfragen und Eingaben über `Dialog.svelte`, Meldungen über `say()`.
- Titelfarben: neun Farbtöne `c0`–`c8`, Helligkeit je Schema (`--tint`).
- Handy unter 700 px: Listen aus Name und Wert stehen untereinander.
