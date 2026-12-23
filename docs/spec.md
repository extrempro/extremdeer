# extremdeer – Spezifikation

Stand: Version 0.11.0 · 23.12.2026

Kennzeichnung: **Muss** – entschieden · **Vorschlag** – noch nicht bestätigt · **Zurückgestellt** – später · **[OFFEN]** – zu entscheiden.

## 1. Rahmen

### 1.1 Zweck

Alle im internen Netz finden HTML-Handbücher, kleine HTML/JavaScript-Werkzeuge und Markdown-Dokus an einer Stelle. Wer Zugang zur Verwaltung hat, lädt Inhalte ohne Programmierkenntnisse hoch, ersetzt und ordnet sie.

### 1.2 Begriffe

| Begriff | Bedeutung |
|---|---|
| Inhalt | ein Handbuch, ein Werkzeug oder eine Doku |
| Fassung | ein hochgeladener Stand eines Inhalts |
| Bereich | Portal, Verwaltung oder Inhalte, mit gemeinsamer oder je eigener Adresse (Hostname) |

### 1.3 Verbindliche Anforderungen

- **Muss** DSGVO, WCAG 2.2 AA, OWASP ASVS 5.0 Level 2
- **Muss** Deutsch, Anrede „du“; die Eingabezeile ist zum Spaß englisch
- **Muss** PC, Tablet, Handy ab 320 px
- **Vorschlag** keine installierbare App (PWA): Das Portal ist nur im internen Netz erreichbar, offline gibt es nichts zu zeigen

### 1.4 Technik (entschieden)

SvelteKit 3, TypeScript strict, Node.js 26, SQLite (ab Etappe 2), ein Container, fertige Images aus der GitHub Container Registry. Gründe: [entscheidungen.md](entscheidungen.md).

## 2. Drei Bereiche, eine Adresse

| Bereich | Aufgabe | Zugang |
|---|---|---|
| Portal | Liste, Suche, Lesen | internes Netz, ohne Anmeldung |
| Verwaltung | Inhalte verwalten, Protokoll | internes Netz, nur mit Namen vom Proxy |
| Inhalte | nur hochgeladene Dateien | internes Netz, in einer Sandbox |

- **Umgesetzt in 0.10.0** Alle drei liegen unter einer Adresse: Portal unter `/`, Verwaltung unter `/verwaltung`, Inhalte unter `/i/…`. Ob ein Name vom Proxy nötig ist und ob die Sandbox gilt, entscheidet die Route
- **Umgesetzt in 0.10.0** Als Einstellung bekommt jeder Bereich weiter einen eigenen Hostnamen. Über die anderen antwortet eine Route dann wie eine Seite, die es nicht gibt (404)
- **Muss** Jede Route gehört zu genau einem Bereich. Unbekannte Hostnamen bekommen 421.
- **Muss** Ohne gültige Portal-Adresse startet die App nicht, ebenso wenn von Verwaltung und Inhalten nur eine eingetragen ist oder Hostnamen doppelt vorkommen.

## 3. Rollen und Rechte

| Rolle | Darf |
|---|---|
| Lesen (alle im internen Netz) | Liste, Suche, Lesen, Herunterladen |
| Verwalten (alle mit Zugang zur Verwaltung) | alles, ohne Abstufung |

## 4. Anmeldung

- **Muss** Die Anmeldung übernimmt der Proxy. Den Namen liest die App aus dem Kopffeld `IDENTITY_HEADER`.
- **Muss** Ohne erkannten Namen gibt es keine verändernden Funktionen: Die Verwaltung lehnt sie zentral ab (403).
- **Muss** Der Name gilt nur, wenn das Kopffeld genau einmal ankommt, höchstens 200 Zeichen lang ist und keine unsichtbaren Zeichen enthält.
- Der Name kommt bei Anmeldung per SSO an, geprüft am 23.12.2026.
- **Muss** Ohne erkannten Namen zeigt die Verwaltung nur die Prüfseite.

## 5. Funktionen

