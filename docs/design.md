# Gestaltung und Bausteine

Stand: Version 0.21.0. Grundlage sind die gemeinsamen Bedienregeln des Baukastens; Farben, Rahmen und Navigation legt dieses Dokument verbindlich fest. Neue Seiten folgen diesen Vorgaben, Abweichungen werden hier mit Grund eingetragen.

## Farben und Dichte (Tokens in `src/app.css`)

| Zweck | Hell | Dunkel |
|---|---|---|
| Hintergrund / Fläche / Fläche 2 | `#f6f7f9` / `#ffffff` / `#eef0f4` | `#12171d` / `#1c2229` / `#262e37` |
| Text / leiser Text | `#1c2129` / `#566070` | `#e8edf3` / `#b3bcc8` |
| Linien (Karten, Trenner) | `#d9dde4` | `#2e3640` |
| Rand von Feldern und Knöpfen (mind. 3:1) | `#8a93a1` | `#6b7685` |
| Akzent für Text, Links, aktiven Eintrag | `#1f5fae` auf `#e4eefb` | `#9dbbe9` auf `#22324a` |
| Hauptknopf | `#2f6fd6`, Schrift weiß (4,8:1) | `#9dbbe9`, Schrift `#0b0e12` |

- **Status als Pille** (`.pille` mit `info`, `ok`, `warn`, `fehler`, `lila`, ohne Zusatz grau): kleine Schrift, halbfett, runde Fläche; der Text nennt den Zustand, die Farbe hilft nur. Alle Paare mindestens 4,5:1 in hell und dunkel.
- **Kennungen** in Festbreite (`.kennung`).
- Grundschrift 16 px; Tabellen und Nebenangaben 14/12 px. Ziele mindestens 44 px, auf Scan-Seiten 56 px – auch wenn es dichter aussehen könnte.
- Die Markenfarbe ist neutral und gehört nicht zu einem Betreiber.

## Rahmen

- **Kopfzeile, eine Zeile auch am Handy** (seit 0.51.0): links Zeichen und Name der App (führt zur Startseite), Trennstrich, daneben der Bereich: Kennfarbe als Balken, Name und darunter die eigenen Rollen. **Nur wer in zwei oder mehr Bereichen eine Rolle hat, bekommt den Schalter** (Knopf mit Pfeil); sonst steht dort nur die Anzeige (Link zur Startseite des Bereichs, ohne Pfeil). Die Auswahl zeigt je Bereich eine Kachel in der Kennfarbe mit Kürzel, Name und Rollen, beim aktuellen einen Haken, darunter „Alle Bereiche im Überblick“; Escape schließt und setzt den Fokus zurück. Am Handy (unter 700 px) als Blatt von unten über abgedunkeltem Hintergrund mit „Schließen“; Ziele mindestens 56 px. **Ein Wechsel behält die Liste** (Teile, Mengenartikel, Lager, Träger, Transporte, Änderungsscheine, Merklisten, Scannen, Stapler, Einstellungen), wenn es sie im Ziel gibt und die Rolle reicht; Detailseiten und alles andere führen zur Startseite des Bereichs (`lib/bereichswechsel.ts`). Rechts „?“ (Handbuch zum Bereich), Benachrichtigungen als Symbol mit Zahl und das Konto als Kreis mit Initialen, am PC mit Namen (Menü: Rollen im Bereich, Handbuch, Neuigkeiten, Führung, Rückmeldung, Darstellung, Abmelden). Unter der Kopfzeile ein 3-px-Streifen in der Kennfarbe.
- **Seitenleiste ab 1024 px:** Einträge mit Symbol und Text; oben die Arbeit im Bereich (Bestand, Lager, Scannen, Transporte; „Auslastung“ ist seit 0.45.0 Teil des Lagers), darunter „Weitere“ (Stapler-Aufträge, Änderungsscheine, Merklisten, Träger, Einstellungen, Projekte) und „System“ (Verwaltung). Aktiver Eintrag mit Akzentfläche. Offenes zeigt eine Zahl als Pille (offene Änderungsscheine, heutige Stapler-Aufträge).
- **Leiste unten unter 1024 px:** vier Einträge mit Symbol und Text, **Scannen in der Mitte auf Akzentfläche**, dazu „Mehr“ als Blatt mit dem Rest. Mit der Rolle Transport stehen die Stapler-Aufträge statt des Lagers unten. Ohne Transporte rückt Merklisten nach.
- **Einstieg:** Ein Bereich beginnt mit dem Bestand. Wer nur einen Bereich hat (und keine Verwaltung), kommt von der Startseite direkt dorthin.
- **Symbole:** eigene Liniensymbole in `Symbol.svelte` (24 × 24, Strich 2), keine Bibliothek; immer mit Text, nie allein als Bedeutung.

## Listen

