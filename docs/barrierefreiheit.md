# Barrierefreiheit – WCAG 2.2 AA

Stand: Version 0.1.0 · 14.12.2026 (Etappe 1a).

## Geprüft (Etappe 1a)

- Alle Seiten (Anmeldung, Notfallzugang, Start, Bereich, Verwaltung mit Bereichen, Rollen, Protokoll und Rückfrage-Dialog) mit axe-core (WCAG 2.0–2.2 A/AA) in vier Geräteprofilen (PC, Tablet, Handy, Handscanner 360 × 640), hell und dunkel, ohne Verstoß und ohne waagerechtes Scrollen (`e2e/tests/seiten.spec.ts`, `verwaltung.spec.ts`).
- Sprunglink „Zum Inhalt springen“, Fokusring 3 px, Ziele mindestens 44 px, Bereichswahl als natives `details`, Rückfrage als modaler `dialog`, Fehler am Feld mit `aria-invalid` und Beschreibung, Rückmeldungen als `role="status"` bzw. `role="alert"`.
- Nicht automatisch geprüft: Bedienung mit Screenreader und reine Tastaturbedienung von Hand; Kontraste nur über axe.

## Projektregeln

- Jeder Screen mit Browsertest und axe-core in allen Geräteprofilen (PC, Tablet, Handy, Handscanner 360 × 640).
- Zeichnen und Ziehen (Markierungen auf Fotos, Unterschrift) immer mit Alternative ohne Ziehen: Nummern per Tippen, Text bleibt Pflicht.
- Scan-Seiten: Ziele mindestens 56 px, „Letzter Scan“ als Statusmeldung (`aria-live`), Rückmeldung nicht nur über Farbe, Ton oder Vibration.
- Farbfelder (Filter) mit Namen als zugänglichem Text.
- Warnmerkmale (z. B. Materialhinweis) als Text, nicht nur als Farbe.
