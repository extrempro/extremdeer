# Sicherheit

Ziel: OWASP ASVS 5.0 Level 2. Schutzbedarf: **normal** (keine Zugangsdaten zu anderen Systemen, nicht aus dem Internet erreichbar, kaum Personendaten). Das gilt nur, solange keine vertraulichen Unterlagen eingestellt werden: Jeder im internen Netz kann alles lesen.

Grundlage: OWASP ASVS 5.0.0, Level 2. Vollprüfung am 23.12.2026 für Version 0.5.0, siehe „Stand je ASVS-Kapitel“. Sie ersetzt keinen externen Penetrationstest.

## Grundlagen

| Thema | Umsetzung | Nachweis |
|---|---|---|
| Trennung der Bereiche | Route gehört zu genau einem Bereich, danach richten sich Anmeldename, Schutz-Kopffelder und erlaubte Methoden; mit getrennten Hostnamen über die falsche Adresse 404; unbekannter Host 421 | `sites.test.ts`, `start.spec.ts`, `eine-adresse.spec.ts` |
| Hochgeladene Inhalte | jede Antwort mit CSP `sandbox` ohne `allow-same-origin` und ohne neue Fenster, keine Anfragen und Formulare, Dateien nur aus `/i/`, `Connection-Allowlist` für Links, Weiterleitungen und WebRTC, Einbetten nur durch Portal und Verwaltung | `headers.test.ts`, `start.spec.ts` |
| Portal und Verwaltung | CSP mit Nonce, Skripte nur aus `/_app/`, Rahmen nur für Inhalte, keine fremden Quellen, nicht einbettbar, `nosniff` | `vite.config.ts`, `headers.ts` |
| Jede Antwort | `server.ts` prüft den Hostnamen und setzt Schutz-Kopffelder, auch für statische Dateien und Weiterleitungen | `scripts/ci-container.sh` |
| Anmeldename | nur bei genau einem Kopffeld, ohne unsichtbare Zeichen; ohne Namen lehnt die Verwaltung Änderungen ab | `identity.test.ts`, `start.spec.ts` |
| Prüfseite | zeigt nur Kopffelder der eigenen Anfrage; Werte nur bei bekannten Feldern, sonst die Länge | `identity.test.ts` |
| Hochladen | nur mit Anmeldename und von der eigenen Seite; Grenzen für Größe, Zahl und entpackte Menge; keine Verknüpfungen, keine Pfade nach außen; Prüfsumme je Datei | `zip.test.ts`, `library.test.ts`, `verwaltung.spec.ts` |
| Ablage | Dateien liegen unter Nummern, Pfade aus dem ZIP erreichen nie das Dateisystem | `library.test.ts` |
| Entwürfe und Papierkorb | unter der öffentlichen Kennung nicht erreichbar | `library.test.ts`, `verwaltung.spec.ts` |
| Portal | gibt keine Namen, Dateinamen, Ordner und Vorschau-Kennungen heraus; Links aus Inhalten nur als Text; Original nur als Download | `library.test.ts`, `portal.spec.ts` |
| Eingetragene Links | nur `https`, ohne Zugangsdaten, ohne unsichtbare Zeichen; geprüft auf dem Server; öffnen ohne Herkunft und ohne Zugriff auf das Portal| `url.test.ts`, `links.spec.ts` |
| Abruf für Vorschläge | nur mit Anmeldename und von der eigenen Seite; nur `https`, Port 443 und Hostnamen; alle aufgelösten Adressen müssen öffentlich sein, verbunden wird genau mit der geprüften, bei jeder Weiterleitung neu; Zertifikat geprüft; höchstens 512 KB, 6 Sekunden, 3 Weiterleitungen, 3 zugleich; weitergegeben wird nur Titel und Beschreibung als Text | `fetch-page.test.ts`, `suggest.test.ts`, `links.spec.ts` |
| Namen in der Adresse | nur a–z, 0–9 und Bindestrich; öffnen nur Veröffentlichtes, sonst dieselbe Antwort wie bei Unbekanntem; feste Seiten der App haben Vorrang | `slug.test.ts`, `library.test.ts`, `portal.spec.ts` |
| Meldungen aus Inhalten | zählen nur aus dem eigenen Rahmen; angenommen wird allein eine Stelle im selben Inhalt, als Text in der eigenen Adresse | `place.test.ts`, `portal.spec.ts` |
| Gespeicherte Werte von Inhalten | liegen im Browser unter der Portal-Adresse, je Inhalt getrennt; ein Inhalt bekommt nur die eigenen und kann nur diese ändern, wohin geschrieben wird, bestimmt das Portal; Anzahl, Größe und Form begrenzt | `kept.test.ts`, `keeper.test.ts`, `werte.spec.ts` |
| Suche | nur Veröffentlichtes in der aktuellen Fassung; Eingabe höchstens 100 Zeichen und 8 Wörter, als Parameter an die Datenbank; Ausgabe nur als Text | `search.test.ts`, `library.test.ts`, `suche.spec.ts` |
| Markdown | wird nur auf der Inhalte-Adresse und in der Sandbox als HTML ausgeliefert, höchstens 256 KB je Datei, begrenzte Verschachtelung | `markdown.test.ts`, `portal.spec.ts` |
| Änderungen | Anmeldename, Herkunft und Größe werden zentral geprüft, jede Änderung steht im Protokoll | `hooks.server.ts`, `verwaltung.spec.ts` |
| Container | nicht root, schreibgeschützt, ohne Rechte, ohne npm, Speicher- und CPU-Grenze | `scripts/ci-container.sh` |
| Sicherung | AES-256-GCM, Schlüssel mit scrypt (N = 2^17), je Datei neues Salz; Einspielen erst nach vollständiger Prüfung; eigener Dienst ohne Netz | `backup.test.ts`, `scripts/ci-container.sh` |
| Überlastung | Suche in eigenem Thread mit Zeitlimit und Warteschlange; Grenzen für Uploads, Markdown und Textauszug | `search-pool.test.ts`, `library.test.ts`, `markdown.test.ts` |
| Protokoll | Änderungen in der Verwaltung mit Namen; abgelehnte Zugriffe im Container-Log ohne Namen, begrenzt je Minute | `refusals.test.ts`, `library.test.ts` |
| Lieferkette | Pakete mindestens 7 Tage alt, Actions per Commit, Basis-Image per Digest, Trivy vor dem Veröffentlichen, veröffentlicht wird genau das geprüfte Image, SBOM, Herkunftsnachweis | `.github/workflows` |