- **Seitenkopf:** Überschrift, ein Satz darunter (`.untertitel`), Aktionen rechts; die Hauptaktion als Hauptknopf („+ Teil erfassen“).
- **Filterleiste** (`.filterleiste`) in einer Zeile: Suche mit Platzhalter und unsichtbarer Beschriftung, Auswahlfelder, deren erste Option sagt, was sie filtern („Alle Arten“), „Anzeigen“ und bei gesetzten Filtern „Filter aufheben“. Unter 700 px stehen Suche, „Filter (Zahl)“ und „Anzeigen“ oben; die Auswahlfelder öffnet „Filter“ als Blatt (`aria-expanded`).
- **Ab 700 px Tabelle** (`.tabelle`) in einer Karte: Kopfzeile klein und leise, erste Spalte fett mit Link (über die ganze Zeile klickbar), darunter Kennung in Festbreite; Status als Pille. Spalten ohne Inhalt entfallen. Der Bereich ist per Tastatur erreichbar (`role="region"`, Name, `tabindex="0"`), weil er waagerecht scrollen kann.
- **Darunter Karten** (`.karten`): Name fett, darunter Kennung und Ort, rechts die Pille; ganze Karte ist der Link.
- Über der Liste Anzahl und Export in einer Zeile; am Handy ohne Hilfetext.

## Ruhiges Design (Richtlinien)

Grundlage ist der abgenommene Entwurf „ruhigeres Design“ (Dezember 2026). Werte stehen als Tokens in `src/app.css`.

- **Eine Fläche je Inhalt.** Eine Liste, eine Tabelle oder ein Formular liegt auf genau einer Fläche; Zeilen trennt eine feine Linie (`--linie`). Keine Karte je Zeile, keine Karte in der Karte. Aufeinanderfolgende Abschnitte bilden eine gemeinsame Fläche.
- **Abstand statt Rahmen.** Gruppen trennt Weißraum (24–48 px) und eine Überschrift; Abstände zwischen Bausteinen nur 4, 8, 12, 16, 24, 32, 48 px (Innenabstände kleiner Bausteine wie Pillen ausgenommen). Seit 0.66.4 geprüft: `src/lib/design-abstaende.test.ts` (Prüfung in `scripts/design-abstaende.ts`, Liste mit `node scripts/design-abstaende.ts`) meldet `margin`, `padding`, `gap` und `inset` ohne `var(--abstand-*)`; erlaubt sind 0, auto, 1 px, Prozent, `calc` mit Variablen, `--einzug` (Aufzählungen) und begründete Ausnahmen mit Kommentar `/* abstand: Grund */` in der Zeile. Derselbe Test meldet CSS-Variablen ohne Definition und ohne Ersatzwert.
- **Nichts läuft aus seinem Kasten** (seit 0.66.4): `nichtsLaeuftUeber()` im Seitentest prüft auf allen Seiten, Geräten und in hell und dunkel, dass Inhalt nicht breiter als sein Element ist, Text nicht über den Rand ragt und abgeschnittener Text „…“ zeigt; bewusst scrollbare Bereiche zählen nicht. Gewollte Ausnahmen: `data-ueberlauf-ok`. Der Seed enthält dafür absichtlich lange Texte.
- **Bausteine stoßen nicht aneinander** (seit 0.66.5): `nichtsStoesstAn()` im Seitentest prüft, dass untereinanderliegende Bausteine außerhalb von Karten, Listen und Tabellen mindestens 4 px Abstand haben, gemessen an ihren sichtbaren Rändern. Aufeinanderfolgende Abschnitte (`details.abschnitt`) bilden bewusst eine Fläche. Gewollte Ausnahmen: `data-abstand-ok`.
- **Chips ohne Treffer** (seit 0.66.5) blendet die Chips-Komponente aus, außer dem ersten (z. B. „Alle“) und dem gewählten.
- **Ein Akzent.** Blau (`--akzent`) nur für Hauptknopf, aktiven Menüpunkt und Links; je Seite höchstens ein Hauptknopf.
- **Status als Pille** mit Punkt und Wort, gedämpfte Flächen. Grün nur für „in Ordnung“, Rot nur für Fehler und Sperren, Gelb für „achte darauf“, Blau für Zustände in Bewegung, Grau für Abgeschlossenes.
- **Schrift:** Inter, gleich breite Ziffern. Seitentitel 28 px, Abschnitt 18 px, Text 16 px, Hilfe 14 px; fett (600) nur für Titel, Kennungen, Abschnittsköpfe, Kennzahlen und den aktiven Menüpunkt.
- **Seitenaufbau:** Pfad → Überschrift → ein Satz, wozu die Seite dient → Werkzeugleiste (Suche, Filter, Sortierung) → Inhalt; Hauptknopf oben rechts.
- **Rückmeldungen** als gedämpfte Fläche in Statusfarbe, ohne Rahmen.
- **Ränder von Feldern und Knöpfen** behalten 3:1 zur Fläche (`--rand-feld`); der Entwurf zeigt hellere Knopfränder, die Regel hat Vorrang.
- **Zähler** in der Seitenleiste nur als leise Zahl; an der Leiste unten als kleine Pille im Akzent.

