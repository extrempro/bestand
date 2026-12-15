# Gestaltung und Bausteine

Stand: Version 0.1.0 · Planung. Grundlage sind die gemeinsamen Tokens und Bedienregeln des Baukastens; hier stehen nur die Ergänzungen dieses Projekts.

## Ergänzungen

- **Bereichswahl** oben; Menü und Leiste unten wechseln mit dem Bereich.
- **Galerie** (Bereichsprofil Textil/Pflege): Karten mit Bild, Kennung, Größe, Status; Farbfilter als Farbfelder mit Namen.
- **Scan-Seiten:** Aufgabenwahl oben, „Letzter Scan“ groß (grün/rot), Eingabefeld, im Kameramodus dauerhafte Vorschau; Ziele mindestens 56 px; am Handy Hauptknopf unten fixiert.
- **Lagerraster:** Fächer nach Ebenen (oberste zuerst), Plätze als halbe Felder, gesperrte Fächer schraffiert.
- **Stapler-Aufträge:** große Karten mit Träger, Fach und Ziel, ein großer Startknopf – mit einem Blick lesbar.
- **Lieferungen:** Positionen mit Markierung (gepackt, fehlt, zusätzlich, zurück), Zustand je Teil als Auswahl mit drei Werten.
- **Foto-Markierung:** Werkzeugleiste unter dem Foto, Nummern per Tippen.
- **Verlassen-Schutz** (seit 0.13.0, Baustein `VerlassenSchutz.svelte` im App-Layout, gilt für alle POST-Formulare):
  - „Geändert“ heißt: Der Inhalt weicht vom Stand vor der ersten Bedienung ab. Tippen und wieder Löschen fragt nicht.
  - Dialog „Seite verlassen?“ mit „Bleiben“ (vorausgewählt) und „Verlassen“; Escape bleibt. Gilt auch für die Zurück-Taste. Beim Schließen, Neuladen und bei fremden Seiten fragt der Browser selbst.
  - Gespeichert ist erst nach einer erfolgreichen Antwort; lehnt der Server ab, bleibt der Schutz.
  - Nicht geschützt: GET-Formulare (Filter, Suche, Scanfeld) und Formulare mit `data-ohne-schutz`. Scan-Seiten speichern jeden Scan sofort.
