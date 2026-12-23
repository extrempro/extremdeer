# Sicherheit

Ziel: OWASP ASVS 5.0 Level 2. Schutzbedarf: **normal** (keine Zugangsdaten zu anderen Systemen, nicht aus dem Internet erreichbar, kaum Personendaten). Das gilt nur, solange keine vertraulichen Unterlagen eingestellt werden: Jeder im internen Netz kann alles lesen.

Eine vollständige Prüfung nach ASVS folgt in Etappe 5.

## Grundlagen

| Thema | Umsetzung | Nachweis |
|---|---|---|
| Trennung der Adressen | Route gehört zu genau einer Adresse, sonst 404; unbekannter Host 421 | `sites.test.ts`, `start.spec.ts` |
| Hochgeladene Inhalte | eigene Adresse, CSP `sandbox` ohne `allow-same-origin` und ohne neue Fenster, keine Anfragen und Formulare nach außen, `Connection-Allowlist` für Links, Weiterleitungen und WebRTC, Einbetten nur durch Portal und Verwaltung | `headers.test.ts`, `start.spec.ts` |
| Portal und Verwaltung | CSP mit Nonce, keine fremden Quellen, nicht einbettbar, `nosniff` | `vite.config.ts`, `headers.ts` |
| Jede Antwort | `server.ts` prüft den Hostnamen und setzt Schutz-Kopffelder, auch für statische Dateien und Weiterleitungen | `scripts/ci-container.sh` |
| Anmeldename | nur bei genau einem Kopffeld, ohne unsichtbare Zeichen; ohne Namen lehnt die Verwaltung Änderungen ab | `identity.test.ts`, `start.spec.ts` |
| Prüfseite | zeigt nur Kopffelder der eigenen Anfrage; Werte nur bei bekannten Feldern, sonst die Länge | `identity.test.ts` |
| Hochladen | nur mit Anmeldename und von der eigenen Seite; Grenzen für Größe, Zahl und entpackte Menge; keine Verknüpfungen, keine Pfade nach außen; Prüfsumme je Datei | `zip.test.ts`, `library.test.ts`, `verwaltung.spec.ts` |
| Ablage | Dateien liegen unter Nummern, Pfade aus dem ZIP erreichen nie das Dateisystem | `library.test.ts` |
| Entwürfe und Papierkorb | unter der öffentlichen Kennung nicht erreichbar | `library.test.ts`, `verwaltung.spec.ts` |
| Portal | gibt keine Namen, Dateinamen, Ordner und Vorschau-Kennungen heraus; Links aus Inhalten nur als Text; Original nur als Download | `library.test.ts`, `portal.spec.ts` |
| Suche | nur Veröffentlichtes in der aktuellen Fassung; Eingabe höchstens 100 Zeichen und 8 Wörter, als Parameter an die Datenbank; Ausgabe nur als Text | `search.test.ts`, `library.test.ts`, `suche.spec.ts` |
| Markdown | wird nur auf der Inhalte-Adresse und in der Sandbox als HTML ausgeliefert, höchstens 256 KB je Datei, begrenzte Verschachtelung | `markdown.test.ts`, `portal.spec.ts` |
| Änderungen | Anmeldename, Herkunft und Größe werden zentral geprüft, jede Änderung steht im Protokoll | `hooks.server.ts`, `verwaltung.spec.ts` |
| Container | nicht root, schreibgeschützt, ohne Rechte, ohne npm, Speicher- und CPU-Grenze | `scripts/ci-container.sh` |
| Lieferkette | Pakete mindestens 7 Tage alt, Actions per Commit, Basis-Image per Digest, Trivy vor dem Veröffentlichen, veröffentlicht wird genau das geprüfte Image, SBOM, Herkunftsnachweis | `.github/workflows` |

## Voraussetzungen im Betrieb

- Die App vertraut dem Kopffeld mit dem Anmeldenamen. Sie darf deshalb **nur über den Proxy** erreichbar sein, und der Proxy muss ein vom Browser mitgeschicktes gleichnamiges Feld überschreiben oder entfernen.
- Die Verwaltungs-Adresse muss am Proxy eine Anmeldung verlangen.

## Bewusste Entscheidungen