## Führung beim ersten Anmelden

- Startet einmal nach der ersten Anmeldung (nicht im Notfallzugang, nicht auf Scan-Seiten), jederzeit neu über „Führung starten“ im Konto-Menü. Dialog mit „Schritt n von m“, „Beenden“, „Zurück“, „Weiter“/„Fertig“; Esc beendet. Beenden oder Abbrechen merkt das Konto (`person.guided_at`).
- Stationen in `src/lib/fuehrung.ts`, jede hebt ein echtes Element mit `data-fuehrung` hervor; fehlt es (Rolle, Funktion), entfällt die Station; liegt der Menüpunkt am Handy im zugeklappten „Mehr“, zeigt sie auf „Mehr“ – nur dann, wenn der Eintrag dort wirklich steht. Texte gelten für alle Rollen, die die Station sehen („je nach Rolle …“). Ein Unit-Test prüft, dass jedes Ziel im Layout vorkommt; die E2E prüft je Rolle die Stationen und dass der Ring auf dem Ziel liegt.
- Der Dialog steht auf der dem Ziel gegenüberliegenden Bildschirmhälfte; der Rest der Seite ist abgedunkelt. Der Ring folgt beim Scrollen und bei Größenänderung und bleibt im Fenster.
- Nach dem Schließen steht der Fokus auf dem Konto-Menü (dort startet man neu).

## Darstellung (hell, dunkel, automatisch)

- Wahl im Konto-Menü: „Automatisch“, „Hell“, „Dunkel“ als Knöpfe mit `aria-pressed`; wirkt sofort, das Menü bleibt offen. Gespeichert im Konto (`person.appearance`), nicht im Browser.
- Der Server schreibt `data-darstellung` und die Farbe der Browserleiste schon ins ausgelieferte HTML (`transformPageChunk`): kein Aufblitzen, kein Skript, keine Cookies. Vor der Anmeldung gilt „Automatisch“.
- Farben: jeder Token mit `light-dark(hell, dunkel)`; welcher Wert gilt, bestimmt `color-scheme` (`light dark` bei „Automatisch“). Neue Farben immer als Paar anlegen, keine eigenen `prefers-color-scheme`-Blöcke.

## Handbuch

- Seite `/handbuch`, Inhalt aus `src/lib/handbuch.ts`, Regeln in `docs/handbuch-regeln.md`. Kapitel je Rolle in den Begriffen des gewählten Bereichs; Suche, „Alle Kapitel zeigen“, Inhalt links (am Handy zum Aufklappen).
- Erreichbar über das Konto-Menü (mit dem aktuellen Bereich) und über „Mehr im Handbuch“ in einem „i“ mit `kapitel="…"` (neuer Tab).

## Neuigkeiten

- Seite `/neuigkeiten`, Inhalt aus `src/lib/neuigkeiten.ts` (neueste zuerst): je Version ein Satz als Überschrift, darunter Abschnitte nach Teil der Anwendung mit kurzen Einträgen in einfacher Sprache, „du“. Nur, was man bemerkt; Technisches steht nur im CHANGELOG.
- Keine Fachbegriffe eines Bereichs, weil jeder Bereich seine Dinge selbst benennt.
- Bei geänderter Bedienung ein Bild vorher und nachher: Testumgebung, erfundene Daten, WebP in `static/neuigkeiten`, höchstens 150 KB, Alternativtext Pflicht (Unit-Test). Die Bilder sind wie alles unter `static/` ohne Anmeldung abrufbar und werden vom Service Worker nicht vorab geladen.
- „neu“ am Konto-Knopf (Punkt mit Text für Screenreader) und am Menüeintrag, solange die neueste Version auf diesem Gerät nicht angesehen wurde. Gemerkt nur im Browser, nicht auf dem Server.

## Rückmeldung geben

- Im Konto-Menü oben rechts auf jeder Seite; die aktuelle Seite geht als Pfad mit. Formular: Art (Fehler oder Idee), Text mit kurzer Anleitung, nach dem Senden Dank und Link zurück.
- Der Satz unter der Überschrift sagt, dass der Name mitgeht.
- System-Admins bekommen einen Hinweis „Neue Rückmeldung“ ohne Inhalt und sehen die Rückmeldungen unter „Verwaltung › Rückmeldungen“: offene zuerst, Art und Status als Pille mit Wort, „Als erledigt markieren“ bzw. „Wieder öffnen“, „Löschen“ mit Rückfrage.