## Voraussetzungen im Betrieb

- Die App vertraut dem Kopffeld mit dem Anmeldenamen. Sie darf deshalb **nur über den Proxy** erreichbar sein, und der Proxy muss ein vom Browser mitgeschicktes gleichnamiges Feld überschreiben oder entfernen.
- Der Proxy muss die Anmeldung verlangen, bei getrennten Adressen vor der Verwaltung. **Bei einer gemeinsamen Adresse kann er Lesen und Verwalten nicht unterscheiden: Jeder mit erkanntem Namen darf verwalten.** Sollen manche nur lesen, braucht es getrennte Adressen.
- Der Proxy darf die Kopffelder der App nicht entfernen oder ersetzen, vor allem nicht `Content-Security-Policy`. Die Prüfseite zeigt es.

## Bewusste Entscheidungen

- **Eine Adresse für Portal, Verwaltung und Inhalte:** Mit eigenen Hostnamen trennt der Browser Inhalte doppelt, durch Hostname und Sandbox. Mit einer Adresse hängt es allein an der Sandbox: Fehlte sie, etwa durch einen Fehler im Browser oder einen Proxy, der Kopffelder streicht, könnte ein Inhalt im Namen der angemeldeten Person verwalten. Vertretbar, weil nur Verwaltende Inhalte einstellen, Lesende und Verwaltende dieselben sind und die App nur im internen Netz steht. Trifft das nicht zu: getrennte Adressen einrichten.
- **Inhalte mit `Cross-Origin-Resource-Policy: cross-origin`:** Seiten in der Sandbox haben keine Herkunft, ihre eigenen Dateien gelten daher als fremd.
- **Inline-Skripte in Inhalten erlaubt:** Fertige Handbücher und Werkzeuge brauchen sie. Schutz bietet die Sandbox, nicht das Verbot.
- **Wer die Kennung einer Vorschau hat, kann sie öffnen:** Das gilt für Entwürfe, zurückgezogene Inhalte und ältere Fassungen, nicht im Papierkorb. Inhalte prüfen keinen Anmeldenamen. Die Kennungen haben 128 Bit und stehen nur in der Verwaltung.
- **Browser ohne `Connection-Allowlist`** (Firefox und Safari, Stand Dezember 2026)**:** Dort bleiben Links, Weiterleitungen und WebRTC aus Inhalten heraus möglich. Inhalte erreichen auch dann weder Portal noch Verwaltung, Cookies oder Speicher. Wer das ausschließen will, begrenzt ausgehende Verbindungen im Netz. Die Prüfseite zeigt, ob der eigene Browser sperrt.
- **Dialoge und Downloads in Inhalten erlaubt:** Werkzeuge drucken, fragen nach und exportieren Dateien. Inhalte stellen nur Verwaltende ein.
- **Zwischenablage:** Eingebettete Inhalte dürfen nach einem Klick hineinschreiben, aber nicht lesen.
- **HTML in Markdown erlaubt:** Es läuft in derselben Sandbox wie hochgeladenes HTML.
- **Workflows im Pull Request:** GitHub führt die Fassung aus dem Pull Request aus. Änderungen unter `.github/` beim Merge selbst ansehen.
- **Werkzeuge der CI:** Semgrep ist auf eine Version festgelegt, seine Unterpakete nicht. Der Job hat nur Leserechte.

