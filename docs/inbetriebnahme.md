# Inbetriebnahme

## Voraussetzungen

- Server mit Docker und Compose
- Reverse Proxy des VPN mit TLS
- ein Hostname, z. B. `portal.example.com` (oder drei, siehe „Getrennte Adressen“)

## 1. Container starten

1. `docker-compose.yml` übernehmen (oder per Git-Sync einbinden) und die Werte aus `.env.example` setzen.
2. `APP_BIND` auf die Adresse setzen, über die der Proxy zugreift. **Nie `0.0.0.0`:** Wer die App am Proxy vorbei erreicht, kann einen Anmeldenamen vortäuschen.
3. `docker compose up -d`, dann `docker compose ps`: Der Dienst muss „healthy“ sein.

4. Für Vorschläge bei Links braucht der Dienst `app` ausgehend DNS und Port 443 ins Internet. In der Firewall nur das erlauben und **eigene Netze sperren**, auch solche mit öffentlichen Adressen. Ohne diese Freigabe läuft alles andere, nur der Vorschlag bleibt leer. Ein Internet-Proxy wird nicht unterstützt.

Startet er nicht, nennt `docker compose logs app` die fehlende oder falsche Adresse.

## 2. Proxy einrichten

Den Hostnamen auf den Container leiten, Port 3000, erreichbar nur im internen Netz. Der Proxy schickt den Namen der angemeldeten Person im Kopffeld mit.

| Adresse | Aufgabe |
|---|---|
| `/` | Portal |
| `/verwaltung` | Verwaltung, nur mit erkanntem Namen |
| `/i/…` | hochgeladene Inhalte |

- **Wer die Adresse öffnen darf und einen Namen mitbringt, darf auch verwalten.** Sollen manche nur lesen, braucht es getrennte Adressen.
- Nur diesen Hostnamen anlegen, keine Auffangregel für unbekannte.
- Andere Container auf demselben Docker-Netz erreichen die App am Proxy vorbei. Deshalb nur den Proxy ins selbe Netz nehmen.
- Der Proxy muss den Hostnamen (`Host`) unverändert weitergeben. Sonst antwortet die App mit 421.
- Der Proxy darf keine Kopffelder der App entfernen oder ersetzen.
- Erkennt der Proxy die Person an einem Cookie statt am Netzzugang, können Bilder, Skripte und Schriften in Inhalten fehlen: Die Sandbox bekommt keine Cookies. Die Prüfseite zeigt es unter „Abschottung“, dann getrennte Adressen nehmen.

### Getrennte Adressen

Strenger und nötig, wenn nicht alle verwalten dürfen, die lesen: `ADMIN_ORIGIN` und `CONTENT_ORIGIN` mit eigenen Hostnamen eintragen, zum Beispiel `https://verwaltung.example.com` und `https://inhalte.example.com`. Alle drei leiten auf denselben Container.

| Adresse | Zugang |
|---|---|
| Portal | internes Netz |
| Verwaltung | internes Netz **und** Anmeldung (SSO) |
| Inhalte | wie das Portal, **ohne** eigene Anmeldung; eine Anmeldeseite davor würde eingebettete Inhalte blockieren |

### Von drei Adressen auf eine umstellen

1. Am Proxy sicherstellen, dass der Name auch auf der Portal-Adresse im Kopffeld ankommt, und dass dort nur Personen Zugang haben, die verwalten dürfen.
2. In der `.env` `ADMIN_ORIGIN=` und `CONTENT_ORIGIN=` leeren, `IDENTITY_HEADER` bleibt. Dann `docker compose up -d`. Eine eigene `docker-compose.yml` vorher mit der aus dem Repo abgleichen.
3. `/verwaltung/pruefung` auf der Portal-Adresse öffnen: Oben muss „Erkannt“ stehen, unter „Abschottung“ dürfen nur Zeilen mit „gut“ stehen.
4. Erst dann die beiden anderen Hostnamen am Proxy entfernen. Links auf das Portal gelten weiter, Lesezeichen auf die alte Verwaltung nicht.

