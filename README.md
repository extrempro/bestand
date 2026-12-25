# Bestand

Bestand verwaltet Gegenstände in mehreren Bereichen – Einzelstücke, Mengenartikel und Zusammenstellungen – mit Lagerorten, Ladungsträgern, Transporten und Änderungsscheinen. Bedient wird per Scan (QR-Code und Barcode) am PC, Handy, Tablet und Handscanner.

Die App wird laufend weiterentwickelt. Was sich je Version ändert, steht im [`CHANGELOG.md`](CHANGELOG.md); was noch offen ist (z. B. Reservierungen und Lieferungen), in der [Spezifikation](docs/spec.md), Kapitel 14.

## Technik

- **Anwendung:** SvelteKit 3 mit TypeScript, als PWA installierbar
- **Datenbank:** PostgreSQL 18 mit Row Level Security je Bereich, Zugriff über Drizzle ORM
- **Hintergrundaufgaben:** eigener Worker mit pg-boss (Bilder, Mails, Push, Terminplan, Notfall-Export, Löschfristen)
- **Anmeldung:** Microsoft Entra ID, dazu Gastkonten und ein lokaler Notfallzugang
- **Betrieb:** Docker

## Aufbau

| Ort | Inhalt |
|---|---|
| `src/routes/` | Seiten, Formular-Aktionen und Endpunkte; `(auth)` ist die Anmeldung, `(app)` alles dahinter |
| `src/lib/` | Bausteine und Regeln, die Browser und Server gemeinsam nutzen |
| `src/lib/components/` | wiederverwendbare Bausteine der Oberfläche |
| `src/lib/server/` | Fachlogik, Rechte und Datenbankzugriff, meist eine Datei je Thema (`lager.ts`, `teile.ts`, `transporte.ts` …) |
| `src/lib/server/db/` | Datenbankschema und Verbindungen |
| `worker/` | Hintergrundaufgaben; Überblick am Anfang von `worker/index.ts` |
| `drizzle/` | Migrationen einschließlich der Richtlinien zur Bereichstrennung |
| `e2e/` | Browsertests mit Testdaten |
| `docs/` | Spezifikation, Gestaltung, Entscheidungen, Betrieb und Nachweise |

**Zum Einlesen:** erst die Begriffe in der [Spezifikation](docs/spec.md) (Kapitel 1.2), dann `src/lib/server/db/schema.ts` und der Kommentar am Anfang von `src/lib/server/db/index.ts`. Er erklärt, wann der Code mit welcher Datenbankrolle arbeitet.

## Entwicklung

Voraussetzungen: Node.js ab 26.15.1 und PostgreSQL 18, für die Browsertests zusätzlich Docker.

Eine Datenbank zum Entwickeln und die nötigen Umgebungsvariablen (nur Beispielwerte):

```
docker run -d --name bestand-dev -p 127.0.0.1:5432:5432 \
  -e POSTGRES_USER=bestand -e POSTGRES_PASSWORD=nur-lokal -e POSTGRES_DB=bestand \
  postgres:18-alpine

export DATABASE_URL=postgres://bestand:nur-lokal@localhost:5432/bestand
export APP_DATABASE_PASSWORD=nur-lokal-app
export ENCRYPTION_KEY=$(openssl rand -base64 32)
```

`ENCRYPTION_KEY` für dieselbe Datenbank beibehalten: Mit ihm sind die gespeicherten Geheimnisse verschlüsselt. Danach:

```
npm ci
npm run dev
```

Zuerst <http://localhost:5173> öffnen: Beim ersten Aufruf spielt die App die Migrationen ein. Zum Anmelden ohne Microsoft danach in einem zweiten Terminal einen Notfallzugang anlegen, mit **denselben** Umgebungsvariablen (`ENCRYPTION_KEY` übernehmen, nicht neu erzeugen). Passwort und TOTP-Schlüssel erscheinen einmal:

```
node scripts/notfall-admin.ts einrichten <kennung> <e-mail>
```

Prüfen:

```
npm run check
npm run lint
npm run format:check
npm test
npm run e2e
```

Die Datenbanktests (`*.db.test.ts`) laufen nur, wenn `TEST_DATABASE_URL` auf eine Test-Datenbank zeigt. `npm run e2e` baut das Docker-Image und startet die App mit Testdaten; vorher einmal in `e2e/` `npm ci` und `npx playwright install chromium` ausführen.

Regeln für Beiträge: [`CONTRIBUTING.md`](CONTRIBUTING.md), für Claude: [`CLAUDE.md`](CLAUDE.md). Warum etwas so gelöst ist, steht oft in [`docs/entscheidungen.md`](docs/entscheidungen.md).

## Betrieb

Siehe [`docs/inbetriebnahme.md`](docs/inbetriebnahme.md). Sicherheitslücken bitte vertraulich melden: [`SECURITY.md`](SECURITY.md).

## Lizenz

MIT, siehe [`LICENSE`](LICENSE).

Drittanbieter: Das Docker-Image enthält die Bildbibliothek libvips (über `sharp`, Paket `@img/sharp-libvips-*`) unter **LGPL-3.0-or-later**; sie liegt als eigene, austauschbare Bibliothek im Image (`node_modules/@img/`), mit ihrem Lizenztext. Für Web-Push wird `web-push` unter **MPL-2.0** unverändert genutzt (Lizenz je Datei; Änderungen an diesen Dateien wären zu veröffentlichen). Alle Abhängigkeiten stehen in der SBOM jedes Releases.
