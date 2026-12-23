# Technische Entscheidungen

Neueste oben: Entscheidung, Grund, Version.

## 0.11.0 – 23.12.2026

| Entscheidung | Grund |
|---|---|
| Das Portal speichert stellvertretend für die Inhalte | `allow-same-origin` gäbe jedem Inhalt den Zugriff auf Portal, Verwaltung und die Daten aller anderen. |
| Werte kommen über den Namen des Rahmens hinein | `localStorage` antwortet sofort, eine Nachricht vom Portal käme erst nach den Skripten des Werkzeugs an. |
| Der Rahmen entsteht erst im Browser | Der Server kennt die Werte nicht. Ohne JavaScript erscheint der Inhalt wie bisher, ohne Werte. |
| Eingabefelder werden nicht von allein gemerkt | Das könnte Passwörter mitspeichern, und viele Werkzeuge rechnen danach nicht neu. |
| Gespeichert wird im Browser, nicht auf dem Server | Keine neuen Daten über Personen auf dem Server, keine Anmeldung zum Lesen nötig. |

## 0.10.0 – 23.12.2026

| Entscheidung | Grund |
|---|---|
| Eine Adresse für alles, drei bleiben möglich | Vorgabe: einfacher einzurichten und zu bedienen. Die Trennung übernehmen Route und Sandbox. Getrennte Hostnamen bleiben die stärkere Lösung, siehe [sicherheit.md](sicherheit.md). |
| Leere `ADMIN_ORIGIN` und `CONTENT_ORIGIN` statt eines Schalters | Eine Angabe genügt, nichts kann sich widersprechen. Ist nur eine leer, startet die App nicht: Das ist eher ein Tippfehler als Absicht. |
| Inhalte dürfen nur aus `/i/` laden, Seiten der App nur Skripte aus `/_app/` | `'self'` hieße bei einer gemeinsamen Adresse: alles. |
| Kein Rückgriff vom Portal auf den Anmeldenamen | Die App liest ihn weiter nur in der Verwaltung, auch wenn er jetzt überall ankommt. |

## 0.9.0 – 23.12.2026

| Entscheidung | Grund |
|---|---|
| Name in der Adresse statt Kennung, ohne Anhang | Vorgabe. Die Kennung schützt Veröffentlichtes nicht, die Liste zeigt es ohnehin. Entwürfe und alte Fassungen behalten ihre nicht erratbare Kennung. |
| Frühere Namen bleiben belegt | Ein verschickter Link darf nie bei etwas anderem ankommen. |
| Ein neuer Titel ändert den Namen nicht | Adressen sollen halten. Wer will, trägt einen neuen ein. |
| Eigene Seite als Rahmen im ganzen Fenster | In der Adresszeile steht nur noch die Portal-Adresse, der Inhalt bleibt in der Sandbox. |
| Angehängtes Skript meldet die Stelle | Das Portal kann nicht in die Sandbox sehen. Es steht am Ende, damit es Zeichensatz und Aufbau der Seite nicht verändert. |
| Weiterleitungen mit 307 | Ein Eintrag kann seinen früheren Namen zurückbekommen, der Browser darf sich nichts dauerhaft merken. |
| Neue Tabelle für Namen | Die bestehenden Tabellen bleiben unangetastet. Zurück auf 0.8.0 geht es nur mit der Sicherung von vorher. |

## 0.8.0 – 23.12.2026

| Entscheidung | Grund |
|---|---|
| Der Server liest die Seite hinter einem Link für den Vorschlag | Auftrag. Der Browser darf fremde Seiten nicht lesen. Ersetzt „Die App ruft Ziele nie ab“ aus 0.6.0. Abgerufen wird nur beim Eintragen, nie danach: weiterhin keine Prüfung auf tote Links. |
| Interne Adressen grundsätzlich gesperrt, ohne Ausnahmeliste | Sonst ließe sich der Server auf interne Systeme lenken. Folge: Für interne Seiten gibt es keinen Vorschlag. |
| Namen selbst auflösen und genau mit der geprüften Adresse verbinden | Ein Name kann bei der zweiten Anfrage auf etwas anderes zeigen. |
| Kein Abruf über einen Internet-Proxy | Der löst Namen selbst auf, die Prüfung der Adresse wäre wirkungslos. |
| Eigener kleiner Leser für Titel, Überschrift und Absatz | Gebraucht werden drei Angaben, das Ergebnis ist nur Text. Eine Bibliothek wäre eine neue Abhängigkeit für fremde Eingaben. |
| Vorschlag statt Übernahme | Seitentitel sind oft unbrauchbar. Wer einträgt, sieht und ändert ihn vor dem Speichern. |

## 0.7.1 – 23.12.2026