- **Der Server ruft eingetragene Adressen ab:** Das können nur Verwaltende auslösen. Wer eine Adresse einträgt, erfährt, ob der Server sie erreicht und ob ein Name intern vergeben ist. Interne Systeme mit **öffentlicher** Adresse kann die App nicht erkennen; dafür die Regel in der Firewall setzen, siehe [inbetriebnahme.md](inbetriebnahme.md).

- **Inhalte füllen das Fenster unter der Portal-Adresse:** Ein Inhalt könnte so aussehen wie das Portal selbst. Direkt unter `/i/…` geöffnet, kann er bei einer gemeinsamen Adresse auch die Adresszeile auf eine Seite der App umschreiben. Auf dessen Daten kommt er auch dann nicht. Inhalte stellen nur Verwaltende ein.
- **Namen von Links leiten weiter:** `/<Name>/` eines eingetragenen Links führt auf die fremde Seite. Ziele tragen nur Verwaltende ein.

- **Werkzeuge speichern im Browser:** Was sie ablegen, bestimmen sie selbst. Es liegt unverschlüsselt im Browser und ist an einem gemeinsam benutzten Gerät für andere sichtbar. Zugangsdaten gehören nicht in solche Werkzeuge. Alle Inhalte teilen sich den Platz des Browsers für diese Adresse; ein Inhalt, der ihn mehrfach füllt, nimmt ihn anderen weg.

## Stand je ASVS-Kapitel

Version 0.5.0, 23.12.2026. Bewertet je Kapitel, nicht jede einzelne Anforderung.