## Info-Symbol „i“

- Baustein `Info.svelte`: Knopf mit Name „Erklärung zu …“ öffnet eine Blase (höchstens zwei Sätze, „du“). Esc, erneuter Klick, Klick daneben oder Tab aus dem Baustein schließt; Esc gibt den Fokus an den Knopf zurück. Die Blase bleibt im Fenster.
- Nur an Fachbegriffen, berechneten Werten und Feldern mit Folgen (z. B. „lässt sich später nicht ändern“), nicht neben Selbsterklärendem. Ein Satz, den man zum Entscheiden braucht, steht als Hilfetext direkt am Feld, nicht im „i“.

## Einstellungsseiten

- Gruppen nach Zweck mit `h2` und einem Satz, wo die Einstellungen wirken; jeder Abschnitt zeigt neben dem Titel eine Kurzbeschreibung, auch zugeklappt.
- Knöpfe mit Gegenstand („Absender speichern“), „Zur Auswahl anbieten“ statt „sichtbar“.
- `<details open={…}>` nicht im selben Block mit Werten, die sich beim Tippen ändern: Svelte setzt `open` dann neu und klappt zu. Solche Teile in einen eigenen Baustein (z. B. `KennungFelder.svelte`).

## Begriffe

- Teil, Träger, Änderungsschein und Projekt nie fest in Texte schreiben, sondern aus `data.begriffe` (Seiten) bzw. `begriffeFuerBereich` (Server) nehmen; Hilfen in `src/lib/begriffe.ts` (`der`, `ein`, `kein`, `dies`, `neu`, `gross`, `mehrDativ`, `anzahl`).
- Keinen Genitiv bilden („Kennung des Trägers“ → „Kennung (Träger)“); Adjektive vor dem Wort nur mit `neu(…)`; wo das Geschlecht unbekannt ist, Mehrzahl nehmen („für neue Teile“).

## Ergänzungen

- **Bereichswahl** oben; Menü und Leiste unten wechseln mit dem Bereich.
- **Galerie** (Bereichsprofil Textil/Pflege): Karten mit Bild, Kennung, Größe, Status; Farbfilter als Farbfelder mit Namen.
- **Scan-Seiten:** Aufgabenwahl oben, „Letzter Scan“ groß (grün/rot), Eingabefeld, im Kameramodus dauerhafte Vorschau; Ziele mindestens 56 px; am Handy Hauptknopf unten fixiert.
- **Lagerraster:** Fächer nach Ebenen (oberste zuerst), Plätze als halbe Felder, gesperrte Fächer schraffiert.
- **Stapler-Aufträge:** große Karten mit Träger, Fach und Ziel, ein großer Startknopf – mit einem Blick lesbar.
- **Lieferungen:** Positionen mit Markierung (gepackt, fehlt, zusätzlich, zurück), Zustand je Teil als Auswahl mit drei Werten.
- **Foto-Markierung:** Werkzeugleiste über dem Foto (Nummer per Tippen zuerst, dann Kreis, Pfeil, Stift; Rot/Gelb; Rückgängig; Vollbild), Text je Nummer darunter. Alternative ohne Zeichnen: Beschreibung und Texte.
- **Feldfehler** (seit 0.13.1, seit 0.36.0 im Baustein `Meldungen.svelte`): Lehnt der Server ein Formular ab, stehen die Fehler am Feld (`aria-invalid`, `aria-describedby`); unten erscheint „Nicht gespeichert – prüfe die markierten Felder.“ bzw. der Fehlertext des Servers, und der Fokus springt auf das erste markierte Feld.
  - **Abweichung vom Baukasten** („Fehler bleiben bis zum Schließen“): Die Meldung weicht zusätzlich bei der ersten Eingabe im Formular, weil sie auf kleinen Bildschirmen sonst den Absendeknopf verdeckt. Die Markierung am Feld bleibt bis zum nächsten Absenden.