### 5.1 Portal

- **Umgesetzt in 0.3.0** Liste im Terminal-Stil mit Titel, Beschreibung, Art, Datum und optionalem Emoji; keine Kategorien
- **Umgesetzt in 0.7.0** Farbe nach Art, dazu ein Kürzel vor dem Titel: `[HB]` Handbuch, `[WZ]` Werkzeug, `[DO]` Doku, `[↗]` Link. In Bernstein, Grün und Kontrast unterscheidet nur das Kürzel
- **Umgesetzt in 0.7.0** Kompakte Liste: am PC eine Zeile je Inhalt, am Handy zwei; lange Beschreibungen sind gekürzt. Am Handy bleiben Kopf und Suche beim Scrollen stehen
- **Umgesetzt in 0.7.1** Die ganze Zeile öffnet den Inhalt; Pfeil und Fundstelle führen weiter an ihr eigenes Ziel
- **Umgesetzt in 0.4.0** Suche über Titel, Beschreibung und Text der Kapitel, beim Tippen. Alle Wörter müssen vorkommen, Wortteile zählen, „ü“ gleich „ue“, Wortfolge in Anführungszeichen, ein Tippfehler wird verziehen und genannt. Der Treffer führt zur Überschrift. Text, den erst ein Skript erzeugt, findet sie nicht
- **Umgesetzt in 0.5.0** Eine teure Suche hält andere nicht auf; bei Überlastung bittet die Seite um Geduld
- **Umgesetzt in 0.6.0** Links öffnen in einem neuen Tab, der Zielrechner steht vor der Beschreibung
- **Umgesetzt in 0.7.0** Reihenfolge umschalten: A–Z (beim Suchen: beste zuerst) oder neueste zuerst. Ersetzt die Filter aus 0.4.0
- **Umgesetzt in 0.4.0** Pfeiltasten gehen durch die Titel, Enter öffnet
- **Umgesetzt in 0.9.0** Lesen im Portal (`/lesen/<Name>/`) oder als eigene Seite im ganzen Fenster (`/<Name>/`); Werkzeuge öffnen als eigene Seite in einem neuen Tab. In der Adresszeile steht immer die Portal-Adresse. Link kopieren, drucken, Original herunterladen
- **Umgesetzt in 0.9.0** Wer im Inhalt blättert, sieht die Stelle in der Adresse (`/<Name>/kapitel.html#stelle`). Neuladen, Zurück, Lesezeichen und verschickte Links führen dorthin, beim Neuladen auch an die gescrollte Stelle. Wechselt ein Inhalt die Kapitel nur per Skript, ohne seine Adresse zu ändern, geht das nicht
- **Umgesetzt in 0.11.0** Neuladen findet auch die Stelle in einem Bereich, der für sich scrollt, und wartet auf Text, der erst nach und nach erscheint
- **Umgesetzt in 0.11.0** Werkzeuge behalten, was sie mit `localStorage` speichern, jedes für sich und nur in diesem Browser, höchstens rund 500.000 Zeichen je Inhalt. Es bleibt bei neuer Fassung, neuem Titel und neuem Namen erhalten. `sessionStorage` gilt bis zum Schließen des Tabs. Eingabefelder merkt sich das Portal nicht von allein. Cookies und IndexedDB bleiben gesperrt. Was ein Werkzeug erst beim Verlassen der Seite speichert, geht verloren; es sollte gleich bei jeder Änderung speichern
- **Umgesetzt in 0.11.0** Gespeicherte Daten lassen sich beim Lesen und unter der Liste löschen, einzeln oder alle. Beides erscheint nur, wenn es etwas gibt
- **Umgesetzt in 0.9.0** Adressen bis 0.8.0 (`/lesen/<Kennung>`) führen weiter auf die neue
- **Umgesetzt in 0.3.0** Links auf fremde Internetseiten, Mail- und Telefonadressen sind in Inhalten gesperrt. Das Portal zeigt sie zum Kopieren an, höchstens 200 je Inhalt; Links, die erst ein Skript erzeugt, fehlen
- **Umgesetzt in 0.3.0** Acht Farbschemas, wählbar im Browser: Nacht (ab Werk), Papier, Sand, Bernstein, Grün, Blau, Beere, Kontrast
- **Umgesetzt in 0.3.0** Das Portal gibt weder Namen von Personen noch Ordner oder Entwürfe preis
- **Umgesetzt in 0.4.0** Animiertes Logo, Matrix-Fehler in der Liste, Röhrenmonitor-Effekt alle 60 Sekunden. Ab Werk an, je Person abschaltbar, bei „Bewegung reduzieren“ aus
- **Muss** Version in der Fußzeile, führt zu den Neuigkeiten – **umgesetzt in 0.1.0**

