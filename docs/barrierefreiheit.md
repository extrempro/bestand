# Barrierefreiheit – WCAG 2.2 AA

Stand: Version 0.1.0 · 14.12.2026 (Etappe 1a).

## Geprüft (Etappe 1a)

- Alle Seiten (Anmeldung, Notfallzugang, Start, Bereich, Verwaltung mit Bereichen, Rollen, Protokoll und Rückfrage-Dialog) mit axe-core (WCAG 2.0–2.2 A/AA) in vier Geräteprofilen (PC, Tablet, Handy, Handscanner 360 × 640), hell und dunkel, ohne Verstoß und ohne waagerechtes Scrollen (`e2e/tests/seiten.spec.ts`, `verwaltung.spec.ts`).
- Sprunglink „Zum Inhalt springen“, Fokusring 3 px, Ziele mindestens 44 px, Bereichswahl als natives `details`, Rückfrage als modaler `dialog`, Fehler am Feld mit `aria-invalid` und Beschreibung, Rückmeldungen als `role="status"` bzw. `role="alert"`.
- Nicht automatisch geprüft: Bedienung mit Screenreader und reine Tastaturbedienung von Hand; Kontraste nur über axe.

## Neuigkeiten (0.32.0)

- Seite mit axe-core in allen Geräteprofilen, hell und dunkel; Überschriften je Version (`h2`) und Teil (`h3`), Bilder mit Pflicht-Alternativtext. Die Markierung „neu“ steht als Text im Menü; der Punkt am Konto-Knopf hat einen Text für Screenreader.

## Rückmeldung geben (0.33.0)

- Formular und Verwaltungsliste mit axe-core in allen Geräteprofilen, hell und dunkel. Art als Optionsgruppe mit Legende, Fehler am Feld, Dank als `role="status"`, Löschen mit Rückfrage-Dialog.

## Handbuch (0.34.0)

- Seite mit axe-core in allen Geräteprofilen, hell und dunkel. Überschriften Gruppe (`h2`), Kapitel (`h3`), Abschnitte (`h4`); Inhalt als `nav` mit Sprungmarken; Zahl der Treffer als Statusmeldung; Link aus dem „i“ nennt den neuen Tab.

## Schwebende Meldungen (0.36.0)

- Zwei dauerhafte Live-Regionen im Layout (`role="status"` und `role="alert"`), die Meldung wird hineingeschrieben; der Fokus bleibt, wo er ist (außer bei Feldfehlern: erstes markiertes Feld). Erfolg bleibt bei Maus oder Fokus stehen und hat „Schließen“ (WCAG 2.2.1), Zeichen ✓ bzw. ! zusätzlich zur Farbe. `scroll-padding-bottom`, damit fokussierte Felder nicht dahinter liegen (WCAG 2.4.11).

## Führung (0.37.0)

- Modaler `dialog` mit Titel und Text als Name und Beschreibung, Fokus auf „Weiter“ bzw. „Fertig“, Esc beendet; Titel und Text stehen in einer Live-Region, damit der Wechsel der Station angesagt wird, obwohl der Fokus auf „Weiter“ bleibt; nach dem Schließen Fokus auf das Konto-Menü (WCAG 2.4.3); die Hervorhebung ist zusätzlich zur Beschreibung im Text (nie nur optisch). axe in der E2E.

## Regalansicht (0.41.0)

Die Fächer eines Lagerblocks stehen am PC als dichtes Raster mit Zellen von etwa 22 px. Das unterschreitet die Zielgröße nach 2.5.8; gleichwertige Wege sind ein einziger Tab-Stopp mit Pfeiltasten, das Feld „hervorheben“ (Enter wählt den ersten Treffer), die Liste „Fach öffnen“ in der Seitenleiste und am Handy dieselben Zellen mit 42 px. Jede Zelle nennt Bezeichnung und Zustand; Farben haben eine Legende, gesperrt ist zusätzlich schraffiert. Das Blatt von unten (unter 1024 px) bekommt beim Wählen den Fokus und gibt ihn beim Schließen an das Fach zurück; die Seite hat darunter Platz, damit nichts verdeckt bleibt. axe in allen Profilen, hell und dunkel.

## Projektregeln

- Jeder Screen mit Browsertest und axe-core in allen Geräteprofilen (PC, Tablet, Handy, Handscanner 360 × 640).
- Zeichnen und Ziehen (Markierungen auf Fotos, Unterschrift) immer mit Alternative ohne Ziehen: Nummern per Tippen, Text bleibt Pflicht.
- Dateiauswahl (seit 0.38.0): echte Knöpfe mit Text, Gruppe mit Name und Beschreibung (Hinweis und Fehler), Fehler als `role="alert"` mit Fokus auf „Anderes Foto“, nach „Entfernen“ Fokus auf „Foto wählen“; Ablegen per Ziehen ist nur eine Abkürzung; ohne JavaScript bleibt das normale Dateifeld.
- Scan-Seiten: Ziele mindestens 56 px, „Letzter Scan“ als Statusmeldung (`aria-live`), Rückmeldung nicht nur über Farbe, Ton oder Vibration.
- Farbfelder (Filter) mit Namen als zugänglichem Text.
- Warnmerkmale (z. B. Materialhinweis) als Text, nicht nur als Farbe.