- **Vorbelegte Textfelder** (seit 0.31.1, Baustein `Textfeld.svelte`): Mehrzeilige Felder mit Inhalt vom Server nutzen den Baustein statt `<textarea>{…}</textarea>`. Sonst setzt die Seite beim Laden das Feld zurück, und was vorher getippt oder gescannt wurde, geht verloren. Ein Unit-Test verhindert den Rückfall.
- **Eingaben vor dem Laden** (seit 0.31.2, `src/lib/vorLaden.ts`): Was in irgendein Formularfeld getippt, gescannt oder gewählt wird, bevor die Seite interaktiv ist, merkt sich der Client-Hook `init` und setzt das Wurzel-Layout nach dem Hydrieren wieder ein, mit `input`- und `change`-Ereignis für die Bindungen; vorher erhält der Verlassen-Schutz das Ereignis `bestand-vor-eingabe` und merkt sich den Stand ohne die Eingabe. Werte, die der Browser selbst wiederherstellt (Zurück, Neuladen), werden nicht übernommen. Ausgenommen: Passwort-, Datei- und versteckte Felder sowie Mehrfachauswahl; nichts wird gespeichert. Danach trägt `<html>` das Merkmal `data-bereit`; Browser-Tests warten darauf, statt auf feste Zeiten.
- **Verlassen-Schutz** (seit 0.13.0, Baustein `VerlassenSchutz.svelte` im App-Layout, gilt für alle POST-Formulare):
  - „Geändert“ heißt: Der Inhalt weicht vom Stand vor der ersten Bedienung ab. Tippen und wieder Löschen fragt nicht.
  - Dialog „Seite verlassen?“ mit „Bleiben“ (vorausgewählt) und „Verlassen“; Escape bleibt. Gilt auch für die Zurück-Taste. Beim Schließen, Neuladen und bei fremden Seiten fragt der Browser selbst.
  - Gespeichert ist erst nach einer erfolgreichen Antwort; lehnt der Server ab, bleibt der Schutz.
  - Nicht geschützt: GET-Formulare (Filter, Suche, Scanfeld) und Formulare mit `data-ohne-schutz`. Scan-Seiten speichern jeden Scan sofort.

## Regeln aus der Praxis (seit 0.34.0)

Diese Regeln verhindern Fehler, die schon einmal aufgetreten sind.

