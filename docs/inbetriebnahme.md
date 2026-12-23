# Inbetriebnahme

## Voraussetzungen

- Server mit Docker und Compose
- Reverse Proxy des VPN mit TLS
- drei Hostnamen, z. B. `portal.example.com`, `verwaltung.example.com`, `inhalte.example.com`

## 1. Container starten

1. `docker-compose.yml` übernehmen (oder per Git-Sync einbinden) und die Werte aus `.env.example` setzen.
2. `APP_BIND` auf die Adresse setzen, über die der Proxy zugreift. **Nie `0.0.0.0`:** Wer die App am Proxy vorbei erreicht, kann einen Anmeldenamen vortäuschen.
3. `docker compose up -d`, dann `docker compose ps`: Der Dienst muss „healthy“ sein.

Startet er nicht, nennt `docker compose logs app` die fehlende oder falsche Adresse.

## 2. Proxy einrichten

| Adresse | Ziel | Zugang |
|---|---|---|
| Portal | Container, Port 3000 | internes Netz |
| Verwaltung | derselbe Container | internes Netz **und** Anmeldung (SSO) |
| Inhalte | derselbe Container | internes Netz, **ohne** eigene Anmeldung |

- Nur diese drei Hostnamen anlegen, keine Auffangregel für unbekannte.
- Andere Container auf demselben Docker-Netz erreichen die App am Proxy vorbei. Deshalb nur den Proxy ins selbe Netz nehmen.
- Der Proxy muss den Hostnamen (`Host`) unverändert weitergeben. Sonst antwortet die App mit 421.
- Die Inhalte-Adresse braucht dieselben Zugangsregeln wie das Portal. Eine Anmeldeseite davor würde eingebettete Inhalte blockieren.

## 3. Anmeldung prüfen

1. Verwaltungs-Adresse öffnen und anmelden. Ohne erkannten Namen erscheint die Prüfseite, sonst führt der Link unten rechts dorthin.
2. Unter „Was der Proxy mitschickt“ das Feld mit deinem Anmeldenamen suchen und seinen **Namen** als `IDENTITY_HEADER` eintragen. Container neu starten: Oben steht jetzt „Erkannt“.
   Steht dort „Nicht eindeutig“, hängt der Proxy das Feld an, statt es zu ersetzen. Das muss am Proxy geändert werden.
3. Steht dein Name in keinem Feld, reicht der Proxy ihn nicht weiter. Dann bekommt die Verwaltung in Etappe 2 eine eigene Anmeldung beim Identitätsanbieter.
4. Unter „Abschottung der Inhalte“ müssen alle neun Zeilen „gut“ zeigen. Steht bei WebRTC „FEHLER“, unterstützt der Browser die Sperre nicht (siehe [sicherheit.md](sicherheit.md)). Aktuelles Chrome unterstützt sie.

Gegenprobe: Ein selbst mitgeschicktes Feld darf nicht durchkommen. Mit angemeldetem Browser in den Entwicklerwerkzeugen auf der Prüfseite:

```js
(await (await fetch('/verwaltung/pruefung', { headers: { 'X-Example-User': 'falsch' } })).text()).includes('falsch')
```

`X-Example-User` durch dein Kopffeld ersetzen. Das Ergebnis muss `false` sein.

## Daten und Sicherung

Alles liegt im Volume `daten`: die Datenbank `extremdeer.db` und die Dateien unter `inhalte/`. Beides gehört zusammen und wird **zusammen** gesichert. Bis Etappe 5 eine eigene Sicherung bringt, so:

```bash
docker compose stop app
docker run --rm -v extremdeer_daten:/data:ro -v "$PWD":/ziel alpine tar czf /ziel/extremdeer-daten.tar.gz -C /data .
docker compose start app
```

Der Name des Volumes hängt vom Projektnamen ab (`docker volume ls`). Wer statt des Volumes einen Ordner einhängt, muss ihn dem Benutzer 1000 geben.

## Updates

Vor einem Update sichern. Eine ältere Version startet nicht mit einer neueren Datenbank.

`EXTREMDEER_VERSION` auf die neue Version setzen und `docker compose up -d` (oder Git-Sync). Unten rechts auf der Seite steht, welche Version läuft. Zurück geht es genauso, solange sich die Datenbank nicht geändert hat. **0.3.0 und 0.4.0 ändern sie:** Zurück geht es dann nur mit der Sicherung von vorher.

Statt einer Nummer geht auch `EXTREMDEER_VERSION=latest`, dann mit `docker compose pull && docker compose up -d`. Empfohlen ist die feste Nummer: Mit `latest` kann ein Update unbemerkt vor der Sicherung kommen.

Herkunft eines Images prüfen:

```bash
gh attestation verify oci://ghcr.io/extrempro/extremdeer:<Version> --owner extrempro
```

## Störungen

| Anzeige | Ursache |
|---|---|
| „Diese Adresse gehört nicht zu dieser Anwendung.“ (421) | Proxy gibt den Hostnamen nicht weiter, oder die Adresse in `.env` stimmt nicht |
| Beispielseite bleibt leer | Inhalte-Adresse nicht erreichbar, oder davor hängt eine Anmeldung |
| Hochladen bricht ab | Der Proxy begrenzt die Größe oder Dauer einer Anfrage. Er muss 100 MB durchlassen |
| Container startet immer wieder neu | Adresse fehlt oder ist doppelt, siehe Logs |
| „Die Datenablage … ist nicht beschreibbar“ im Log | Das Volume `daten:/data` fehlt in der `docker-compose.yml`, ist schreibgeschützt eingebunden oder gehört nicht dem Benutzer 1000 |
