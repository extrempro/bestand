#!/usr/bin/env bash
# Rauchtest der Container mit der echten docker-compose.yml (CI, Job „docker“):
# Image bauen, starten, healthy; Port nur auf APP_BIND; kein root; Dateisystem
# schreibgeschützt; Sicherheits-Header; Worker läuft; Migrationen und App-Rolle da.
set -euo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_PROJECT_NAME=bestand-ci
ENV=.env.ci
mkdir -p .ci-secrets
: >.ci-secrets/entra-cert.pem
cat >"$ENV" <<ENVDATEI
POSTGRES_ADMIN_PASSWORD=ci-admin-$(openssl rand -hex 12)
DB_PASSWORD=ci-$(openssl rand -hex 12)
APP_DATABASE_PASSWORD=ci-app-$(openssl rand -hex 12)
ENCRYPTION_KEY=$(openssl rand -base64 32)
ORIGIN=http://localhost:3998
APP_BIND=127.0.0.1
APP_PORT=3998
ENTRA_CERT_FILE=./.ci-secrets/entra-cert.pem
NOTFALL_HOST_DIR=./.ci-notfall
ENVDATEI
# Verzeichnis für den Notfall-Export gehört wie im Betrieb dem Benutzer 1000 (node)
mkdir -p .ci-notfall
sudo -n chown 1000:1000 .ci-notfall || { echo "::error::Notfall-Verzeichnis braucht sudo (chown 1000)"; exit 1; }
dc() { docker compose -f docker-compose.yml -f docker-compose.build.yml --env-file "$ENV" "$@"; }
aufraeumen() {
	dc down -v --remove-orphans >/dev/null 2>&1 || true
	rm -rf "$ENV" .ci-secrets
	sudo -n rm -rf .ci-notfall 2>/dev/null || rm -rf .ci-notfall || true
}
trap aufraeumen EXIT

fehler() { echo "::error::$1"; dc logs --no-color --tail=100 app worker db || true; exit 1; }

dc config --quiet || fehler "docker-compose.yml ungültig"
bash scripts/images-holen.sh
dc build --quiet app
dc up -d --wait --wait-timeout 180 db app worker || fehler "Container nicht healthy"

curl -fsS http://127.0.0.1:3998/health | grep -q '"ok":true' || fehler "Healthcheck"
ss -ltn | grep -q '127.0.0.1:3998' || fehler "Port nicht auf 127.0.0.1"
ss -ltn | grep -qE '0\.0\.0\.0:3998|\[::\]:3998' && fehler "Port auf allen Adressen offen"

[ "$(dc exec -T app id -u)" != "0" ] || fehler "App läuft als root"
[ "$(dc exec -T worker id -u)" != "0" ] || fehler "Worker läuft als root"
dc exec -T app sh -c 'touch /app/x 2>/dev/null' && fehler "Dateisystem der App beschreibbar"
dc exec -T app sh -c 'command -v npm' >/dev/null && fehler "npm im Image"

kopf=$(curl -sS -o /dev/null -D - http://127.0.0.1:3998/anmelden)
for h in content-security-policy x-content-type-options x-frame-options strict-transport-security permissions-policy; do
	printf '%s' "$kopf" | grep -qi "^$h:" || fehler "Header $h fehlt"
done
status=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3998/verwaltung)
[ "$status" = "303" ] || fehler "Ohne Anmeldung keine Weiterleitung ($status)"

# Worker läuft weiter (stürzt nicht nach dem Start ab)
sleep 5
[ "$(docker inspect -f '{{.State.Running}}' "$(dc ps -q worker)")" = "true" ] || fehler "Worker läuft nicht"
dc logs worker | grep -q 'Worker bereit' || fehler "Worker nicht bereit"

# Notfall-Export läuft beim Start einmal und legt den Ordner des Tages an
for _ in $(seq 1 30); do
	dc logs worker | grep -q 'Notfall-Export:' && break
	sleep 1
done
dc logs worker | grep -q 'Notfall-Export: {' || fehler "Notfall-Export nicht gelaufen"
dc exec -T worker sh -c 'ls /data/notfall/*/.fertig' >/dev/null || fehler "Notfall-Export nicht abgeschlossen"
dc exec -T app sh -c 'test -e /data/notfall' && fehler "App sieht das Notfall-Verzeichnis"

# Notfall-Skript läuft im Image (ohne Build, direkt aus TypeScript)
# Ohne Argumente zeigt es die Hilfe und endet mit Code 2 – darum Ausgabe getrennt prüfen
hilfe=$(dc exec -T app node scripts/notfall-admin.ts 2>&1 || true)
printf '%s' "$hilfe" | grep -q 'Aufruf' || fehler "Notfall-Skript läuft nicht"

# App-Rolle existiert und darf sich anmelden, ist aber kein Superuser
dc exec -T db psql -U postgres -d bestand -tAc "select rolsuper, rolbypassrls, rolcanlogin from pg_roles where rolname = 'bestand_app'" | grep -qx 'f|f|t' \
	|| fehler "App-Rolle fehlt oder hat zu viele Rechte"
# Besitzer, mit dem die Anwendung arbeitet: kein Superuser, umgeht keine RLS
dc exec -T db psql -U postgres -d bestand -tAc "select rolsuper, rolbypassrls from pg_roles where rolname = 'bestand'" | grep -qx 'f|f' \
	|| fehler "Besitzer-Rolle der Anwendung hat zu viele Rechte"

echo "Container-Rauchtest bestanden."
