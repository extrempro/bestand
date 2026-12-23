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

Mit Maus ab 1024 px stehen die Fächer eines Lagerblocks als dichtes Raster mit Zellen von etwa 22 px Höhe; die Breite hängt von der Zahl der Plätze je Ebene ab und kann darunter liegen. Das unterschreitet die Zielgröße nach 2.5.8. Gleichwertiger Weg auf derselben Seite ist das Feld „Fach oder Träger hervorheben“: Enter wählt den ersten Treffer. Touch-Geräte (`pointer: coarse`) und Fenster unter 1024 px bekommen statt des Rasters Reihen als aufklappbare Zeilen mit Fächern von mindestens 42 px.

Tastatur: Im Raster gibt es einen einzigen Tab-Stopp, Pfeiltasten sowie Pos1 und Ende wechseln das Fach, Enter zeigt es. Den Hinweis dazu trägt das Fach mit dem Tab-Stopp. Ohne JavaScript bleibt jedes Fach ein normaler Link im Tab-Ablauf.

Namen und Darstellung: Jedes Fach nennt Bezeichnung und Zustand, dazu „Treffer“ bzw. „abgeblendet“. Die Farben haben eine Legende, gesperrt ist zusätzlich schraffiert, teilweise belegt halb gefüllt.

Blatt von unten (unter 1024 px): Beim Wählen wird das Fach über das Blatt gescrollt und der Fokus ins Blatt gesetzt; „Schließen“ gibt ihn an das Fach zurück, die Reihe bleibt offen. Das Blatt liegt über der unteren Leiste, die Seite hat darunter Platz, `scroll-padding` hält fokussierte Elemente frei.

axe läuft in allen Profilen, hell und dunkel, auch mit geöffnetem Blatt.

## Gliederung und Links (0.42.0)

Neue Farbwerte, gemessen (hell / dunkel): Feldrand gegen Seite 3,3 / 3,9 und gegen Karte 3,9 / 3,5; leiser Text gegen Seite 5,1 / 8,5 und gegen Kopfzeile 5,6 / 6,8; Linkfarbe gegen Seite 5,8 / 8,3; Kennungs-Pille 6,0 / 6,0. Die Linie unter Links im Text hat 70 % Deckung und damit mindestens 3,2 : 1 zur Fläche; sie ist das zweite Zeichen neben der Farbe (Linkfarbe gegen Text nur 2,4 / 1,8). Der Kartenrand (1,4 : 1) gliedert nur und trägt keine Bedeutung. Im Pfad unterscheiden sich Links und aktuelle Stelle durch Farbe und Schriftstärke. axe in allen Profilen, hell und dunkel.

## Branding (0.46.0)

Akzentfarbe: gespeichert wird nur, was gegen alle hellen Flächen mit Akzent-Text 4,5 : 1 erreicht (Karte, Seite, Kopfzeile von Karten, Zebrazeilen, Feld zweiter Ebene). Die dunkle Variante prüft `lib/farbe.ts` gegen alle dunklen Flächen dieser Art und die Schrift auf Knöpfen; die Fläche von Pillen und Auswahl (`--akzent-hell`) wird so schwach getönt, dass der Akzent darauf 4,5 : 1 hält. Ein Unit-Test prüft das für 216 Eingabefarben. Kennfarbe je Bereich: mindestens 3 : 1 (WCAG 1.4.11), nur zusätzlich zum Namen; dunkle Variante abgeleitet. Die Eingabe nennt die Messwerte im Text (`aria-live`), nicht nur über Farbe, und bietet einen Vorschlag zum Übernehmen. Die Bildmarke ist Schmuck (`aria-hidden`), der Name „Bestand“ steht daneben. axe mit gesetzter Akzent- und Kennfarbe, hell und dunkel. Eigenes Logo (0.47.0) im Kopf mit leerem Alternativtext, weil der Link „Bestand – Startseite“ heißt und der Name daneben steht; in der Verwaltung mit „Aktuelles Logo“. Der Stand („Wird aufbereitet“, Fehler) steht in einer `aria-live`-Region; Entfernen nur über den Rückfrage-Dialog.

## Transporte (0.48.0)

