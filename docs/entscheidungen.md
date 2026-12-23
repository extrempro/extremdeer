# Technische Entscheidungen

Neueste oben: Entscheidung, Grund, Version.

## 0.3.0 – 23.12.2026

| Entscheidung | Grund |
|---|---|
| `markdown-it` für Markdown | Markdown hat viele Sonderfälle, ein eigener Umwandler wäre fehleranfällig. MIT, gepflegt, sechs kleine Unterpakete vom selben Umfeld. |
| Markdown wird beim Abruf umgewandelt, HTML darin bleibt erhalten | Das Original bleibt unverändert. Die Seite läuft in derselben Sandbox wie jede hochgeladene HTML-Seite, HTML darin bringt also nichts Neues. |
| Markdown über 256 KB bleibt reiner Text | Eine böswillige Datei könnte den Server sonst sekundenlang beschäftigen. |
| Links nach außen beim Hochladen auslesen | Das Portal sieht nicht in die Sandbox hinein. Links, die erst ein Skript erzeugt, fehlen deshalb. |
| Adressen zum Kopieren statt zum Anklicken | Vorgabe seit 0.1.1: Kein Weg führt mit einem Klick aus den Inhalten nach außen. |
| Farbschema in einem Cookie | Der Server kennt die Farben schon bei der ersten Antwort, nichts blitzt auf. Portal und Verwaltung merken sich ihre Wahl getrennt. |
| Eingebettete Inhalte dürfen in die Zwischenablage schreiben | Handbücher haben Knöpfe zum Kopieren von Befehlen. Der Browser verlangt dafür einen Klick, Lesen bleibt gesperrt. |

## 0.2.0 – 23.12.2026

| Entscheidung | Grund |
|---|---|
| SQLite aus Node.js (`node:sqlite`) ohne ORM | Keine zusätzliche Abhängigkeit. Alle Abfragen stehen in einer Datei, ein ORM würde hier mehr kosten als sparen. Abweichung vom Steckbrief, der Drizzle vorsah. |
| Eigener kleiner ZIP-Leser | Die ZIP-Funktionen von Node.js sind noch experimentell, eine Bibliothek wäre eine neue Abhängigkeit für fremde Eingaben. Gelesen wird nur, was übliche Programme schreiben, mit festen Grenzen und Tests. |
| Dateien liegen unter Nummern, Pfade nur in der Datenbank | Ein Pfad aus einem ZIP erreicht nie das Dateisystem. |
| Original wird zusätzlich aufgehoben | Der Download ist Byte für Byte die hochgeladene Datei. |
| Upload als reiner Datenstrom statt als Formular | Die Datei muss nicht in den Arbeitsspeicher passen. |
| Adresse eines Inhalts ist zufällig | Bleibt gleich, wenn Titel oder Ordner sich ändern. |
| Zeitangaben und Zahlen im Protokoll als fertiger Text | Das Protokoll bleibt lesbar, auch wenn der Inhalt gelöscht ist. |

## 0.1.1 – 23.12.2026

| Entscheidung | Grund |
|---|---|
| Links nach außen in Inhalten gesperrt | Über einen Link lassen sich Daten mitgeben. Folge: Auch normale Links in Handbüchern gehen nicht, ebenso neue Fenster (`target="_blank"`). |
| `Connection-Allowlist` zusätzlich zur CSP | Die CSP kennt keine Regel für Links, Weiterleitungen und WebRTC. |
| Eigener Server `server.ts` vor dem Adapter | Statische Dateien und Weiterleitungen beantwortet der Adapter, bevor `hooks.server.ts` läuft. |
| Prüfseite mit Erlaubnisliste | Welche Felder ein Proxy schickt, ist offen. Unbekanntes zeigt nur die Länge. |
| Einmal bauen, prüfen, genau dieses Image veröffentlichen | Ein zweiter Bau könnte abweichen. |

## 0.1.0 – 22.12.2026

| Entscheidung | Grund |
|---|---|
| Drei Adressen statt drei Container | Eine App ist einfacher zu betreiben. Getrennte Hostnamen reichen, damit der Browser Inhalte, Portal und Verwaltung trennt. |
| Zuordnung nach getroffener Route, nicht nach Pfad | Kodierte Schreibweisen (`/%76erwaltung`) umgehen einen Textvergleich, die Route nicht. |
| Sandbox ohne `allow-same-origin`, zusätzlich eigene Adresse | Werkzeuge bringen fremdes JavaScript mit. Folge: Sie können im Browser nichts dauerhaft speichern. |
| Anfragen nach außen für Inhalte gesperrt | Inhalte sollen vollständig sein und keine Daten nach draußen geben. Folge: Schriften und Skripte aus dem Internet laden nicht. |
| SQLite statt PostgreSQL (ab Etappe 2) | Kleine Installation ohne Mandanten und Benutzerkonten. Kommen getrennte Rechte dazu, ist ein Umzug nötig. |
| Anmeldung am Proxy statt in der App | Vorgabe. Ob der Name ankommt, klärt die Prüfseite. |
| Release zuletzt, Image vorher geprüft | Es gibt kein Release ohne geprüftes Image. `latest` zeigt auf dasselbe Image wie die neueste Version. Im Betrieb empfohlen bleibt die feste Version: Sie macht Updates bewusst und das Zurückgehen einfach. |
| Keine PWA | Nur im internen Netz erreichbar, offline ohne Nutzen. |
| `style-src-attr 'unsafe-inline'` | SvelteKit versteckt seine Ansage für Screenreader mit einem Style-Attribut. Style-Blöcke bleiben gesperrt. |
