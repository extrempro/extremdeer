# Sicherheit

Ziel: OWASP ASVS 5.0 Level 2. Schutzbedarf: **normal** (keine Zugangsdaten zu anderen Systemen, nicht aus dem Internet erreichbar, kaum Personendaten). Das gilt nur, solange keine vertraulichen Unterlagen eingestellt werden: Jeder im internen Netz kann alles lesen.

Eine vollständige Prüfung nach ASVS folgt in Etappe 5.

## Grundlagen

| Thema | Umsetzung | Nachweis |
|---|---|---|
| Trennung der Adressen | Route gehört zu genau einer Adresse, sonst 404; unbekannter Host 421 | `sites.test.ts`, `start.spec.ts` |
| Hochgeladene Inhalte | eigene Adresse, CSP `sandbox` ohne `allow-same-origin`, keine Verbindungen und Formulare nach außen, Einbetten nur durch Portal und Verwaltung | `headers.test.ts`, `start.spec.ts` |
| Portal und Verwaltung | CSP mit Nonce, keine fremden Quellen, nicht einbettbar, `nosniff` | `vite.config.ts`, `headers.ts` |
| Prüfseite | zeigt nur Kopffelder der eigenen Anfrage; Felder mit Token, Cookie, Schlüssel nur als Länge | `identity.test.ts` |
| Container | nicht root, schreibgeschützt, ohne Rechte, ohne npm, Speicher- und CPU-Grenze | `scripts/ci-container.sh` |
| Lieferkette | Pakete mindestens 7 Tage alt, Actions per Commit, Basis-Image per Digest, Trivy vor dem Veröffentlichen, SBOM, Herkunftsnachweis | `.github/workflows` |

## Voraussetzungen im Betrieb

- Die App vertraut dem Kopffeld mit dem Anmeldenamen. Sie darf deshalb **nur über den Proxy** erreichbar sein, und der Proxy muss ein vom Browser mitgeschicktes gleichnamiges Feld überschreiben oder entfernen.
- Die Verwaltungs-Adresse muss am Proxy eine Anmeldung verlangen.

## Bewusste Entscheidungen

- **Inhalte mit `Cross-Origin-Resource-Policy: cross-origin`:** Seiten in der Sandbox haben keine Herkunft, ihre eigenen Dateien gelten daher als fremd.
- **Inline-Skripte in Inhalten erlaubt:** Fertige Handbücher und Werkzeuge brauchen sie. Schutz bietet die Sandbox, nicht das Verbot.

## Nachprüfung CodeQL-Action 4.39.7 (23.12.2026)

Berührt: `.github/workflows/codeql.yml`. Nur die Version des Prüfwerkzeugs ändert sich, von 4.39.5 auf 4.39.7. Der eingetragene Commit gehört zum offiziellen Tag `v4.39.7`. Rechte und Auslöser des Workflows bleiben gleich. Die neue Version schließt eine Lücke, durch die Zugangsdaten für fremde Registrys und Repositorys sichtbar werden konnten; dieses Repo übergibt keine.

## Nachprüfung 0.1.0 (22.12.2026)

Berührt: alle sicherheitskritischen Pfade (erste Version). Versucht und als Test festgehalten:

- Verwaltung und Inhalte über falsche Adressen, auch kodiert und als Datenabruf (`__data.json`)
- fremder Host, ähnlicher Host, gleicher Host mit anderem Port
- Speicher, Cookies, umgebende Seite und Verbindungen nach außen aus einem Inhalt heraus, eingebettet und als eigene Seite
- Geheimnisse in Kopffeldern auf der Prüfseite

Diese Prüfung hat dieselbe Sitzung gemacht, die den Code geschrieben hat. Eine unabhängige Nachprüfung steht noch aus und gehört vor die Abnahme von Etappe 2, wenn die erste verändernde Funktion dazukommt.
