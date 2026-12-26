#!/usr/bin/env bash
# Holt die fremden Images (Basis-Image aus dem Dockerfile, Datenbank) vor dem Bauen und
# Starten. Kurze Störungen der Registry (z. B. 502) lassen so nicht den ganzen Lauf scheitern.
set -euo pipefail
cd "$(dirname "$0")/.."

mapfile -t images < <({
	sed -n 's/^FROM \([^ ]*\).*/\1/p' Dockerfile
	sed -n 's/^ *image: \(postgres:[^ ]*\)$/\1/p' docker-compose.yml
} | sort -u)
[ "${#images[@]}" -ge 2 ] || { echo "Images in Dockerfile oder docker-compose.yml nicht gefunden"; exit 1; }

for image in "${images[@]}"; do
	for versuch in 1 2 3 4; do
		docker pull --quiet "$image" && break
		[ "$versuch" -lt 4 ] || { echo "::error::$image nicht ladbar"; exit 1; }
		echo "$image: Versuch $versuch fehlgeschlagen, neuer Versuch in $((versuch * 10)) s"
		sleep $((versuch * 10))
	done
done
