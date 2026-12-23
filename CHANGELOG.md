# Änderungen

Format nach [Keep a Changelog](https://keepachangelog.com/de/), Versionen nach [SemVer](https://semver.org/lang/de/).

## Unveröffentlicht

## [0.1.1] – 2026-12-23

### Geändert

- Inhalte laufen strenger abgeschottet: keine neuen Fenster und keine Links auf fremde Seiten
- Prüfseite zeigt Werte nur noch bei bekannten Kopffeldern und nimmt den Anmeldenamen nur an, wenn er eindeutig ist
- Eigener kleiner Server vor der App: Schutz-Kopffelder und Adressprüfung gelten für jede Antwort
- Das Release veröffentlicht genau das geprüfte Image

## [0.1.0] – 2026-12-22

### Neu

- Grundgerüst mit drei getrennten Adressen: Portal, Verwaltung und Inhalte
- Prüfseite in der Verwaltung: zeigt, welchen Anmeldenamen der Proxy mitschickt und ob Inhalte abgeschottet laufen
- Version in der Fußzeile, führt zu den Neuigkeiten
- Workflows für Tests, Sicherheitsprüfungen, Container-Bau und Release