- **Inhalte mit `Cross-Origin-Resource-Policy: cross-origin`:** Seiten in der Sandbox haben keine Herkunft, ihre eigenen Dateien gelten daher als fremd.
- **Inline-Skripte in Inhalten erlaubt:** Fertige Handbücher und Werkzeuge brauchen sie. Schutz bietet die Sandbox, nicht das Verbot.
- **Wer die Kennung einer Vorschau hat, kann sie öffnen:** Das gilt für Entwürfe, zurückgezogene Inhalte und ältere Fassungen, nicht im Papierkorb. Die Inhalte-Adresse kennt keine Anmeldung. Die Kennungen haben 128 Bit und stehen nur in der Verwaltung.
- **Browser ohne `Connection-Allowlist`** (Firefox und Safari, Stand Dezember 2026)**:** Dort bleiben Links, Weiterleitungen und WebRTC aus Inhalten heraus möglich. Inhalte erreichen auch dann weder Portal noch Verwaltung, Cookies oder Speicher. Wer das ausschließen will, begrenzt ausgehende Verbindungen im Netz. Die Prüfseite zeigt, ob der eigene Browser sperrt.
- **Dialoge und Downloads in Inhalten erlaubt:** Werkzeuge drucken, fragen nach und exportieren Dateien. Inhalte stellen nur Verwaltende ein.
- **Zwischenablage:** Eingebettete Inhalte dürfen nach einem Klick hineinschreiben, aber nicht lesen.
- **HTML in Markdown erlaubt:** Es läuft in derselben Sandbox wie hochgeladenes HTML.
- **Workflows im Pull Request:** GitHub führt die Fassung aus dem Pull Request aus. Änderungen unter `.github/` beim Merge selbst ansehen.
- **Werkzeuge der CI:** Semgrep ist auf eine Version festgelegt, seine Unterpakete nicht. Der Job hat nur Leserechte.

## Nachprüfung 0.4.0

Berührt: Suche, Auslesen der Inhalte, Leseseite, Datenbank, Paketdateien. Geprüft am 23.12.2026 von einem unabhängigen Prüfer gegen eine laufende Instanz und im Browser, nur lokal. Behebbare Funde sind behoben und mit Tests abgesichert; ihre Beschreibung folgt nach dem Ausrollen.

Ohne Fund geprüft: SQL-Injection über die Suche; HTML in Suchwörtern, Textstellen, Überschriften und Sprungmarken; Entwürfe, Zurückgezogenes, Papierkorb und ältere Fassungen über Treffer, Trefferzahl, Vorschläge und Antwortzeit; Sprünge nach außen oder in fremde Inhalte; Trennung der drei Adressen; präparierte ZIP-Dateien; fehlerhafte Parameter.

Nicht geprüft: Verhalten hinter dem echten Proxy, HTTPS, automatisches Löschen im Zeitsprung, Dauerlast.

- **Suche ohne Begrenzung je Person:** Wer das Portal erreicht, kann beliebig oft suchen. Eine Suche dauert bei 20 MB Text unter 0,2 Sekunden.

## Nachprüfung 0.3.0

Berührt: Portal, Auslieferung der Inhalte, Upload, Datenbank, Paketdateien, Container-Test. Geprüft am 23.12.2026 von einem unabhängigen Prüfer gegen eine laufende Instanz und im Browser, nur lokal. Behebbare Funde sind behoben und mit Tests abgesichert; ihre Beschreibung folgt nach dem Ausrollen.

Ohne Fund geprüft: HTML in Titeln, Linktexten, Linkadressen, Dateinamen, Cookie und Parameter; Ausbruch aus dem Rahmen (Cookies, Speicher, Navigation, Anfragen nach außen); Entwürfe, Zurückgezogenes und Papierkorb über alle neuen Seiten; Preisgabe von Namen, Dateinamen und Kennungen; Trennung der drei Adressen; Zwischenspeicher; Herkunft von `markdown-it` und Unterpaketen.

Nicht geprüft: Verhalten hinter dem echten Proxy, HTTPS, Firefox und Safari, Dauerlast.

## Nachprüfung 0.2.0

Berührt: Upload, ZIP-Leser, Auslieferung der Inhalte, Schreibzugriffe der Verwaltung, Datenbank, Container. Geprüft am 23.12.2026 von einem unabhängigen Prüfer gegen eine laufende Instanz, nur lokal. 