| Kapitel | Stand | Umsetzung |
|---|---|---|
| V1 Kodierung und Injection | erfüllt | Ausgabe nur als Text, Datenbank nur mit Parametern, kein HTML aus Nutzertexten in Portal und Verwaltung |
| V2 Validierung und Geschäftslogik | erfüllt | alle Eingaben gegen feste Grenzen, auch bei gleichzeitigen Anfragen |
| V3 Web-Frontend | erfüllt | CSP mit Nonce, Herkunft geprüft, Einbetten gesperrt, Inhalte in einer Sandbox, auf Wunsch auf eigener Adresse |
| V4 API und Webdienste | erfüllt | Hostname und Methode geprüft, Adressen getrennt |
| V5 Dateien | erfüllt | eigener ZIP-Leser mit Grenzen, Ablage unter Nummern, Auslieferung mit festem Typ |
| V6 Authentifizierung | Aufgabe des Proxys | die App übernimmt nur einen eindeutigen Namen |
| V7 Sitzungen | Aufgabe des Proxys | die App hat keine eigenen |
| V8 Autorisierung | erfüllt | Prüfung zentral auf dem Server; alle Verwaltenden haben gewollt gleiche Rechte |
| V9 Eigenständige Tokens | nicht zutreffend | |
| V10 OAuth und OIDC | Aufgabe des Proxys | |
| V11 Kryptografie | erfüllt | nur für die Sicherung, nur Verfahren aus Node.js |
| V12 Sichere Kommunikation | teilweise | HSTS gesetzt; TLS liegt beim Proxy und ist dort zu prüfen |
| V13 Konfiguration | erfüllt | Container gehärtet, keine Geheimnisse im Image; Passwort der Sicherung auch als Docker-Secret |
| V14 Datenschutz | erfüllt | [datenschutz.md](datenschutz.md), Verwaltung wird nicht zwischengespeichert |
| V15 Sicheres Programmieren und Architektur | erfüllt | Pakete festgeschrieben und geprüft, Störfälle der Sicherung getestet |
| V16 Protokoll und Fehlerbehandlung | teilweise | Ablehnungen bewusst ohne Namen; keine Weitergabe an ein zentrales Log, das macht der Betrieb |
| V17 WebRTC | nicht zutreffend | in Inhalten gesperrt |

## Offene Punkte für den Betrieb

- Gegenprobe zum Anmeldenamen am echten Proxy nach jeder Änderung dort wiederholen ([inbetriebnahme.md](inbetriebnahme.md), Schritt 3).
- Der Port der App darf nur für den Proxy erreichbar sein.
- Ausgehend dem Container nur DNS und Port 443 ins Internet erlauben, eigene Netze sperren ([inbetriebnahme.md](inbetriebnahme.md), Schritt 1).
- Sicherungen auf ein anderes Gerät legen und das Wiederherstellen einmal im Jahr üben.
- Prüfung nach größeren Änderungen wiederholen.

## Nachprüfung 0.11.0

Berührt: Auslieferung der Inhalte, neue Skripte darin, Paketdateien. Geprüft am 23.12.2026 von einem unabhängigen Prüfer gegen eine laufende Instanz mit präparierten Inhalten im Browser, nur lokal. Keine Funde der Stufe hoch: kein Ausbruch, kein HTML aus Werten oder Titeln, kein Lesen oder Ändern gespeicherter Werte anderer Inhalte.

| # | Fund (vor der Veröffentlichung) | Schwere | Bezug | Stand |
|---|---|---|---|---|
| P1 | Zwei präparierte Inhalte konnten mit Steuerzeichen den ganzen Platz des Browsers belegen; andere speicherten dann nichts mehr | mittel | V15 | behoben vor 0.11.0: gezählt wird, was wirklich geschrieben wird, `kept.test.ts`. Rund zehn volle Inhalte füllen ihn weiterhin |
| P2 | Seiten mit einer XML-Zeile vor dem Doctype erschienen nach alten Darstellungsregeln; ungewöhnliche Kommentare verschoben das Skript | mittel | V1 | behoben vor 0.11.0, `keeper.test.ts` |
| P3 | Folgte man in einem Inhalt einem Link auf einen anderen, sah dieser die Werte des ersten | niedrig | V8 | behoben vor 0.11.0, `keeper.test.ts` |
| P4 | Passte eine Änderung nicht mehr hinein, gingen auch andere verloren | niedrig | V2 | behoben vor 0.11.0, `kept.test.ts` |
| P5 | Werte, die ein Werkzeug erst beim Verlassen der Seite speichert, gehen verloren | niedrig | V2 | bekannte Grenze, siehe [spec.md](spec.md) |