Zurück geht es, indem beide wieder eingetragen werden.

## 3. Anmeldung prüfen

1. `/verwaltung` öffnen und anmelden. Ohne erkannten Namen erscheint die Prüfseite, sonst führt der Link unten rechts dorthin.
2. Unter „Was der Proxy mitschickt“ das Feld mit deinem Anmeldenamen suchen und seinen **Namen** als `IDENTITY_HEADER` eintragen. Container neu starten: Oben steht jetzt „Erkannt“.
   Steht dort „Nicht eindeutig“, hängt der Proxy das Feld an, statt es zu ersetzen. Das muss am Proxy geändert werden.
3. Steht dein Name in keinem Feld, reicht der Proxy ihn nicht weiter. Dann bekommt die Verwaltung in Etappe 2 eine eigene Anmeldung beim Identitätsanbieter.
4. Unter „Abschottung der Inhalte“ müssen alle neun Zeilen „gut“ zeigen. Steht bei WebRTC „FEHLER“, unterstützt der Browser die Sperre nicht (siehe [sicherheit.md](sicherheit.md)). Aktuelles Chrome unterstützt sie.

Gegenprobe: Ein selbst mitgeschicktes Feld darf nicht durchkommen. Mit angemeldetem Browser in den Entwicklerwerkzeugen auf der Prüfseite:

```js
(await (await fetch('/verwaltung/pruefung', { headers: { 'X-Example-User': 'falsch' } })).text()).includes('falsch')
```

`X-Example-User` durch dein Kopffeld ersetzen. Das Ergebnis muss `false` sein.

## 4. Sicherung einrichten

Der Dienst `sicherung` sichert jede Nacht Datenbank und Dateien, ohne die App anzuhalten. Jede Sicherung ist verschlüsselt und wird sofort vollständig zurückgelesen. Aufgehoben werden 7 Tage und je eine der 4 Wochen davor.

1. Passwort erzeugen (`openssl rand -base64 24`) und als `BACKUP_PASSWORT` in die `.env` eintragen.
2. **Das Passwort zusätzlich an einem anderen Ort aufbewahren**, etwa im Passwortmanager. Ohne es ist jede Sicherung wertlos, niemand kann es zurücksetzen.
3. `BACKUP_ORDNER` auf einen Ordner setzen, der **auf einem anderen Gerät** liegt, zum Beispiel eine eingehängte Netzwerkfreigabe. Der Benutzer 1000 muss hineinschreiben dürfen (`chown 1000:1000 <Ordner>`). Ohne Angabe liegen die Sicherungen in einem Volume auf demselben Server: Das hilft bei Bedienfehlern, nicht bei einem Ausfall des Servers.
4. `docker compose up -d`. Die erste Sicherung startet sofort.
5. Auf der Prüfseite muss unter „Sicherung“ **Gut** stehen. Fehlt oder scheitert eine Sicherung, warnt die Verwaltung, und der Dienst gilt als „unhealthy“. Das lässt sich überwachen.

Platz: grob die Größe aller hochgeladenen Dateien mal elf.

Je Tag bleibt nur die neueste Sicherung: Eine von Hand ersetzt die der Nacht. Scheitert eine, versucht es der Dienst nach 15 Minuten wieder.

Wer das Passwort nicht in der `.env` haben will, legt es als Docker-Secret ab und setzt beim Dienst `sicherung` die Variable `BACKUP_PASSWORT_DATEI` auf den Pfad, zum Beispiel `/run/secrets/backup`.

| Befehl | Zweck |
|---|---|
| `docker compose exec sicherung node backup.ts jetzt` | sofort sichern, zum Beispiel vor einem Update |
| `docker compose exec sicherung node backup.ts liste` | vorhandene Sicherungen |
| `docker compose exec sicherung node backup.ts pruefen <Datei>` | eine Sicherung vollständig lesen, ohne etwas zu ändern (ohne Datei: die neueste) |