| # | Fund (vor der Veröffentlichung) | Schwere | Stand |
|---|---|---|---|
| P1 | Das Kopffeld `ETag` enthielt die Kennung der Vorschau. Wer einen Inhalt gelesen hatte, konnte ihn auch nach dem Zurückziehen öffnen | mittel | behoben vor 0.2.0: nur noch ein Hashwert, `library.test.ts` |

Ohne Fund geprüft: präparierte ZIP-Dateien (Pfadausbruch, Verknüpfungen, Bomben, falsche Größen und Prüfsummen, doppelte Namen), Reste nach abgebrochenen Uploads, Pfadtricks bei der Auslieferung, Trennung der drei Adressen, Schreibzugriffe von fremder Herkunft, Zugriff auf Uploads anderer, HTML in Titeln und Namen, SQL-Injection, gleichzeitige Änderungen.

Nicht geprüft: Containerstart durch den Prüfer (läuft in der CI), Verhalten hinter dem echten Proxy, Dauerlast.

- **Speicherplatz:** Höchstens 30 offene Uploads zu je 400 MB entpackt, nach 24 Stunden gelöscht. Das Volume braucht entsprechend Platz.
- **`latest`:** wird erst nach Prüfung und Herkunftsnachweis gesetzt und zeigt auf dasselbe Image wie die Versionsnummer.

## Nachprüfung 0.1.1 (23.12.2026)

Berührt: Trennung der Adressen, Kopffelder, Prüfseite, Container, Workflows. Anlass war die unabhängige Prüfung von 0.1.0 in zwei Runden. 0.1.1 ist im Einsatz.

| # | Fund in 0.1.0 | Schwere | Stand |
|---|---|---|---|
| P1 | Inhalte konnten über Links, Weiterleitungen, Fenster und WebRTC Daten nach außen geben | mittel | behoben mit `Connection-Allowlist`; ohne Unterstützung im Browser bleibt ein Rest, siehe oben |
| P2 | Fenster aus Inhalten liefen außerhalb der Sandbox | niedrig | behoben, Fenster gesperrt |
| P3 | Prüfseite zeigte Geheimnisse mit ungewöhnlichem Feldnamen im Klartext | niedrig | behoben, Erlaubnisliste |
| P4 | Mehrfach gesendeter Anmeldename und unsichtbare Zeichen wurden übernommen | niedrig | behoben |
| P5 | Hostname wurde vor dem Vergleich umgeformt | niedrig | behoben, Vergleich mit dem rohen Wert |
| P6 | Statische Dateien und Weiterleitungen ohne Schutz-Kopffelder | niedrig | behoben mit `server.ts` |
| P7 | Die CI-Prüfung ließ sich mit Zeilenumbruch im Dateinamen täuschen | niedrig | behoben |
| P8 | Veröffentlichtes Image war nicht zwingend das geprüfte | niedrig | behoben |
| P9 | Filter der Prüfseite ließ sich mit langen Werten überlasten (erst durch die Korrektur entstanden, nie veröffentlicht) | mittel | behoben |

## Nachprüfung CodeQL-Action 4.39.7 (23.12.2026)

Berührt: `.github/workflows/codeql.yml`. Nur die Version des Prüfwerkzeugs ändert sich, von 4.39.5 auf 4.39.7. Der eingetragene Commit gehört zum offiziellen Tag `v4.39.7`. Rechte und Auslöser des Workflows bleiben gleich. Die neue Version schließt eine Lücke, durch die Zugangsdaten für fremde Registrys und Repositorys sichtbar werden konnten; dieses Repo übergibt keine.

## Nachprüfung 0.1.0 (22.12.2026)

Berührt: alle sicherheitskritischen Pfade (erste Version). Versucht und als Test festgehalten:

- Verwaltung und Inhalte über falsche Adressen, auch kodiert und als Datenabruf (`__data.json`)
- fremder Host, ähnlicher Host, gleicher Host mit anderem Port
- Speicher, Cookies, umgebende Seite und Verbindungen nach außen aus einem Inhalt heraus, eingebettet und als eigene Seite
- Geheimnisse in Kopffeldern auf der Prüfseite

Die unabhängige Prüfung ist am 23.12.2026 nachgeholt, siehe 0.1.1.
