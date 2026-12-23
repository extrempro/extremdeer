# extremdeer

Portal für HTML-Handbücher, kleine HTML/JavaScript-Werkzeuge und Markdown-Dokus. Inhalte werden über eine Verwaltung hochgeladen, geordnet und heruntergeladen. Lesen dürfen alle im internen Netz, die Verwaltung liegt hinter einer Anmeldung am VPN-Proxy.

Stand: Version 0.10.0 – Verwaltung, Liste, Lesen, Suche und Sicherung sind fertig (alle fünf Etappen), siehe [docs/spec.md](docs/spec.md).

## Aufbau

Ein Container, eine Adresse:

| Adresse (Beispiel) | Aufgabe |
|---|---|
| `portal.example.com/` | Liste, Suche, Lesen |
| `portal.example.com/verwaltung` | Inhalte verwalten, nur mit Namen vom Proxy |
| `portal.example.com/i/…` | hochgeladene Dateien, abgeschottet in einer Sandbox |

Wer strenger trennen will, gibt Verwaltung und Inhalten eigene Hostnamen, siehe [docs/inbetriebnahme.md](docs/inbetriebnahme.md).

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
PORTAL_ORIGIN=http://portal.localhost:5173 npm run dev
```

| Befehl | Zweck |
|---|---|
| `npm run check` / `npm run lint` | Typen, Lint |
| `npm test` | Unit-Tests |
| `npm run e2e` | Browser-Tests gegen das gebaute Image (Docker) |

## Versionen

Die Version steht in `package.json` und wird beim Bau ins Image übernommen. Nach dem Merge auf `main` baut `release.yml` das Image, prüft es und legt Tag und Release an. Änderungen: [CHANGELOG.md](CHANGELOG.md).

Lizenz: [MIT](LICENSE) · Mitarbeit: [CONTRIBUTING.md](CONTRIBUTING.md) · Sicherheit: [SECURITY.md](SECURITY.md)