Ohne Fund geprüft: Meldungen aus verschachtelten Rahmen, falsche Schlüssel und Typen, Flut großer und kleiner Meldungen, Löschen während geschrieben wird, Länge und Zwischenspeicher der Auslieferung, offene Dateien nach abgebrochenen Anfragen, präparierte Seitenanfänge gegen die Erkennung.

Nicht geprüft: Firefox und Safari, echte Handys.

## Nachprüfung 0.10.0

Berührt: Zuordnung der Anfragen zu den Bereichen, Schutz-Kopffelder, Einrichtung, Container. Geprüft am 23.12.2026 von einem unabhängigen Prüfer gegen eine laufende Instanz mit einer Adresse und eine mit drei, mit präparierten Inhalten im Browser, nur lokal. Keine Funde der Stufe hoch oder mittel. Kein Weg gefunden, auf dem ein Inhalt Portal oder Verwaltung liest oder ändert oder ohne Sandbox ausgeliefert wird.

| # | Fund (vor der Veröffentlichung) | Schwere | Bezug | Stand |
|---|---|---|---|---|
| P1 | Ein direkt geöffneter Inhalt kann die Adresszeile auf eine Seite der App umschreiben und deren Aussehen nachahmen | niedrig | V3 | bewusst so, siehe oben |
| P2 | Fehlerseiten zu kaputten Adressen unter `/i/` sind Seiten der App und tragen keine Sandbox; sie enthalten nichts Hochgeladenes | Info | V3 | bewusst so |

Ohne Fund geprüft: rund 4900 Anfragen mit verschiedenen Methoden, Schreibweisen des Pfads, Teilabrufen und Zwischenspeicher; aus einem Inhalt heraus Cookies, Speicher, Worker, Anfragen, Formulare, neue Fenster, umgebende Seite; hochgeladene Dateien als Skript der App; Änderungen von fremder Herkunft; fehlender, doppelter und unlesbarer Anmeldename; falsche und doppelte Hostnamen; Trennung bei drei Adressen.

Nicht geprüft: Firefox und Safari, echter Proxy samt Zwischenspeicher, HTTPS.

## Nachprüfung 0.9.0

Berührt: Adressen und Weiterleitungen des Portals, Auslieferung der Inhalte, Datenbank, Formulare der Verwaltung, Paketdateien. Geprüft am 23.12.2026 von einem unabhängigen Prüfer gegen eine laufende Instanz und im Browser, nur lokal.

| # | Fund (vor der Veröffentlichung) | Schwere | Bezug | Stand |
|---|---|---|---|---|
| P1 | HTML-Seiten, die jemand anfragt und nicht liest, ließen die Datei offen; nach genug Anfragen antwortete die App bis zum Neustart mit Fehlern | hoch | V15 | behoben vor 0.9.0, `delivery.test.ts` |
| P2 | Ein Inhalt konnte in die Adresszeile eine andere Seite des Portals schreiben | niedrig | V3 | behoben vor 0.9.0, `place.test.ts`, `portal.spec.ts` |
| P3 | Die Kennung eines Eintrags ließ sich als Name eintragen; alte Links liefen im Kreis oder führten zum falschen Eintrag | niedrig | V2 | behoben vor 0.9.0, `library.test.ts` |
| P4 | Ein neuer Name beim Hochladen einer Fassung fehlte im Protokoll | niedrig | V16 | behoben vor 0.9.0, `library.test.ts` |
| P5 | Ein Inhalt konnte mit vielen Meldungen seinen eigenen Tab einfrieren | niedrig | V15 | behoben vor 0.9.0: höchstens fünf je Sekunde, `place.test.ts` |