### 5.2 Verwaltung – umgesetzt in 0.2.0

- **Muss** Explorer-Stil: Ordnerbaum, Liste, Mehrfachauswahl, Sortieren, Suchen in Unterordnern, Verschieben mit Dialog oder Maus. Ordner gibt es nur hier, höchstens 6 Ebenen
- **Muss** Hochladen von ZIP, HTML oder Markdown, höchstens 100 MB, entpackt 400 MB und 5.000 Dateien. Ein einzelner äußerer Ordner wird übersprungen
- **Muss** Titel (Pflicht) und Beschreibung (optional); Art wird vorgeschlagen; Emoji optional. Die Farbe folgt aus der Art, seit 0.7.0
- **Muss** Prüfung vor dem Veröffentlichen: Startseite, Platzhalter, Dateien und Links von fremden Adressen, Verweise ohne Ziel, Nachladen, Browser-Speicher. Hinweise halten nicht auf, Platzhalter verlangen eine Bestätigung
- **Umgesetzt in 0.6.0** Links auf andere Seiten eintragen: nur `https`, ohne Zugangsdaten, höchstens 2.000 Zeichen und 1.000 Links; Ordner, Entwurf, Papierkorb und Protokoll wie bei Dateien, keine Fassungen
- **Umgesetzt in 0.8.0** Titel und Beschreibung werden vorgeschlagen, erkennbar und änderbar. HTML: Seitentitel, sonst erste Überschrift; Beschreibung der Seite, sonst erster Absatz. Markdown: Kopf der Datei, sonst erste Überschrift und erster Absatz. Nur leere Felder werden gefüllt, bei neuen Fassungen gar nicht; ohne Fund bleiben sie leer. Titel höchstens 120, Beschreibung höchstens 160 Zeichen
- **Umgesetzt in 0.8.0** Bei Links liest der Server dafür einmal den Anfang der Seite, sobald die Adresse eingetragen ist: nur öffentliche Adressen, nur `https` auf Port 443, höchstens 512 KB, 6 Sekunden und 3 Weiterleitungen. Interne Adressen ruft er nie ab; solche Links trägt man von Hand ein
- **Umgesetzt in 0.9.0** Jeder Eintrag, auch ein Link, hat einen Namen in der Adresse. Er kommt aus dem Titel, bei gleichem Titel mit einer Zahl dahinter, und lässt sich ändern: a–z, 0–9 und Bindestrich, höchstens 80 Zeichen; Umlaute werden umgeschrieben. Trägt jemand einen vergebenen oder von der App gebrauchten Namen ein, lehnt sie ihn ab und nennt einen freien. Ein späterer neuer Titel ändert den Namen nicht. Ein Name, der einmal veröffentlicht war, führt weiter zum Eintrag und bleibt belegt, bis dieser endgültig gelöscht ist
- **Muss** Entwurf oder veröffentlicht. Entwürfe sind unter ihrer Adresse nicht erreichbar
- **Muss** Die letzten 10 Fassungen je Inhalt mit Wiederherstellen; der Link bleibt gleich
- **Muss** Download gibt die hochgeladene Datei unverändert zurück
- **Muss** Papierkorb 30 Tage, danach automatisch gelöscht. Wird ein Ordner gelöscht, liegen seine Inhalte einzeln im Papierkorb
- **Muss** Protokoll, 12 Monate
- **Prüfseite** unter `/verwaltung/pruefung`: Anmeldename, Kopffelder des Proxys (Geheimnisse nie im Klartext), Abschottung. Sie bleibt, weil sie beim Einrichten und bei Störungen gebraucht wird
- **Zurückgestellt** Kachelansicht, Rechtsklick-Menü, Ausschneiden und Einfügen

