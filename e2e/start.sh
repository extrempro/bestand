#!/usr/bin/env bash
# Startet die Anwendung für die Browser-Tests mit der echten docker-compose.yml
# (Image selbst gebaut), spielt die Testdaten aus e2e/seed.sql ein und richtet
# einen Notfallzugang ein (Zugangsdaten nur für den Testlauf in e2e/.notfall.json).
#   bash e2e/start.sh        starten (Adresse: http://localhost:3999)
#   bash e2e/start.sh logs   Logs der Anwendung
#   bash e2e/start.sh stop   stoppen und alle Daten löschen
set -euo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_PROJECT_NAME=bestand-e2e
ENV=.env.e2e
dc() { docker compose -f docker-compose.yml -f docker-compose.build.yml --env-file "$ENV" "$@"; }

case "${1:-start}" in
logs)
	dc logs --no-color --tail=200 app worker db
	exit 0
	;;
stop)
	dc down -v --remove-orphans >/dev/null 2>&1 || true
	rm -rf "$ENV" e2e/.notfall.json e2e/.secrets
	exit 0
	;;
esac

mkdir -p e2e/.secrets
: >e2e/.secrets/entra-cert.pem
cat >"$ENV" <<ENVDATEI
POSTGRES_ADMIN_PASSWORD=e2e-admin-$(openssl rand -hex 12)
DB_PASSWORD=e2e-$(openssl rand -hex 12)
APP_DATABASE_PASSWORD=e2e-app-$(openssl rand -hex 12)
ENCRYPTION_KEY=$(openssl rand -base64 32)
ORIGIN=http://localhost:3999
APP_BIND=127.0.0.1
APP_PORT=3999
ENTRA_CERT_FILE=./e2e/.secrets/entra-cert.pem
ENVDATEI

echo "== Image bauen"
bash scripts/images-holen.sh
dc build --quiet app
echo "== Datenbank, Anwendung und Worker starten"
dc up -d --wait --wait-timeout 180 db app worker
echo "== Testdaten einspielen"
for versuch in $(seq 1 10); do
	dc exec -T db psql -X -q -1 -v ON_ERROR_STOP=1 -U postgres -d bestand <e2e/seed.sql && break
	[ "$versuch" -eq 10 ] && exit 1
	sleep 3
done
echo "== Notfallzugang einrichten"
ausgabe=$(dc exec -T app node scripts/notfall-admin.ts einrichten e2e-notfall notfall@example.com Notfall)
passwort=$(printf '%s\n' "$ausgabe" | sed -n 's/^ *Passwort: *//p')
schluessel=$(printf '%s\n' "$ausgabe" | sed -n 's/.*secret=\([A-Z2-7]*\).*/\1/p')
[ -n "$passwort" ] && [ -n "$schluessel" ] || { echo "Notfallzugang nicht eingerichtet"; exit 1; }
printf '{"kennung":"e2e-notfall","passwort":"%s","schluessel":"%s"}\n' "$passwort" "$schluessel" >e2e/.notfall.json
curl -fsS http://localhost:3999/health >/dev/null
echo "== bereit: http://localhost:3999"