Ohne Fund geprüft: Entwürfe und Unbekanntes geben dieselbe Antwort; Weiterleitungen nach außen und eingeschleuste Zeilenumbrüche; Dateinamen, Personen und Vorschau-Kennungen in den Daten der Seite; Trennung der drei Adressen; neues Feld ohne Anmeldung, von fremder Seite und mit HTML oder Steuerzeichen; Ausbruch aus dem Rahmen, Cookies, Speicher, neue Fenster; Länge, Zwischenspeicher und Teilabrufe der Auslieferung; viele gleiche Titel.

Nicht geprüft: Zurückgezogenes und Papierkorb über Namen am laufenden System (nur Tests und Code), Firefox und Safari, echte Handys, echter Proxy.

## Nachprüfung 0.8.0

Berührt: neuer Abruf fremder Seiten durch den Server, Auslesen von Titel und Beschreibung, Upload-Prüfung, Formulare der Verwaltung, Paketdateien. Geprüft am 23.12.2026 von einem unabhängigen Prüfer gegen eine laufende Instanz, im Browser und gegen einen eigenen Testserver, nur lokal.

| # | Fund (vor der Veröffentlichung) | Schwere | Bezug | Stand |
|---|---|---|---|---|
| P1 | Eine fremde Seite, die auf ein anderes Protokoll wechseln will, belegte einen der drei Plätze für Abrufe dauerhaft; nach dreien gab es bis zum Neustart keine Vorschläge bei Links mehr | mittel | V15 | behoben vor 0.8.0, `fetch-page.test.ts` |
| P2 | Vorschläge für bis zu 50 mögliche Startseiten verlängerten die Prüfung präparierter Uploads um mehrere Sekunden | niedrig | V15 | behoben vor 0.8.0: höchstens etwa eine halbe Sekunde |
| P3 | Die Meldung beim Abruf verrät Verwaltenden, ob ein interner Name vergeben ist | Info | V16 | bewusst so, siehe oben |

Ohne Fund geprüft: Schreibweisen von IPv4 und IPv6, gemischte und wechselnde DNS-Antworten, Weiterleitungen auf interne Ziele, andere Ports und Protokolle, endlose, tröpfelnde und stumme Antworten, Komprimierung, fremdes Zertifikat, Proxy-Variablen; Abruf ohne Namen, von fremder Seite und über die anderen Adressen; präparierte Seiten gegen die Leser; HTML in Vorschlägen; späte und vertauschte Antworten; Einschleusen ins Log.

Nicht geprüft: echte Seiten im Internet, echte IPv6-Verbindungen, Firewall und Container im Betrieb, Firefox und Safari.

## Nachprüfung 0.7.1

Berührt: Paketdateien und `.env.example`, nur die Version. Geändert ist die Klickfläche der Liste. Geprüft am 23.12.2026 von einem unabhängigen Prüfer im Browser bei vier Breiten, nur lokal. Keine Sicherheitsfunde.

Ohne Fund geprüft: Klickziele über die ganze Fläche, auch mit Suchtreffern, langen Texten und unter dem fixierten Kopf; angezeigtes gegen wirkliches Ziel; neuer Tab ohne Zugriff zurück und ohne Herkunft; HTML in Titel, Beschreibung und Linkadresse; Tastatur und Fokus.

Nicht geprüft: Firefox und Safari, echte Handys, Screenreader.

## Nachprüfung 0.7.0

Berührt: Speichern und Lesen der Eigenschaften, Suche und Reihenfolge (`src/lib/server/`), Formulare der Verwaltung, Paketdateien und `.env.example` (nur die Version). Geprüft am 23.12.2026 von einem unabhängigen Prüfer gegen eine laufende Instanz und im Browser, nur lokal. Keine Funde der Stufe hoch oder mittel, keine neuen durch diese Änderung.