| Entscheidung | Grund |
|---|---|
| Der Link des Titels überdeckt die Zeile, ohne JavaScript | Mittelklick, Strg-Klick, Kontextmenü und Screenreader funktionieren wie bei jedem Link. Folge: Text in der Zeile lässt sich kaum noch markieren. |

## 0.7.0 – 23.12.2026

| Entscheidung | Grund |
|---|---|
| Farbe nach Art statt frei gewählt oder zufällig | Eine Farbe soll etwas bedeuten. Freie Farben wären in vielen Schemas nicht lesbar. |
| Die Spalte `color` bleibt in der Datenbank, wird aber nicht mehr benutzt | Keine Änderung an der Datenbank, der Weg zurück auf 0.6.0 bleibt offen, früher gewählte Farben sind dann wieder da. |
| Filter entfallen, nur die Reihenfolge bleibt | Die Suche leistet fast dasselbe. Gespeicherte Adressen mit Filter zeigen die normale Liste. |
| Reihenfolge ist ein Link, kein Knopf | Funktioniert ohne JavaScript und lässt sich teilen. |

## 0.6.0 – 23.12.2026

| Entscheidung | Grund |
|---|---|
| Links nur mit `https` und ohne Zugangsdaten | Vorgabe. Alle Leser sehen die Adresse. |
| Die App ruft Ziele nie ab | Sonst ließe sich der Server auf interne Systeme lenken. Folge: keine Prüfung auf tote Links, die Suche kennt nur Titel, Beschreibung und Adresse. |
| Immer neuer Tab, nie eingebettet | Viele Seiten verbieten das Einbetten, und die Abschottung bliebe nicht so streng. |
| Zusätzliche Spalte statt neuer Art in der Tabelle | Die bestehende Tabelle bleibt unangetastet, das Update kann nichts verlieren. |
| Keine Fassungen für Links | Eine Adresse ist eine Zeile. Die vorige steht im Protokoll. |

## 0.5.0 – 23.12.2026

| Entscheidung | Grund |
|---|---|
| Sicherung als eigener Dienst mit demselben Image | Kein zweites Image zu pflegen. Der Dienst hat kein Netz und keine offenen Ports. |
| Eigenes kleines Format aus tar, gzip und AES-256-GCM | Alles in Node.js enthalten, keine neue Abhängigkeit. Entschlüsselt ist es ein normales `tar.gz`. Der Schlüssel entsteht mit scrypt aus dem Passwort. |
| Jede Sicherung wird sofort vollständig zurückgelesen | Eine Sicherung, die niemand geprüft hat, ist keine. Strenger als ein wöchentlicher Test. |
| Volle Sicherung statt nur der Änderungen | Einfach und unabhängig voneinander. Braucht mehr Platz: grob die Größe der hochgeladenen Dateien mal elf. |
| Ohne Passwort läuft der Dienst leer, statt den Start zu verhindern | Ein Update darf das Portal nicht stilllegen. Die Verwaltung warnt sichtbar. |
| Suche in einem eigenen Thread | Eine teure Suche hielt sonst alle auf. Höchstens fünf Sekunden je Suche und 20 in der Warteschlange, danach bittet die Seite um Geduld. |
| Sperrdateien statt Absprache zwischen den Containern | App und Sicherung teilen nur das Volume. Dateien zählen nur, solange sie laufend erneuert werden, nach einem Absturz blockiert also nichts. |
| Abgelehnte Zugriffe ohne Namen im Log | Reicht, um Angriffe und falsche Einrichtung zu erkennen, ohne Personendaten im Container-Log. |
| Wiederherstellen löscht nie | Der Stand von vorher bleibt im Volume, bis ihn jemand entfernt. |

## 0.4.0 – 23.12.2026

| Entscheidung | Grund |
|---|---|
| Suche mit einfachem Textvergleich in SQLite statt Volltextindex | Deutsch hat zusammengesetzte Wörter: „drucker“ soll „Netzwerkdrucker“ finden. 20 MB Text dauern unter 0,1 Sekunden. Wird es deutlich mehr, passt ein Trigramm-Index an dieselbe Stelle. |
| Text wird beim Hochladen in Abschnitte geschnitten | Der Treffer führt zur Überschrift, nicht nur zum Buch. Höchstens 3.000 Abschnitte und 2 MB Text je Fassung. |
| Vereinheitlichte Schreibweise zusätzlich gespeichert | „Übersicht“, „uebersicht“ und „ÜBERSICHT“ sind gleich, die Anzeige behält das Original. |
| Suchwort steht in der Adresse | Teilen, Zurück-Taste und Betrieb ohne JavaScript funktionieren. Folge: siehe [datenschutz.md](datenschutz.md). |
| Tippfehler nur, wenn es das Wort nirgends gibt | Sonst kämen unerwartete Treffer. Die App sagt, was sie stattdessen gesucht hat. |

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
