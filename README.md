# extremdeer

Portal für HTML-Handbücher, kleine HTML/JavaScript-Werkzeuge und Markdown-Dokus. Inhalte werden über eine Verwaltung hochgeladen, geordnet und heruntergeladen. Lesen dürfen alle im internen Netz, die Verwaltung liegt hinter einer Anmeldung am VPN-Proxy.

Stand: Version 0.4.0 – Verwaltung, Liste, Lesen und Suche sind fertig (Etappe 4). Sicherung und Betriebsanleitung folgen, siehe [docs/spec.md](docs/spec.md).

## Aufbau

Ein Container, drei Adressen:

| Adresse (Beispiel) | Aufgabe |
|---|---|
| `portal.example.com` | Liste, Suche, Lesen |
| `verwaltung.example.com` | Inhalte verwalten, nur mit Anmeldung am Proxy |
| `inhalte.example.com` | hochgeladene Dateien, abgeschottet in einer Sandbox |

Technik: SvelteKit 3, TypeScript, Node.js 26 mit eingebautem SQLite, Docker. Daten liegen in einem Volume.

## Betrieb

Fertige Images: `ghcr.io/extrempro/extremdeer:<Version>`. Anleitung: [docs/inbetriebnahme.md](docs/inbetriebnahme.md).

```bash
cp .env.example .env   # Adressen eintragen
docker compose up -d
```

## Entwicklung

```bash
npm ci
PORTAL_ORIGIN=http://portal.localhost:5173 \
ADMIN_ORIGIN=http://verwaltung.localhost:5173 \
CONTENT_ORIGIN=http://inhalte.localhost:5173 npm run dev
```

| Befehl | Zweck |
|---|---|
| `npm run check` / `npm run lint` | Typen, Lint |
| `npm test` | Unit-Tests |
| `npm run e2e` | Browser-Tests gegen das gebaute Image (Docker) |

## Versionen

Die Version steht in `package.json` und wird beim Bau ins Image übernommen. Nach dem Merge auf `main` baut `release.yml` das Image, prüft es und legt Tag und Release an. Änderungen: [CHANGELOG.md](CHANGELOG.md).

Lizenz: [MIT](LICENSE) · Mitarbeit: [CONTRIBUTING.md](CONTRIBUTING.md) · Sicherheit: [SECURITY.md](SECURITY.md)