Filter und Ansicht sind Links mit `aria-current`, der Wochentag im Streifen mit `aria-current="date"` und der Zahl der Transporte als Text. Die Zahl der Treffer steht in einer Statusmeldung. Beim Anfragen sagt eine Statusmeldung an, was hinzugefügt oder entfernt wurde. „Entfernen“ nennt die Kennung im zugänglichen Namen, Prüffehler stehen als Text, nicht nur in Rot. Die Wahlkacheln sind echte Radios in einer Gruppe mit Legende; der Fokus ist an der ganzen Kachel sichtbar. Die Schnellwahl-Knöpfe melden mit `aria-pressed`, ob sie gerade gelten; die Felder bleiben immer bedienbar. Die Ablauf-Stufen sind eine Liste mit `aria-current="step"`. Wochenblöcke nennen den Status als Text, nicht nur über die Farbe.

## Listen-Muster (0.49.0)

Die Suche hat eine Beschriftung („Suchen nach …“) und behält beim Tippen den Fokus; die Anzahl steht in einer Statusmeldung. Status-Chips sind Links in einer Navigation „Status“ mit `aria-current`. Gesetzte Filter sind Links mit dem zugänglichen Namen „… – Filter entfernen“ in einer Liste „Gesetzte Filter“. „Sortieren“ ist am Handy nur sichtbar versteckt, nicht für Screenreader. „⋯“ hat den Namen „Weitere Aktionen“ und schließt mit Escape (Fokus zurück). Nach „Weitere anzeigen“ springt der Fokus auf den ersten neuen Eintrag. Kennungs-Links im Ort liegen über dem gestreckten Zeilenlink und sind einzeln erreichbar.

## Leiste in der Regalansicht, Merkmale sortieren (0.68.0)

- Ab 1024 px stehen die Details in einer Leiste am unteren Fensterrand. Sie verdeckt weder das gewählte noch das fokussierte Fach (WCAG 2.4.11): Platz unter der Seite und `scroll-padding-bottom` in ihrer gemessenen Höhe, schwebende Meldungen stehen darüber. Esc aus Raster oder Leiste und „Schließen“ geben den Fokus an das Fach zurück. Mit axe geprüft bei 1024 × 420, hell und dunkel.
- Merkmale sortieren mit Knöpfen „… nach oben“ und „… nach unten“, ohne Ziehen (WCAG 2.5.7).

## Listen-Muster für Träger, Mengenartikel, Änderungsscheine, Projekte (0.50.0)

Wie bei den Teilen: Chip-Gruppen als Navigation mit Namen („Wo“, „Bestand“, „Status“, „Angelegt von“, „Zeitraum“) und `aria-current`; „nur meine“ ist ein Link mit Haken-Zeichen, das aktive Wort steht in `aria-current`. Die Typ-Karten der Träger sind Links in einer Liste „Typen“, der gewählte Typ mit `aria-current`; die Balken sind `aria-hidden`, die Zahlen stehen als Legende im Text. Der Bestandsbalken der Mengenartikel ist ebenfalls nur Zierde, Bestand, Mindestbestand und Status stehen als Text. Ungültige Suche bei den Trägern: Feld mit `aria-invalid` und Meldung als `role="alert"`.

## Projektregeln

- Jeder Screen mit Browsertest und axe-core in allen Geräteprofilen (PC, Tablet, Handy, Handscanner 360 × 640).
- Zeichnen und Ziehen (Markierungen auf Fotos, Unterschrift) immer mit Alternative ohne Ziehen: Nummern per Tippen, Text bleibt Pflicht.
- Dateiauswahl (seit 0.38.0): echte Knöpfe mit Text, Gruppe mit Name und Beschreibung (Hinweis und Fehler), Fehler als `role="alert"` mit Fokus auf „Anderes Foto“, nach „Entfernen“ Fokus auf „Foto wählen“; Ablegen per Ziehen ist nur eine Abkürzung; ohne JavaScript bleibt das normale Dateifeld.
- Scan-Seiten: Ziele mindestens 56 px, „Letzter Scan“ als Statusmeldung (`aria-live`), Rückmeldung nicht nur über Farbe, Ton oder Vibration.
- Farbfelder (Filter) mit Namen als zugänglichem Text.
- Warnmerkmale (z. B. Materialhinweis) als Text, nicht nur als Farbe.
