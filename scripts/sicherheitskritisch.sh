#!/usr/bin/env bash
# Prüft, ob ein Pull Request sicherheitskritische Pfade ändert (Muster in
# .github/sicherheitskritisch.txt) und dann auch docs/sicherheit.md ergänzt.
# Aufruf: scripts/sicherheitskritisch.sh <Basis-Commit>
set -euo pipefail

basis="${1:?Basis-Commit fehlt}"
muster_datei=".github/sicherheitskritisch.txt"

# Ohne Basis-Commit keine Aussage möglich: abbrechen statt durchwinken
git rev-parse --verify -q "$basis^{commit}" >/dev/null ||
	{ echo "::error::Basis-Commit $basis nicht gefunden (fetch-depth 0?)"; exit 1; }

# Muster aus dem Basis-Commit: Ein Pull Request kann seine eigenen Muster nicht
# abschwächen. Gibt es die Datei dort noch nicht, gilt die aus dem Pull Request.
if git cat-file -e "$basis:$muster_datei" 2>/dev/null; then
	liste=$(git show "$basis:$muster_datei")
else
	liste=$(cat "$muster_datei")
fi
mapfile -t muster < <(printf '%s\n' "$liste" | grep -v -e '^[[:space:]]*#' -e '^[[:space:]]*$')
# --no-renames: bei Umbenennungen zählen alter und neuer Pfad. -z und
# core.quotePath=false: Pfade mit Umlauten oder Sonderzeichen unverändert.
liste_geaendert=$(git -c core.quotePath=false diff -z --no-renames --name-only "$basis"...HEAD | tr '\0' '\n')
mapfile -t geaendert < <(printf '%s\n' "$liste_geaendert" | grep -v '^$' || true)

# Symlinks könnten überwachte Pfade auf nicht überwachte umlenken
symlinks=$(git diff --raw --no-renames "$basis"...HEAD | awk '$2 == "120000" {print $NF}')
if [ -n "$symlinks" ]; then
	echo "::error::Pull Request legt Symlinks an oder ändert sie: $symlinks"
	exit 1
fi

treffer=()
for datei in "${geaendert[@]}"; do
	for m in "${muster[@]}"; do
		# shellcheck disable=SC2053 # Muster soll als Glob wirken
		if [[ "$datei" == $m ]]; then
			treffer+=("$datei")
			break
		fi
	done
done

if [ "${#treffer[@]}" -eq 0 ]; then
	echo "Keine sicherheitskritischen Pfade geändert."
	exit 0
fi

echo "Sicherheitskritische Pfade geändert:"
printf '  %s\n' "${treffer[@]}"

if printf '%s\n' "${geaendert[@]}" | grep -qxF 'docs/sicherheit.md'; then
	echo "docs/sicherheit.md ist ergänzt."
	exit 0
fi

echo "::error file=docs/sicherheit.md::Sicherheitskritische Pfade geändert, aber docs/sicherheit.md nicht ergänzt (Nachprüfung mit unabhängigem Prüfer, siehe CLAUDE.md)."
exit 1
