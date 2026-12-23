# Änderungen

Format nach [Keep a Changelog](https://keepachangelog.com/de/), Versionen nach [SemVer](https://semver.org/lang/de/).

## Unveröffentlicht

## [0.11.0] – 2026-12-23

### Neu

- Werkzeuge behalten Werte, die sie mit `localStorage` speichern, auch nach dem Neuladen und bei einer neuen Fassung. Jedes sieht nur die eigenen, gespeichert wird nur im Browser
- „Gespeicherte Daten“ unter der Liste und „Gespeicherte Daten löschen“ beim Lesen
- Neuladen findet die Stelle auch in Inhalten, bei denen nur ein Bereich der Seite scrollt

## [0.10.0] – 2026-12-23

### Neu

- Eine Adresse genügt: Verwaltung unter `/verwaltung`, Inhalte unter `/i/…`. Dafür `ADMIN_ORIGIN` und `CONTENT_ORIGIN` leer lassen. Drei getrennte Adressen bleiben möglich und sind strenger

### Sicherheit

- Inhalte laden nur noch aus dem Bereich der Inhalte, Seiten der App nur eigene Skripte

### Betrieb

- Bestehende Einrichtungen laufen unverändert mit drei Adressen weiter. Umstellen: `docs/inbetriebnahme.md`. Mit einer Adresse darf jeder verwalten, der sie öffnen kann und einen Namen mitbringt
- `docker-compose.yml` geändert: Die beiden Angaben sind nicht mehr Pflicht
- Datenbank unverändert, zurück auf 0.9.0 geht es mit drei Adressen

## [0.9.0] – 2026-12-23

### Neu

- Saubere Adressen: `/shell-handbuch/` statt einer zufälligen Kennung. Der Name kommt aus dem Titel und lässt sich in der Verwaltung ändern, auch bei Links. Bisherige Adressen und frühere Namen führen weiter
- Die eigene Seite bleibt auf der Portal-Adresse und zeigt den Inhalt im ganzen Fenster
- Die gelesene Seite steht in der Adresse. Neuladen, Zurück, Lesezeichen und verschickte Links führen an dieselbe Stelle
- Knopf „Drucken“ beim Lesen

### Geändert

- Im Inhalt druckt Strg + P den ganzen Inhalt. Über das Menü des Browsers kommt auf der eigenen Seite nur ein Hinweis

### Betrieb

- Die Datenbank bekommt eine Tabelle dazu. Vor dem Update sichern: Zurück auf 0.8.0 geht es nur mit der Sicherung von vorher

## [0.8.0] – 2026-12-23

### Neu

- Titel und Beschreibung werden beim Hochladen aus der Datei vorgeschlagen (HTML und Markdown). Nur leere Felder werden gefüllt, bei neuen Fassungen bleibt alles, wie es ist
- Beim Eintragen eines Links liest der Server die Seite und schlägt Titel und Beschreibung vor. Interne Adressen ruft er nicht ab

### Betrieb

- Für Vorschläge bei Links braucht der Container ausgehend DNS und Port 443 ins Internet. Ohne läuft alles andere weiter, siehe `docs/inbetriebnahme.md`

## [0.7.1] – 2026-12-23

### Geändert

- In der Liste ist die ganze Zeile anklickbar, nicht nur der Titel. Der Pfeil und eine gefundene Stelle führen weiter an ihr eigenes Ziel

## [0.7.0] – 2026-12-23

### Neu

- Farbe nach Art: Handbuch blau, Werkzeug orange, Doku grün, Link violett, dazu ein Kürzel vor dem Titel. In Bernstein, Grün und Kontrast unterscheidet nur das Kürzel
- Reihenfolge mit einem Klick umschalten: A–Z oder neueste zuerst, beim Suchen beste oder neueste zuerst
- Am Handy bleiben Kopf und Suche beim Scrollen stehen

### Geändert

- Kompakte Liste: am PC eine Zeile je Inhalt, am Handy zwei. Lange Beschreibungen sind gekürzt
- Suche und Reihenfolge stehen am PC mit im Kopf
- Bei Links steht der Zielrechner vor der Beschreibung

### Entfernt

- Titelfarbe wählen. Bereits gewählte Farben erscheinen nicht mehr, bleiben aber in der Datenbank
- Filter nach Art und Alter und „Nur in Titeln suchen“. Gespeicherte Adressen mit Filter zeigen die normale Liste

## [0.6.0] – 2026-12-23

### Neu

- Links auf andere Seiten eintragen, mit Titel, Beschreibung, Farbe und Emoji. Sie stehen in der Liste neben den hochgeladenen Inhalten und öffnen in einem neuen Tab
- Suche findet Links auch nach ihrer Adresse, Filter „Link“

### Geändert

- Die Datenbank bekommt eine Spalte dazu. Zurück auf 0.5.0 geht es nur mit der Sicherung von vorher

## [0.5.0] – 2026-12-23

### Neu

- Tägliche Sicherung als eigener Dienst: verschlüsselt, vollständig zurückgelesen, ohne die App anzuhalten. Aufgehoben werden 7 Tage und 4 Wochen davor
- Wiederherstellen mit einem Befehl; der Stand von vorher bleibt daneben liegen
- Prüfseite zeigt den Stand der Sicherung, die Verwaltung warnt, wenn sie fehlt oder scheitert

### Geändert

- Die Suche läuft in einem eigenen Thread mit Zeitlimit und bremst andere nie
- Abgelehnte Zugriffe stehen im Log des Containers, ohne Namen und Adressen
- Fehlt die Datenbank, obwohl es Dateien gibt, startet die App nicht, statt leer zu beginnen
- `docker-compose.yml` hat den Dienst `sicherung` und ein weiteres Volume. Ohne `BACKUP_PASSWORT` in der `.env` wird **nicht** gesichert

## [0.4.0] – 2026-12-23

### Neu

- Suche über Titel, Beschreibung und den Text der Kapitel, schon beim Tippen. Der Treffer führt direkt zur Stelle
- Findet Wortteile, behandelt „ü“ und „ue“ gleich, verzeiht einen Tippfehler, Wortfolge in Anführungszeichen
- Filter nach Art und Alter, Reihenfolge, Suche nur in Titeln
- Pfeiltasten gehen durch die Liste
- Matrix-Fehler in der Liste und Röhrenmonitor-Effekt, abschaltbar unter „Farben“

### Geändert

- Ältere HTML-Dateien ohne UTF-8 werden bei der Prüfung richtig gelesen
- Beim ersten Start liest die App alle vorhandenen Fassungen für die Suche ein, die Datenbank wird dadurch größer

## [0.3.0] – 2026-12-23

### Neu

- Portal zeigt alle veröffentlichten Inhalte als Liste
- Lesen im Portal oder als eigene Seite, Herunterladen, Link kopieren
- Werkzeuge öffnen immer als eigene Seite
- Links nach außen aus einem Inhalt stehen mit Adresse zum Kopieren unter dem Inhalt
- Markdown erscheint gestaltet, mit Tabellen, Code und Sprungmarken
- Acht Farbschemas für Portal und Verwaltung, je Browser wählbar

### Geändert

- „Link kopieren“ in der Verwaltung führt ins Portal, bei Werkzeugen direkt zum Werkzeug. Bisherige Links gelten weiter
- Fehlt das Volume, nennt die App beim Start den Grund statt eines Absturzprotokolls
- Fußzeile steht am Seitenende, statt über dem Inhalt zu schweben
- Neue Abhängigkeit `markdown-it`; die Datenbank bekommt eine Tabelle dazu

## [0.2.0] – 2026-12-23

### Neu

- Verwaltung im Explorer-Stil: hochladen, Ordner, verschieben (auch mit der Maus), umbenennen, suchen, sortieren, mehrere auf einmal
- Prüfung beim Hochladen mit Hinweisen, Vorschau vor dem Veröffentlichen
- Titel, Beschreibung, Art, Farbe und Emoji je Inhalt, Entwurf oder veröffentlicht
- Die letzten 10 Fassungen je Inhalt, mit Wiederherstellen; der Link bleibt gleich
- Papierkorb für 30 Tage, Protokoll für 12 Monate
- Hochgeladene Dateien unverändert herunterladen
- Auslieferung der Inhalte über die Inhalte-Adresse

### Geändert

- Neues Volume `daten` für Datenbank und Dateien
- Das Image der neuesten Version gibt es zusätzlich als `latest`
- Ohne erkannten Anmeldenamen zeigt die Verwaltung nur noch die Prüfseite, jetzt unter `/verwaltung/pruefung`

## [0.1.1] – 2026-12-23

### Geändert

- Inhalte laufen strenger abgeschottet: keine neuen Fenster und keine Links auf fremde Seiten
- Prüfseite zeigt Werte nur noch bei bekannten Kopffeldern und nimmt den Anmeldenamen nur an, wenn er eindeutig ist
- Eigener kleiner Server vor der App: Schutz-Kopffelder und Adressprüfung gelten für jede Antwort
- Das Release veröffentlicht genau das geprüfte Image

## [0.1.0] – 2026-12-22

### Neu

- Grundgerüst mit drei getrennten Adressen: Portal, Verwaltung und Inhalte
- Prüfseite in der Verwaltung: zeigt, welchen Anmeldenamen der Proxy mitschickt und ob Inhalte abgeschottet laufen
- Version in der Fußzeile, führt zu den Neuigkeiten
- Workflows für Tests, Sicherheitsprüfungen, Container-Bau und Release