### 5.2.1 Auslieferung der Inhalte

- Adresse `/i/<Kennung>/<Pfad>` im Bereich Inhalte. Die Kennung ist zufällig und bleibt über alle Fassungen gleich
- **Umgesetzt in 0.9.0** An ausgelieferte HTML-Seiten hängt die App ein kleines Skript an. Es meldet dem Portal die Stelle und druckt auf dessen Wunsch. **Seit 0.11.0** steht ein zweites vor dem ersten Skript der Seite und ersetzt den gesperrten Speicher des Browsers. Vorschauen aus der Verwaltung behalten nichts. Gespeicherte Datei und Download bleiben unverändert
- Vorschau für Entwürfe, alte Fassungen und Uploads über eine eigene, nicht erratbare Kennung
- **Muss** Keine HTTP-Weiterleitung: Die Sperre nach außen blockiert in Inhalten jede. Ordner ohne Schrägstrich schickt eine kleine Seite weiter
- Unbekannte Dateitypen und PDF nur als Download
- **Umgesetzt in 0.3.0** Markdown erscheint gestaltet: Überschriften mit Sprungmarken, Tabellen, Code, Bilder aus dem ZIP, Links zwischen den Dateien. Bei gesperrten Links steht die Adresse dahinter. Über 256 KB als reiner Text

### 5.3 Sicherung – umgesetzt in 0.5.0

- **Muss** Täglich, verschlüsselt, ohne die App anzuhalten; jede Sicherung wird vollständig zurückgelesen
- **Muss** 7 Tage und 4 Wochen davor aufheben
- **Muss** Wiederherstellen nur bei angehaltener App, erst prüfen, dann austauschen, nichts löschen
- **Muss** Warnung in der Verwaltung und auf der Prüfseite, wenn sie fehlt, scheitert oder älter als 26 Stunden ist
- Nicht enthalten: Uploads, die weder veröffentlicht noch als Entwurf gespeichert sind

### 5.4 Zurückgestellt

Rollen und Rechte je Ordner, Mandanten, Bearbeiten im Browser, Statistik über Aufrufe, Name und Logo anpassen.

## 6. Schnittstellen

`GET /health` antwortet auf jedem Hostnamen mit `{ ok, version }`.

## 7. Etappen und Abnahme

| Etappe | Inhalt | Abnahme | Stand |
|---|---|---|---|
| 1 Vorprüfung | Grundgerüst, Workflows, Version, Anmeldung am Proxy, Sandbox | Image aus dem Workflow läuft. Der Anmeldename erscheint auf der Prüfseite. Alle Prüfungen der Abschottung zeigen „gut“. | abgenommen 23.12.2026 |
| 2 Verwaltung | Hochladen, Prüfung, Ordner, Fassungen, Papierkorb, Protokoll | Ein Handbuch lässt sich hochladen, ersetzen, zurückholen und unverändert herunterladen. | im Einsatz seit 23.12.2026 |
| 3 Portal | Liste, Lesen, eigene Seite, Farbschemas | Am PC und bei 320 px nutzbar. Ab hier einsetzbar. | veröffentlicht, Abnahme offen |
| 4 Suche und Effekte | Suche mit Textstellen, Reihenfolge, Effekte | Suche findet Text in Kapiteln. Effekte lassen sich abschalten. | veröffentlicht, Abnahme offen |
| 5 Betrieb | Sicherung, Sicherheitsprüfung, Anleitung | Wiederherstellung getestet, keine offenen dringenden Funde. | veröffentlicht, Abnahme offen |
