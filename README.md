# Bestand

Stand: Version 0.1.0 · Planung

Bestand verwaltet Gegenstände in mehreren Bereichen – Einzelstücke, Mengenartikel und Zusammenstellungen – mit Lagerorten, Ladungsträgern, Bewegungen, Reservierungen, Lieferungen und Änderungsscheinen. Bedient wird per Scan (QR-Code und Barcode) am PC, Handy, Tablet und Handscanner.

Was gebaut wird, steht in [`docs/spec.md`](docs/spec.md). Arbeitsregeln für Menschen: [`CONTRIBUTING.md`](CONTRIBUTING.md), für Claude: [`CLAUDE.md`](CLAUDE.md).

## Stack (geplant)

SvelteKit 3 + TypeScript, PostgreSQL 18 mit Row Level Security, Drizzle ORM, pg-boss, PWA, Docker. Anmeldung über Microsoft Entra ID.

## Entwicklung

Das Grundgerüst entsteht in Etappe 1 (siehe Spec, Kapitel 14). Danach:

```
npm install
npm run dev
npm run check
npm test
npm run e2e
```

## Betrieb

Siehe [`docs/inbetriebnahme.md`](docs/inbetriebnahme.md).

## Lizenz

MIT, siehe [`LICENSE`](LICENSE).
