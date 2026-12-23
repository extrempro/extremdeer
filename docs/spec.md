# extremdeer – Spezifikation

Stand: Version 0.1.1 · 23.12.2026

Kennzeichnung: **Muss** – entschieden · **Vorschlag** – noch nicht bestätigt · **Zurückgestellt** – später · **[OFFEN]** – zu entscheiden.

## 1. Rahmen

### 1.1 Zweck

Alle im internen Netz finden HTML-Handbücher, kleine HTML/JavaScript-Werkzeuge und Markdown-Dokus an einer Stelle. Wer Zugang zur Verwaltung hat, lädt Inhalte ohne Programmierkenntnisse hoch, ersetzt und ordnet sie.

### 1.2 Begriffe

| Begriff | Bedeutung |
|---|---|
| Inhalt | ein Handbuch, ein Werkzeug oder eine Doku |
| Fassung | ein hochgeladener Stand eines Inhalts |
| Adresse | einer der drei Hostnamen: Portal, Verwaltung, Inhalte |

### 1.3 Verbindliche Anforderungen

- **Muss** DSGVO, WCAG 2.2 AA, OWASP ASVS 5.0 Level 2
- **Muss** Deutsch, Anrede „du“; die Eingabezeile ist zum Spaß englisch
- **Muss** PC, Tablet, Handy ab 320 px
- **Vorschlag** keine installierbare App (PWA): Das Portal ist nur im internen Netz erreichbar, offline gibt es nichts zu zeigen

### 1.4 Technik (entschieden)

SvelteKit 3, TypeScript strict, Node.js 26, SQLite (ab Etappe 2), ein Container, fertige Images aus der GitHub Container Registry. Gründe: [entscheidungen.md](entscheidungen.md).

## 2. Drei Adressen

| Adresse | Aufgabe | Zugang |
|---|---|---|
| Portal | Liste, Suche, Lesen | internes Netz, ohne Anmeldung |
| Verwaltung | Inhalte verwalten, Protokoll | internes Netz und Anmeldung am Proxy |
| Inhalte | nur hochgeladene Dateien | internes Netz, in einer Sandbox |

- **Muss** Jede Route gehört zu genau einer Adresse. Über die anderen antwortet sie wie eine Seite, die es nicht gibt (404). Unbekannte Hostnamen bekommen 421.
- **Muss** Ohne drei gültige, verschiedene Hostnamen startet die App nicht.

## 3. Rollen und Rechte

| Rolle | Darf |
|---|---|
| Lesen (alle im internen Netz) | Liste, Suche, Lesen, Herunterladen |
| Verwalten (alle mit Zugang zur Verwaltung) | alles, ohne Abstufung |

## 4. Anmeldung

- **Muss** Die Anmeldung übernimmt der Proxy vor der Verwaltungs-Adresse. Den Namen liest die App aus dem Kopffeld `IDENTITY_HEADER`.
- **Muss** Ohne erkannten Namen gibt es keine verändernden Funktionen: Die Verwaltung lehnt sie zentral ab (403).
- **Muss** Der Name gilt nur, wenn das Kopffeld genau einmal ankommt, höchstens 200 Zeichen lang ist und keine unsichtbaren Zeichen enthält.
- **[OFFEN]** Kommt der Name bei Anmeldung per SSO an? Klärt die Prüfseite. Falls nicht: Anmeldung direkt beim Identitätsanbieter (OIDC).

## 5. Funktionen

### 5.1 Portal

- **Muss** Liste im Terminal-Stil mit Titel, Beschreibung, Art, Datum, Titelfarbe und optionalem Emoji; keine Kategorien
- **Muss** Suche über Titel, Beschreibung und Text der Kapitel; Filter optional
- **Muss** Lesen im Portal oder als eigene Seite; Werkzeuge öffnen als eigene Seite
- **Muss** Links auf fremde Internetseiten sind in Inhalten gesperrt. Das Portal zeigt ihre Adresse zum Kopieren an (Etappe 3)
- **Muss** Mehrere Farbschemas, wählbar im Browser
- **Muss** Animiertes Logo, Matrix-Fehler in der Liste, Röhrenmonitor-Effekt alle 60 Sekunden. Ab Werk an, je Person abschaltbar, bei „Bewegung reduzieren“ aus
- **Muss** Version in der Fußzeile, führt zu den Neuigkeiten – **umgesetzt in 0.1.0**

### 5.2 Verwaltung

- **Muss** Explorer-Stil: Ordner, Hochladen, Herunterladen, Umbenennen, Verschieben, Papierkorb
- **Muss** Titel (Pflicht) und Beschreibung (optional) von Hand, nie aus der Datei übernommen
- **Muss** Die letzten 10 Fassungen je Inhalt mit Wiederherstellen; der Link bleibt gleich
- **Muss** Prüfung beim Hochladen: Größe, Pfade, Inhalt, Startseite, Platzhalter, Verbindungen nach außen
- **Muss** Inhalte ohne Weiterleitung ausliefern (auch `ordner/` ohne Schrägstrich-Korrektur): Die Sperre nach außen blockiert in Inhalten jede Weiterleitung
- **Muss** Protokoll, 12 Monate
- **Prüfseite** (0.1.0): Anmeldename, Kopffelder des Proxys (Geheimnisse nie im Klartext), Abschottung der Inhalte. Entfällt, wenn Etappe 2 fertig ist.

### 5.3 Zurückgestellt

Rollen und Rechte je Ordner, Mandanten, Bearbeiten im Browser, Statistik über Aufrufe, Name und Logo anpassen.

## 6. Schnittstellen

`GET /health` antwortet auf jedem Hostnamen mit `{ ok, version }`.

## 7. Etappen und Abnahme

| Etappe | Inhalt | Abnahme | Stand |
|---|---|---|---|
| 1 Vorprüfung | Grundgerüst, Workflows, Version, Anmeldung am Proxy, Sandbox | Image aus dem Workflow läuft. Der Anmeldename erscheint auf der Prüfseite. Alle Prüfungen der Abschottung zeigen „gut“. | gebaut, Abnahme offen |
| 2 Verwaltung | Hochladen, Prüfung, Ordner, Fassungen, Papierkorb, Protokoll | Ein Handbuch lässt sich hochladen, ersetzen, zurückholen und unverändert herunterladen. | |
| 3 Portal | Liste, Lesen, eigene Seite, Farbschemas | Am PC und bei 320 px nutzbar. Ab hier einsetzbar. | |
| 4 Suche und Effekte | Suche mit Textstellen, Filter, Effekte | Suche findet Text in Kapiteln. Effekte lassen sich abschalten. | |
| 5 Betrieb | Sicherung, Sicherheitsprüfung, Anleitung | Wiederherstellung getestet, keine offenen dringenden Funde. | |