## Wiederherstellen

```bash
docker compose exec sicherung node backup.ts liste
docker compose stop app
docker compose run --rm sicherung node backup.ts zurueck <Datei>
docker compose start app
```

- Erst wird alles entpackt und geprüft, dann ausgetauscht. Stimmt etwas nicht, bleibt alles, wie es war.
- Bricht der Austausch mittendrin ab (Stromausfall), startet die App nicht und sagt es im Log. Dann denselben Befehl noch einmal ausführen, es geht nichts verloren.
- Der Stand von vorher liegt danach im Volume `daten` unter `vorher-…`. Wenn alles stimmt: `docker compose exec app rm -r /data/vorher-…`. Er enthält auch Inhalte, die inzwischen gelöscht sind.
- Dafür muss im Volume vorübergehend Platz für beide Stände sein.
- Auf einem neuen Server: Container einmal starten, Sicherungen in den Ordner legen, dann wie oben.
- **Einmal im Jahr üben**, am besten auf einem zweiten Rechner. Nur so fällt auf, wenn das Passwort nicht mehr auffindbar ist.

## Updates

Vor einem Update sichern (`docker compose exec sicherung node backup.ts jetzt`; bis 0.4.0 das Volume von Hand kopieren). Eine ältere Version startet nicht mit einer neueren Datenbank.

`EXTREMDEER_VERSION` auf die neue Version setzen und `docker compose up -d` (oder Git-Sync). Unten rechts auf der Seite steht, welche Version läuft. Zurück geht es genauso, solange sich die Datenbank nicht geändert hat. **0.3.0, 0.4.0, 0.6.0 und 0.9.0 ändern sie:** Zurück geht es dann nur mit der Sicherung von vorher.

Statt einer Nummer geht auch `EXTREMDEER_VERSION=latest`, dann mit `docker compose pull && docker compose up -d`. Empfohlen ist die feste Nummer: Mit `latest` kann ein Update unbemerkt vor der Sicherung kommen.

Herkunft eines Images prüfen:

```bash
gh attestation verify oci://ghcr.io/extrempro/extremdeer:<Version> --owner extrempro
```

## Störungen

| Anzeige | Ursache |
|---|---|
| „Diese Adresse gehört nicht zu dieser Anwendung.“ (421) | Proxy gibt den Hostnamen nicht weiter, oder die Adresse in `.env` stimmt nicht |
| Beispielseite bleibt leer oder „Eigene Dateien werden geladen“ fehlt | Inhalte nicht erreichbar, oder davor hängt eine Anmeldung |
| Hochladen bricht ab | Der Proxy begrenzt die Größe oder Dauer einer Anfrage. Er muss 100 MB durchlassen |
| „Es gibt noch keine Sicherung“ | `BACKUP_PASSWORT` fehlt, oder der Dienst `sicherung` läuft nicht: `docker compose logs sicherung` |
| „Der Ordner für die Sicherung ist nicht beschreibbar“ | Benutzer 1000 darf in `BACKUP_ORDNER` nicht schreiben, oder der Ordner ist nicht eingehängt |
| „Eine Wiederherstellung wurde mittendrin abgebrochen“ | `zurueck` noch einmal ausführen, siehe Wiederherstellen |
| „Die Datenbank fehlt, aber es gibt hochgeladene Dateien“ | Sicherung einspielen. Die App beginnt absichtlich nicht leer |
| „Gerade suchen sehr viele“ | Die Suche ist überlastet, kurz warten |
| Container startet immer wieder neu | Adresse fehlt oder ist doppelt, oder nur eine von `ADMIN_ORIGIN` und `CONTENT_ORIGIN` ist gesetzt, siehe Logs |
| „Die Datenablage … ist nicht beschreibbar“ im Log | Das Volume `daten:/data` fehlt in der `docker-compose.yml`, ist schreibgeschützt eingebunden oder gehört nicht dem Benutzer 1000 |
