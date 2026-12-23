#!/usr/bin/env bash
# Startet die Anwendung für die Browser-Tests mit der echten docker-compose.yml.
#   bash e2e/start.sh        starten (http://portal.localhost:3999)
#   bash e2e/start.sh logs   Logs der Anwendung
#   bash e2e/start.sh stop   stoppen
set -euo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_PROJECT_NAME=extremdeer-e2e
ENV=.env.e2e
# Dieselbe Anwendung noch einmal, mit einer einzigen Adresse für alles (eine-adresse.spec.ts)
EINE=.env.e2e-eine
eine() { docker compose -p extremdeer-e2e-eine -f docker-compose.yml -f docker-compose.build.yml --env-file "$EINE" "$@"; }
dc() { docker compose -f docker-compose.yml -f docker-compose.build.yml --env-file "$ENV" "$@"; }

case "${1:-start}" in
logs)
	dc logs --no-color --tail=200 app
	eine logs --no-color --tail=200 app
	exit 0
	;;
stop)
	dc down -v --remove-orphans >/dev/null 2>&1 || true
	eine down -v --remove-orphans >/dev/null 2>&1 || true
	rm -f "$ENV" "$EINE"
	exit 0
	;;
esac

cat >"$ENV" <<ENVDATEI
EXTREMDEER_VERSION=lokal
PORTAL_ORIGIN=http://portal.localhost:3999
ADMIN_ORIGIN=http://verwaltung.localhost:3999
CONTENT_ORIGIN=http://inhalte.localhost:3999
IDENTITY_HEADER=X-Example-User
APP_BIND=127.0.0.1
APP_PORT=3999
ENVDATEI
cat >"$EINE" <<ENVDATEI
EXTREMDEER_VERSION=lokal
PORTAL_ORIGIN=http://deer.localhost:3997
IDENTITY_HEADER=X-Example-User
APP_BIND=127.0.0.1
APP_PORT=3997
ENVDATEI
dc build --quiet app
dc up -d --wait --wait-timeout 120 app
eine up -d --wait --wait-timeout 120 app
echo "== bereit: http://portal.localhost:3999, mit einer Adresse: http://deer.localhost:3997"
