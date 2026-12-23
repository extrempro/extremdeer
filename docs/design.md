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
- Liste: Kürzel der Art, Emoji (nur wenn es welche gibt), Titel, Beschreibung, Art, Datum, Pfeil für die eigene Seite. Eine Zeile je Inhalt, 32 px, auf Touch-Geräten 48 px; jede zweite Zeile leicht abgesetzt. Unter 1000 px entfällt das Wort für die Art, Screenreader lesen es weiter.
- Am Handy (bis 700 px) zwei Zeilen: Kürzel, Emoji und Titel, darunter die Beschreibung. Ohne Datum.
- Die Beschreibung ist auf eine Zeile gekürzt, ganz steht sie im Tooltip der Zeile und auf der Leseseite. Liegt ein Treffer darin, ist sie ungekürzt.
- Die ganze Zeile ist anklickbar: Der Link des Titels liegt über ihr. Pfeil und Fundstelle sind eigene Links und liegen darüber.
- Links: der Zielrechner steht vor der Beschreibung, bei Treffern in der Adresse die ganze Adresse. Pfeil wie bei Werkzeugen.
- Kopf: eine Zeile, in der Liste mit Suche und Reihenfolge darin. Am Handy steht die Suche darunter, beides bleibt beim Scrollen stehen; die Farbschemas liegen dort in einer Zeile zum Schieben. In sehr niedrigen Fenstern scrollt der Kopf mit.
- Suchzeile als Eingabeaufforderung, Rahmen nur als Linie. Treffer fett und unterstrichen, nie nur farbig.
- Effekte: nur auf der Liste, nie beim Suchen; ab Werk an. `src/lib/client/matrix.ts`, `crt.ts`.
- Lesen: wenig Rahmen, der Inhalt bekommt den Platz. Markdown-Seiten übernehmen die Farben des Portals.
- Logo: `static/logo.svg`, läuft einmal fünf Sekunden und steht dann still; bei „Bewegung reduzieren“ nur das Schlussbild. Favicon: `static/favicon.svg`. Beide selbst gezeichnet.
- Fußzeile mit der Version am Seitenende, bei kurzen Seiten am unteren Rand. Sie schwebt nicht, sonst verdeckt sie Zeilen und Knöpfe.
- Verwaltung: Werkzeugleiste, Ordnerbaum und Detailspalte bleiben beim Scrollen stehen. Unter 1100 px entfällt die Detailspalte, unter 700 px der Baum; dort führen Pfad und Liste durch die Ordner.
- Knöpfe (`.btn`): ein gefüllter Hauptknopf je Bereich, Gefährliches nur im Dialog rot. Rückfragen und Eingaben über `Dialog.svelte`, Meldungen über `say()`.
- Titelfarben: ein Farbton je Art (`.tint.handbuch` blau, `.werkzeug` orange, `.doku` grün, `.link` violett), Helligkeit je Schema (`--tint`). Bernstein, Grün und Kontrast bleiben bei der Textfarbe. Farbe nie allein: Kürzel oder Wort steht dabei.
- Symbole: `Icon.svelte`, selbst gezeichnet, 20 px, in der Farbe des Textes.
- Handy unter 700 px: Listen aus Name und Wert stehen untereinander.
