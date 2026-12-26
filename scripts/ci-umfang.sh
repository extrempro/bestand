#!/usr/bin/env bash
# Gibt nur_doku=true aus, wenn ein Pull Request ausschließlich Dateien unter docs/ ändert
# (dann entfallen in ci.yml die Browser-Tests), sonst nur_doku=false.
# Erwartet den Merge-Commit, den GitHub für Pull Requests auscheckt: Verglichen wird mit
# seinem ersten Elternteil, also genau mit dem Stand, in den gemergt wird.
set -euo pipefail

# Kein Merge-Commit (z. B. Lauf auf einem Branch): nichts überspringen
if ! git rev-parse --verify -q 'HEAD^2^{commit}' >/dev/null; then
	echo "nur_doku=false"
	exit 0
fi

# --no-renames: Wird eine Datei nach docs/ verschoben, zählt auch ihr alter Pfad
geaendert() { git diff --no-renames --ignore-submodules=none --name-only 'HEAD^1' HEAD -- "$@"; }
alle=$(geaendert)
andere=$(geaendert ':(top,exclude)docs/')
if [ -n "$alle" ] && [ -z "$andere" ]; then
	echo "nur_doku=true"
else
	echo "nur_doku=false"
fi