1. **Eingaben vor dem Laden:** Vorbelegte Felder werden gebunden statt mit festem Wert gerendert (`Textfeld.svelte`); Eingaben vor dem Hydrieren setzt `vorLaden.ts` wieder ein. Browser-Tests warten auf `data-bereit` am `<html>` statt auf feste Zeiten.
2. **Prüfen wie die Datenbank:** Textlängen in Zeichen (Codepoints) zählen, Steuerzeichen außer Zeilenumbruch und Tab ablehnen – mit Meldung am Feld statt Serverfehler.
3. **Hinweise, die jede Person auslösen kann,** erzeugen keinen Push-Strom: solange ein Hinweis ungelesen ist, kommt kein neuer (`nurNeu`).
4. **`static/`:** keine Dateien mit Punkt am Anfang. Der Service Worker lädt nur Build-Dateien vorab, keine wachsenden Inhalte wie Bilder.
5. **Formular-Aktionen `?/name`** verwerfen die Adressparameter: Was danach gebraucht wird (z. B. ein Rücksprungziel), kommt mit der Antwort zurück.
6. **Texte mit Begriffen des Bereichs** (Handbuch, Neuigkeiten, Hinweise): keine Pronomen, die vom Geschlecht abhängen; Test mit anderen Begriffen in allen drei Geschlechtern.
7. **Jede neue Seite** bekommt ein Handbuch-Kapitel, jede bemerkbare Änderung einen Eintrag in den Neuigkeiten; Tests prüfen Aufbau, Verweise und den Abgleich mit dem CHANGELOG.
8. **Einstellungen je Person** (z. B. Darstellung) werden im Konto gespeichert und vom Server in die Seite geschrieben – nicht im Browser, keine Cookies.
9. **Schwebende und angeheftete Elemente** (Meldungen, Menüs) verdecken nie Bedienelemente oder das fokussierte Element; axe läuft auch mit geöffnetem Menü.
10. **Nachprüfung prüft auch Inhalte:** Bei Handbuch und Hilfetexten gleicht der unabhängige Prüfer jede Aussage mit dem Code ab.
11. **Rückmeldungen auf Aktionen** erscheinen in einem schwebenden Hinweis unten in der Mitte (am Handy über der unteren Leiste), nie nur oben auf der Seite. Erfolg mit Häkchen und Text, `role="status"`, verschwindet nach 6 Sekunden, bleibt bei Maus oder Fokus darauf stehen und hat „Schließen“. Fehler mit Ausrufezeichen und Text, `role="alert"`, bleiben bis zum Schließen oder zur nächsten Eingabe. Der Hinweis verdeckt nie das fokussierte Element, erscheint nicht im Druck, der Fokus bleibt, wo er ist. Scan-Seiten zeigen stattdessen „Letzter Scan“. Umgesetzt in `Meldungen.svelte` (seit 0.36.0): Seiten rufen `meldung(text, art)` aus `meldungen.svelte.ts`; Antworten auf Formulare (`meldung`, `message`, `fehler`, `errors.form`) übernimmt das Layout, keine eigene Meldung oben auf der Seite. Es steht immer nur die neueste Meldung.
12. **Systemhinweise wie „Neue Version“** erscheinen im selben schwebenden Bereich, bleiben bis „Neu laden“ oder „Später“ stehen und stehen unter Aktionsmeldungen; auf Scan-Seiten klein in der Kopfzeile. Neu geladen wird nie automatisch. Umgesetzt in `Meldungen.svelte` (seit 0.36.0).
13. **Dateiauswahl** (seit 0.38.0, `Dateiwahl.svelte`): nie das rohe Dateifeld des Browsers zeigen. Leer: gestrichelte Fläche mit „Foto wählen“ (Galerie bzw. Dateien) und, nur bei Touchbedienung (`pointer: coarse`), „Foto aufnehmen“ (öffnet die Kamera); am PC zusätzlich Ziehen und Ablegen, immer mit dem Knopf als Weg ohne Ziehen. Gewählt: Vorschau, Dateiname (gekürzt), Größe, „Anderes Foto“ und „Entfernen“. Typ und Größe prüft schon das Gerät (`dateiwahl.ts`, dieselben Werte wie der Server), Fehler am Feld mit `role="alert"`, Fokus auf „Anderes Foto“; der Server prüft trotzdem am Inhalt. Fehler vom Server markiert der Hauptknopf mit `data-feldfehler` und nennt ihn in seiner Beschreibung (`aria-describedby`), damit die schwebende Meldung nicht doppelt und der Fokus den Grund ansagt; nach einer neuen Wahl verschwindet der alte Serverfehler. Dateien ohne Typ lässt das Gerät durch, der Server entscheidet am Inhalt. Ablegen geht auf dem ganzen Feld (auch nach einer Wahl); von mehreren Dateien gilt die erste, mit Hinweis. Vor dem Einsetzen einer Datei (Ablegen, Kamera, Wahl vor dem Laden) merkt sich der Verlassen-Schutz den Stand (`bestand-vor-eingabe`). Hinweis darunter: was fotografiert wird (keine Personen), Formate, Höchstgröße, „Standortdaten werden entfernt“. Für andere Bilder (Logo) ohne „aufnehmen“ (`kamera={false}`), mit eigener Höchstgröße und eigenem Wort („Bild wählen“, „Anderes Bild“). Das echte Dateifeld bleibt im Formular: vor dem Laden sichtbar und ohne JavaScript bedienbar, danach versteckt; nach dem Zurücksetzen des Formulars ist die Auswahl leer.
14. **Segmentgruppen** (seit 0.39.0, Klasse `.segmente` in `app.css`): sich ausschließende Optionen mit wenigen Werten (Werkzeug, Dringlichkeit, Ansicht) nebeneinander statt untereinander. Als Optionsfelder (`<fieldset>` mit `<legend>`, Eingaben nur optisch versteckt, Fokusrahmen am Feld) oder als Knöpfe mit `aria-pressed` in einer benannten Gruppe; mindestens 44 px hoch, gewählt in der Akzentfarbe.
15. **Dichte Raster** (seit 0.41.0, Regalansicht eines Lagerblocks): Soll ein ganzer Lagerort auf einen Blick passen, dürfen Zellen bei Maus ab 1024 px kleiner als 24 px sein. Das ist eine Ausnahme zu WCAG 2.5.8 und nur mit einem gleichwertigen Weg auf derselben Seite erlaubt: einem Feld „hervorheben“, in dem Enter den ersten Treffer wählt. Touch (`pointer: coarse`) und schmale Fenster bekommen dieselben Zellen mit mindestens 42 px in aufklappbaren Zeilen. Tastatur: ein Tab-Stopp (erst nach dem Laden, ohne JavaScript bleibt jede Zelle ein Link), Pfeiltasten sowie Pos1 und Ende wechseln die Zelle. Jede Zelle hat einen Namen mit Zustand, dazu Treffer bzw. abgeblendet. Ein Klick wählt (`?fach=` in der Adresse). Das Raster nutzt ab 1024 px die ganze Breite des Fensters (seit 0.68.0); die Details stehen dort in einer flachen Leiste am unteren Fensterrand, ohne Auswahl gibt es keine. Sonst als Blatt von unten über der unteren Leiste; dort geht der Fokus ins Blatt. „Schließen“ und Esc geben den Fokus an die Zelle zurück. Leiste und Blatt verdecken die gewählte Zelle nie: Platz unter der Seite und `scroll-padding-bottom` in ihrer Höhe. Filter blenden nur ab, nichts verschwindet.
16. **Links** (seit 0.42.0, `app.css`): Die Linkfarbe hat gegen Text nur 2,4 : 1 (dunkel 1,8 : 1), Links im Fließtext brauchen deshalb ein zweites Zeichen (WCAG 1.4.1). Nach Art: **Im Text** dünne Linie mit 70 % Deckung (mindestens 3 : 1 zur Fläche) und 3 px Abstand, beim Darüberfahren und Fokus voll und 2 px. **Kennungen** (Träger, Fächer, Teile) als Pille `a.kenn` mit ›, ohne Linie, Rahmen beim Darüberfahren; mehrere nebeneinander in `.kenn-reihe` statt als Aufzählung im Satz. **Ganze Zeilen und Karten** ohne Linie, erkennbar an Fläche, fettem Titel und › (`.zeilen a.zeile`). **Pfad** oben grau ohne Linie, Linie beim Darüberfahren und Fokus; die aktuelle Stelle dunkel und halbfett, damit sie sich von den Links abhebt.
17. **Gliederung** (seit 0.42.0): Seite (`--bg`) etwas dunkler als Karten, Karten, Listen und Tabellen mit Rand `--rand-karte` und leichtem Schatten `--schatten-karte`, damit Bereiche sich abheben (vorher 1,07 : 1 zur Seite). Der Kartenrand selbst erreicht keine 3 : 1 (1,4 : 1 zur Seite) und ist nur Gliederung: klickbare Karten müssen an Titel und › erkennbar sein. Karten mit mehreren Inhalten bekommen eine Kopfzeile `.karte-kopf` (heller Streifen, Titel, rechts Zahl `.zahl-pille` oder Aktion); kurze Karten mit einer Aufgabe bleiben ohne. Tabellen und Zeilen bis an den Rand mit `.karte-voll`. Angaben als Raster (`.angaben-zeilen`): Bezeichnung klein, halbfett, Großbuchstaben, Linie zwischen den Paaren. Verläufe als Zeitleiste (`.zeitleiste`, `.wann`), neuester Eintrag gefüllt. Zebrazeilen in Tabellen erst ab fünf Zeilen. Feldränder (`--rand-feld`) halten 3 : 1 auch zum dunkleren Seitenhintergrund. Abstände: 24 px zwischen Bereichen, 20 px zwischen Karten, 12 px innerhalb.
18. **Branding** (seit 0.46.0): Produktmarke „Bestand“ mit Bildmarke „Fächer“ (`Marke.svelte`, Favicon, App-Symbole) in der Akzentfarbe. Betreiber-Branding nur über die Verwaltung bzw. Bereichseinstellungen, nie im Repository: **eine** Akzentfarbe für Knöpfe, Links, Fokus und Auswahl (mindestens 4,5 : 1, dunkle Variante abgeleitet, `lib/farbe.ts`) und je Bereich eine **Kennfarbe** nur als Kennzeichen (Punkt, Streifen; mindestens 3 : 1; immer mit dem Namen). Kein farbiger Kopf und keine farbigen Hauptknöpfe je Bereich. Sehr helle Farben nur als Fläche. Erfüllt eine Farbe den Kontrast nicht, zeigt die Eingabe die Messwerte und schlägt eine passende Farbe vor (`FarbWahl.svelte`); der Server prüft erneut. Eigenes Logo (seit 0.47.0) nur im Kopf statt der Bildmarke, 30 px hoch, höchstens 160 px breit (Handy 96 px), der Name „Bestand“ bleibt daneben; im dunklen Modus auf heller Kachel, weil Logos meist für helle Flächen gemacht sind. Favicon und App-Symbole bleiben die Bildmarke.
19. **Wahl als Kachel und Filter als Chips** (seit 0.48.0): Zwei bis vier gleichwertige Möglichkeiten mit kurzer Erklärung als Wahlkacheln (`.wahlkacheln` / `.wahlkachel`: Radio, Titel, Erklärung; gewählt mit Akzentrand und -fläche, Fokus an der Kachel), sonst Radio mit Text (`.wahl`). Radios und Checkboxen bekommen nie die Feldregel (`.feld input` gilt nur für Textfelder, mit `:where()` ohne höhere Spezifität). Filter einer Liste als Chips mit Zahl (Links, `aria-current`), wirken sofort und stehen in der Adresse; am Handy eine wischbare Zeile. Schnellwahl (Datum, Uhrzeit, zuletzt gewählt) als Knöpfe mit `aria-pressed` neben dem eigentlichen Feld, nie statt ihm.
20. **Listen-Muster** (seit 0.49.0 bei den Teilen, seit 0.50.0 auch bei Trägern, Mengenartikeln, Änderungsscheinen und Projekten; Merklisten nur mit Kopf, Zahlen und Leer-Zuständen, weil zwei Gruppen mit wenigen Listen keinen Filter brauchen):
    1. **Suche wirkt beim Tippen** (350 ms Pause), Auswahlfilter beim Wählen; der Fokus bleibt im Feld, die Adresse enthält nur gesetzte Filter, beim Tippen wird der Verlauf nicht gefüllt (`lib/listen.ts`, `use:autoAbsenden`, Felder mit `data-sofort`). Ohne JavaScript bleibt „Anzeigen“.
    2. **Häufigste Unterscheidung als Chips mit Zahl** (`Chips.svelte`); die Zahlen folgen allen anderen Filtern.
    3. **Häufige Filter sichtbar, seltene im Blatt** hinter „Filter“ mit Zahl (am Handy alle im Blatt); gesetzte Filter als entfernbare Chips mit „Alle Filter zurücksetzen“ (`GesetzteFilter.svelte`); unbekannte Werte erscheinen nicht.
    4. **Eine Zeile über der Liste:** Anzahl (Statusmeldung), „Sortieren“ (wirkt sofort), seltene Aktionen wie der CSV-Export unter „⋯“ (`MehrMenue.svelte`, Escape schließt).
    5. **Zeile:** Bild, Name, Kennung; Ort mit Fach und Träger als Kennungs-Links über der gestreckten Zeile (mindestens 28 px hoch, als Kennung im Text unter `--ziel`, WCAG 2.5.8 erfüllt); Status kompakt.
    6. **Lange Listen** in Schritten („Weitere N anzeigen“, „N von M“); danach steht der Fokus auf dem ersten neuen Eintrag.
    7. **Handy:** Karten statt Tabelle (ganze Karte ist der Link, der Ort daher ohne eigene Links), Chips wischbar, „Sortieren“ ohne sichtbares Wort.
    8. **Leere Liste:** bei Filtern „Suche und Filter zurücksetzen“, sonst der Weg zum Anlegen.
    9. **Mengen gegen eine Grenze** (Bestand gegen Mindestbestand, Typen im und außerhalb des Lagers) als schmaler Balken mit Text daneben; der Balken ist nur Zierde (`aria-hidden`), Zahl und Status stehen immer als Text. Mehrere Chip-Gruppen in einer `.chipzeile`.
