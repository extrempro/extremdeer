#!/usr/bin/env bash
# Rauchtest des Containers mit der echten docker-compose.yml (CI, Job „docker“):
# Image bauen, starten, healthy; Port nur auf APP_BIND; kein root; Dateisystem
# schreibgeschützt; drei Adressen getrennt, eine für alles; Version stimmt.
set -euo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_PROJECT_NAME=extremdeer-ci
ENV=.env.ci
cat >"$ENV" <<ENVDATEI
EXTREMDEER_VERSION=lokal
PORTAL_ORIGIN=http://portal.localhost:3998
ADMIN_ORIGIN=http://verwaltung.localhost:3998
CONTENT_ORIGIN=http://inhalte.localhost:3998
APP_BIND=127.0.0.1
APP_PORT=3998
BACKUP_PASSWORT=nur-ein-testpasswort
ENVDATEI
dc() { docker compose -f docker-compose.yml -f docker-compose.build.yml --env-file "$ENV" "$@"; }
aufraeumen() { dc down -v --remove-orphans >/dev/null 2>&1 || true; rm -f "$ENV"; }
trap aufraeumen EXIT
fehler() { echo "::error::$1"; dc logs --no-color --tail=100 app || true; exit 1; }

dc config --quiet || fehler "docker-compose.yml ungültig"
dc build --quiet app
dc up -d --wait --wait-timeout 120 app || fehler "Container nicht healthy"

version=$(sed -n 's/^\t"version": "\(.*\)",$/\1/p' package.json)
curl -fsS http://127.0.0.1:3998/health | grep -qF "\"version\":\"$version\"" || fehler "Version $version läuft nicht"
ss -ltn | grep -q '127.0.0.1:3998' || fehler "Port nicht auf 127.0.0.1"
ss -ltn | grep -qE '0\.0\.0\.0:3998|\[::\]:3998' && fehler "Port auf allen Adressen offen"
[ "$(dc exec -T app id -u)" != "0" ] || fehler "App läuft als root"
dc exec -T app sh -c 'touch /app/x 2>/dev/null' && fehler "Dateisystem der App beschreibbar"
dc exec -T app sh -c 'command -v npm' >/dev/null && fehler "npm im Image"

status() { curl -s -o /dev/null -w '%{http_code}' -H "Host: $1.localhost:3998" "http://127.0.0.1:3998$2"; }
erwartet() {
	local ist
	ist=$(status "$1" "$2")
	[ "$ist" = "$3" ] || fehler "$1$2 antwortet mit $ist statt $3"
}
erwartet portal / 200
erwartet portal /verwaltung 404
erwartet portal /probe 404
# Ohne Anmeldenamen führt die Verwaltung nur zur Prüfseite
erwartet verwaltung /verwaltung 303
erwartet verwaltung /verwaltung/pruefung 200
erwartet verwaltung /probe 404
erwartet inhalte /probe 200
erwartet inhalte /verwaltung 404
erwartet fremd / 421
erwartet fremd /logo.svg 421
erwartet portal /logo.svg 200
kopf() { curl -s -D - -o /dev/null -H "Host: $1.localhost:3998" "http://127.0.0.1:3998$2"; }
for seite in "portal /logo.svg" "portal /neuigkeiten/" "verwaltung /health" "inhalte /logo.svg"; do
	# shellcheck disable=SC2086 # zwei Angaben
	kopf $seite | grep -qi '^x-content-type-options: nosniff' || fehler "Schutz-Kopffelder fehlen: $seite"
done
kopf inhalte /logo.svg | grep -qi '^content-security-policy: sandbox' || fehler "Inhalte-Adresse ohne Sandbox"

# Eine Adresse für alles: Jede Antwort für Inhalte trägt die Sandbox, keine andere
sed -i '/^ADMIN_ORIGIN=/d;/^CONTENT_ORIGIN=/d' "$ENV"
dc up -d --wait --wait-timeout 120 app || fehler "Startet nicht mit einer Adresse"
erwartet portal / 200
erwartet portal /verwaltung 303
erwartet portal /probe 200
erwartet verwaltung /verwaltung 421
for seite in /probe /probe/probe.js /i/fehlt/; do
	kopf portal "$seite" | grep -qi '^content-security-policy: sandbox' || fehler "Ohne Sandbox: $seite"
done
for seite in / /verwaltung/pruefung /logo.svg; do
	kopf portal "$seite" | grep -qi '^content-security-policy: sandbox' && fehler "Mit Sandbox: $seite"
done

# Daten überstehen einen neuen Container
dc exec -T app sh -c 'test -w /data && test -f /data/extremdeer.db' || fehler "Datenablage fehlt"
dc exec -T app sh -c 'touch /data/bleibt'
dc up -d --force-recreate --wait --wait-timeout 120 app || fehler "Neustart gescheitert"
dc exec -T app sh -c 'test -f /data/bleibt' || fehler "Daten nach Neustart weg"

# Ohne Volume nennt die App den Grund
ohne=$(timeout 60 docker run --rm --read-only --env-file "$ENV" ghcr.io/extrempro/extremdeer:lokal 2>&1 || true)
grep -q 'ist nicht beschreibbar. Fehlt das Volume' <<<"$ohne" || fehler "Meldung zum fehlenden Volume fehlt: $ohne"

# Sicherung: Stand A sichern, verändern, zurückholen – mit der echten Compose-Datei
ordner() { dc exec -T app node -e "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync('/data/extremdeer.db');$1"; }
ordner "d.exec(\"INSERT INTO folder (name) VALUES ('Vorher')\")"
dc run --rm -T sicherung node backup.ts jetzt || fehler "Sicherung gescheitert"
dc run --rm -T sicherung node backup.ts pruefen || fehler "Sicherung nicht lesbar"
stand=$(dc run --rm -T sicherung node backup.ts liste | head -1)
ordner "d.exec(\"DELETE FROM folder; INSERT INTO folder (name) VALUES ('Nachher')\")"
dc run --rm -T sicherung node backup.ts zurueck "$stand" && fehler "Wiederherstellen bei laufender App"
dc stop app >/dev/null
dc run --rm -T -e BACKUP_PASSWORT=ein-falsches-passwort sicherung node backup.ts zurueck "$stand" && fehler "Falsches Passwort angenommen"
dc run --rm -T sicherung node backup.ts zurueck "$stand" || fehler "Wiederherstellen gescheitert"
dc up -d --wait --wait-timeout 120 app || fehler "App startet nach dem Wiederherstellen nicht"
ordner "const n=d.prepare('SELECT name FROM folder').all().map(r=>r.name).join();if(n!=='Vorher'){console.error(n);process.exit(1)}" || fehler "Falscher Stand nach dem Wiederherstellen"
[ "$(dc run --rm -T sicherung id -u)" != "0" ] || fehler "Sicherung läuft als root"

# Ohne die drei Adressen darf die App nicht starten
if timeout 20 docker run --rm ghcr.io/extrempro/extremdeer:lokal >/dev/null 2>&1; then
	fehler "App startet ohne Adressen"
fi
echo "Container-Rauchtest bestanden."
