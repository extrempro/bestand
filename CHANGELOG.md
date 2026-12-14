# Änderungen

Format: `## [X.Y.Z] – JJJJ-MM-TT` mit `### Neu`, `### Geändert`, `### Behoben`. Versionen nach SemVer.

## Unveröffentlicht

### Geändert

- Spezifikation: Lagermodell für Etappe 1b – Lagerblöcke mit Nummernschema aus Bausteinen, Flächen mit umbenennbaren Feldern, Art je Fach (Träger, Teile, gemischt), zulässige Trägertypen, Seite „Auslastung“, Platz-Etiketten zusätzlich zu vorhandenen Schildern.

## [0.1.0] – 2026-12-14

### Neu

- Grundgerüst der App (Etappe 1a): Anmeldung mit Microsoft, Notfallzugang für die IT, Bereiche und Rollen je Bereich, Protokoll.
- Verwaltung: Bereiche anlegen, Entra-Gruppen einer Rolle in einem Bereich zuordnen und wieder entfernen (mit Rückfrage), Protokoll ansehen.
- Bereichstrennung zusätzlich in der Datenbank (Row Level Security).
- Hintergrund-Worker räumt abgelaufene Sitzungen und alte Protokolleinträge auf.
- Spezifikation (`docs/spec.md`) mit drei Bereichsprofilen, gemeinsamen Modulen, Etappen und offenen Entscheidungen.
- Arbeitsregeln (`CLAUDE.md`, `CONTRIBUTING.md`), Sicherheitsmeldeweg (`SECURITY.md`), Lizenz und Repo-Grundkonfiguration.
