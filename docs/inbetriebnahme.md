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

- Der Proxy muss den Hostnamen (`Host`) unverändert weitergeben. Sonst antwortet die App mit 421.
- Die Inhalte-Adresse braucht dieselben Zugangsregeln wie das Portal. Eine Anmeldeseite davor würde eingebettete Inhalte blockieren.

## 3. Anmeldung prüfen

1. Verwaltungs-Adresse öffnen und anmelden. Es erscheint die Prüfseite.
2. Unter „Was der Proxy mitschickt“ das Feld mit deinem Anmeldenamen suchen und seinen **Namen** als `IDENTITY_HEADER` eintragen. Container neu starten: Oben steht jetzt „Erkannt“.
3. Steht dein Name in keinem Feld, reicht der Proxy ihn nicht weiter. Dann bekommt die Verwaltung in Etappe 2 eine eigene Anmeldung beim Identitätsanbieter.
4. Unter „Abschottung der Inhalte“ müssen alle sieben Zeilen „gut“ zeigen.

Gegenprobe: Ein selbst mitgeschicktes Feld darf nicht durchkommen. Mit angemeldetem Browser in den Entwicklerwerkzeugen auf der Prüfseite:

```js
(await (await fetch('/verwaltung', { headers: { 'X-Example-User': 'falsch' } })).text()).includes('falsch')
```

`X-Example-User` durch dein Kopffeld ersetzen. Das Ergebnis muss `false` sein.

## Updates

`EXTREMDEER_VERSION` auf die neue Version setzen und `docker compose up -d` (oder Git-Sync). Unten rechts auf der Seite steht, welche Version läuft. Zurück geht es genauso.

Herkunft eines Images prüfen:

```bash
gh attestation verify oci://ghcr.io/extrempro/extremdeer:0.1.0 --owner extrempro
```

## Störungen

| Anzeige | Ursache |
|---|---|
| „Diese Adresse gehört nicht zu dieser Anwendung.“ (421) | Proxy gibt den Hostnamen nicht weiter, oder die Adresse in `.env` stimmt nicht |
| Beispielseite bleibt leer | Inhalte-Adresse nicht erreichbar, oder davor hängt eine Anmeldung |
| Container startet immer wieder neu | Adresse fehlt oder ist doppelt, siehe Logs |