21. **Formulare in der Reihenfolge der Arbeit** (seit 0.52.0, zuerst „Teil erfassen“ und „Teil ändern“): Abschnitte als Karten mit Nummer (`.abschnitte`, `.abschnitt-karte`, `.abschnitt-titel`) – erst was man in der Hand hat (Etikett, Foto), dann „Was ist es?“, dann „Wo steht es?“; selten Geändertes unter „Mehr“ mit Zusammenfassung der Werte im Aufklapper (öffnet sich bei einem Fehler darin). Kennungsfelder mit „Scannen“ (Kamera im Dialog, `ScanKnopf.svelte`, nur wenn das Gerät eine Kamera anbietet; Handscanner tippen ins Feld). Ein Wert aus wenigen (bis 6, Farben bis 12) als Chips (`ChipWahl.svelte`, Radio mit sichtbarem Chip, gewählt wie Segmente, „keine Angabe“ bei optionalen), mehr Werte als Auswahlliste. Mehrere aus vielen (Schlagworte) als Eingabe mit Vorschlägen (`SchlagwortWahl.svelte`, Combobox nach ARIA APG: Tippen filtert – Anfang vor Wortanfang vor enthalten, ohne Akzente und Bindestriche –, Pfeile wählen, Enter übernimmt ohne das Formular zu senden, Escape schließt, Rücktaste entfernt das letzte), gewählte als Chips mit „✕“, darunter „Häufig“ (die meistgenutzten); ohne JavaScript Kästchenliste. „Erfassen und nächstes“ für Serien: behält Art, Ort und Schlagworte, neues leeres Formular, Meldung mit der Kennung, Fokus aufs Etikett. „Zuletzt“: die letzten drei Orte, nur auf diesem Gerät (Browser-Speicher). Am PC rechts eine Vorschau, wie der Eintrag in der Liste erscheint.
22. **Einstellungen mit Übersicht und Unterseiten** (seit 0.55.0, zuerst Bereichseinstellungen): Startseite mit dem Stand der Einrichtung (Fortschritt, Links zu dem, was noch fehlt) und Kacheln je Thema (Zahl, kurze Vorschau, Hinweis als Pille: „leer“, „N Vorschläge“, „unvollständig“; ganze Kachel klickbar). Je Thema eine eigene Seite mit eigener Adresse; ab 1024 px links ein Seitenmenü (Gruppen, aktuelle Seite markiert, Zahl bzw. Punkt bei Offenem), darunter dient die Übersicht als Menü. Listen als Tabelle mit Verwendung; „Ändern“ (die ganze Zeile) und „+ anlegen“ öffnen eine **Bearbeiten-Fläche** (`.liste-flaeche`, `.bearbeiten-flaeche`) über die Adresse (`?art=`, `?merkmal=`, `?eintrag=`, `?neu`), ab 1100 px rechts neben der Liste, darunter darüber; der Fokus geht auf ihre Überschrift, „✕“ und „Abbrechen“ schließen. Auswahlwerte einzeln mit ↑ ↓ und ✕ (`WerteEditor.svelte`, ohne Ziehen; ohne JavaScript Textfeld), darunter „So sieht es beim Erfassen aus“.