Ohne Fund geprüft: HTML in Suche, Titel, Beschreibung, Emoji und Linkadresse, auch in Attributen; Klassennamen aus Daten; Umschalter der Reihenfolge als Weg nach außen; doppelte, überlange und unbekannte Parameter, auch Adressen mit den früheren Filtern; zusätzliche Formularfelder; SQL-Injection; Entwürfe, Papierkorb und Namen in Seite und Daten; Trennung der drei Adressen; Schreiben ohne Anmeldung und von fremder Herkunft; Header; Datenbank mit früher gewählten Farben, vor und zurück.

Nicht geprüft: echter Proxy, Firefox und Safari, echte Handys.

## Nachprüfung 0.6.0

Berührt: Verwaltung (neue Route `/verwaltung/link`), Portal, Suche, Datenbank, Paketdateien. Geprüft am 23.12.2026 von einem unabhängigen Prüfer gegen eine laufende Instanz und im Browser, nur lokal. Keine Funde der Stufe hoch oder mittel. Hinweise sind umgesetzt und mit Tests abgesichert; ihre Beschreibung folgt nach dem Ausrollen.

Ohne Fund geprüft: Umgehen der Adressprüfung (über eine Million Schreibweisen), HTML in Adresse, Titel und Beschreibung, angezeigtes gegen wirkliches Ziel, Weitergabe der Herkunft, Entwürfe und Papierkorb, Abruf durch den Server, Verwechslung von Link und Datei, fremde Herkunft und fehlende Anmeldung, Sicherung und Datenbank-Update.

Nicht geprüft: echter Proxy, Firefox und Safari, echte Handys.

## Nachprüfung 0.5.0

Berührt: Sicherung (neu), Suche, Hooks, Server, Container, Compose, Paketdateien. Geprüft am 23.12.2026 von einem unabhängigen Prüfer: Angriffe auf den Sicherungsdienst und Vollprüfung nach ASVS 5.0 Level 2, nur lokal. Behebbare Funde sind behoben und mit Tests abgesichert; ihre Beschreibung folgt nach dem Ausrollen.

Ohne Fund geprüft: Format und Schlüssel der Sicherung, veränderte und präparierte Sicherungsdateien, Dateirechte, Geheimnisse in Logs, Trennung der Adressen, Einschleusen von HTML und SQL, präparierte Uploads, Ausbruch aus der Sandbox, langsame Verbindungen, Workflows und Dockerfile.

Nicht geprüft: echter Proxy und TLS, echter Stromausfall, Netzlaufwerk als Ziel, Firefox und Safari.

- **Große Markdown-Uploads** können die App für bis zu drei Sekunden ausbremsen. Das können nur Verwaltende auslösen.
- **Eigene Seiten in Browsern ohne `Connection-Allowlist`:** Ein Skript in einem Inhalt kann die Seite dort auf eine fremde Adresse umleiten und mitgeben, was in dieser Seite eingegeben wurde.

## Nachprüfung 0.4.0

Berührt: Suche, Auslesen der Inhalte, Leseseite, Datenbank, Paketdateien. Geprüft am 23.12.2026 von einem unabhängigen Prüfer gegen eine laufende Instanz und im Browser, nur lokal. Behebbare Funde sind behoben und mit Tests abgesichert; ihre Beschreibung folgt nach dem Ausrollen.

Ohne Fund geprüft: SQL-Injection über die Suche; HTML in Suchwörtern, Textstellen, Überschriften und Sprungmarken; Entwürfe, Zurückgezogenes, Papierkorb und ältere Fassungen über Treffer, Trefferzahl, Vorschläge und Antwortzeit; Sprünge nach außen oder in fremde Inhalte; Trennung der drei Adressen; präparierte ZIP-Dateien; fehlerhafte Parameter.

Nicht geprüft: Verhalten hinter dem echten Proxy, HTTPS, automatisches Löschen im Zeitsprung, Dauerlast.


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
