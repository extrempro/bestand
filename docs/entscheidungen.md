# Technische Entscheidungen

Neueste oben. Jeder Eintrag: Entscheidung, Grund, Version.

| Datum | Entscheidung | Grund | Version |
|---|---|---|---|
| 19.12.2026 | Neue Schlagworte von „Bearbeiten“ als Vorschlag, der sofort gilt, statt Freigabe vorher | beim Erfassen nicht warten müssen; die Bereichsverwaltung räumt mit „Übernehmen“ und „Zusammenführen“ auf; Grenzen in der Datenbank (nur eigene, ohne Gruppe) | 0.53.0 |
| 19.12.2026 | Schlagwort-Gruppen als eigene Tabelle, je Gruppe ein Filter | viele Schlagworte bleiben in der Liste überschaubar; eine Gruppe zu löschen ändert keine Teile | 0.53.0 |
| 17.12.2026 | Eingaben vor dem Hydrieren werden für alle Formularfelder im Client-Hook gemerkt und danach wieder eingesetzt; Merkmal `data-bereit` am `<html>` | Svelte setzt beim Hydrieren Serverwerte auch in einzeilige Felder zurück; eine Stelle für alle Seiten statt jedes Feld umzubauen | 0.31.2 |
| 17.12.2026 | Vorbelegte mehrzeilige Felder über den Baustein `Textfeld` (gebundener Wert) statt Inhalt im `<textarea>` | Svelte setzt beim Hydrieren den Inhalt eines `<textarea>` zurück; Eingaben und Scans auf langsamen Geräten gingen verloren. Gebundene Werte übernehmen, was schon im Feld steht | 0.31.1 |
| 16.12.2026 | Bezeichnungen je Bereich (Teil, Träger, Änderungsschein) in `area_document.terms`, Projekt global in `app_setting`; Grammatik über Artikel statt freier Satzbausteine, kein Genitiv | Bereiche nennen dieselben Dinge verschieden; Projekte gelten für alle Bereiche; drei Fälle mit Artikel reichen für alle Texte, Genitiv ließe sich nicht verlässlich bilden | 0.22.0 |
| 16.12.2026 | Server lädt Begriffe erst, wenn eine Meldung entsteht (`begriffeFuerBereich`) | keine zusätzliche Abfrage im Normalfall, Funktionen behalten ihre Schnittstelle | 0.22.0 |
| 15.12.2026 | Profile schalten Funktionen; Prüfung zentral in `areaFor` über die Route (Hook setzt `locals.feature`), nicht je Seite | eine Stelle für Laden, Aktionen und Endpunkte; Test stellt sicher, dass jede gesperrte Server-Datei `areaFor` nutzt | 0.19.0 |
| 15.12.2026 | Profil abschalten blendet aus, Daten bleiben; vorhandene Bereiche ohne Profil bekommen „Träger“ | kein Datenverlust, Pilot läuft ohne Nacharbeit weiter | 0.19.0 |
| 15.12.2026 | Freischaltung nur in der Anwendung, nicht per RLS | Funktionsumfang, keine Rechtegrenze; Rechte und Bereichstrennung bleiben in der Datenbank | 0.19.0 |
| 15.12.2026 | Neue Rolle „Werkstatt“ je Bereich: lesen und Status von Änderungsscheinen setzen | Werkstatt arbeitet in der App mit; Mail enthält nur einen Link | 0.18.0 |
| 15.12.2026 | Markierungen als Daten, markierte Fassung zeichnet der Worker (Ziffern als Pfade, ohne Schriftart) | kein fremdes Bild als „markierte Fassung“; Markierungen bleiben auswertbar; keine Schrift im Container nötig | 0.18.0 |
| 15.12.2026 | Änderungsschein nach dem Anlegen unveränderlich (nur Status) | Nachvollziehbarkeit für die Werkstatt; Korrektur über neuen Schein | 0.18.0 |
| 15.12.2026 | Belege aus einer Merkliste statt aus Transport oder Projekt | beweglich, ohne Grenze von 50 Positionen, ohne vorherige Zuordnung Teil → Projekt; dieselbe Vorlage später für Lieferungen | 0.17.0 |
| 15.12.2026 | Zoll-Warenliste ohne Träger und ohne Mengenartikel: Träger mit ihrer Ladung, Mengenartikel mit Hinweis ausgelassen | Wagen gehören nicht auf die Liste (Fachbereich); Mengenartikel haben weder Menge in der Liste noch Zollangaben | 0.17.0 |
| 15.12.2026 | Beleg per POST, PDF nicht gespeichert | freie Texte (Empfänger, Zweck) nicht in Adressen, Logs oder Datenbank | 0.17.0 |
| 15.12.2026 | Merklisten drucken über die Druckansicht des Browsers statt PDF | kein zusätzlicher Code auf dem Server; PDF-Belege kommen mit Etappe 4c | 0.16.0 |
| 15.12.2026 | Merklisten je Bereich, teilen nur mit dem ganzen Bereich, Löschen nach 12 Monaten ohne Änderung | einfach, passt zu den Rollen; persönliche Sammlungen bleiben nicht unbegrenzt liegen | 0.16.0 |
| 15.12.2026 | Mail über eine Ablage-Tabelle, die der Worker abarbeitet (wie Push), statt direkt aus der Anfrage | Wiederholung mit Wartezeit, kein Warten in der Oberfläche, ein Ort für Fristen und Protokoll | 0.15.0 |
| 15.12.2026 | Senderecht über RBAC für Anwendungen in Exchange statt Anwendungsberechtigung in Entra; zusätzlich Domains in der App erlaubt | Anwendungsberechtigung in Entra gälte für alle Postfächer; die Liste der Domains verhindert Mails nach außen auch bei Fehlkonfiguration | 0.15.0 |
| 15.12.2026 | Mindestbestand per Abgleich im Worker statt Trigger bei jeder Buchung | erfasst jeden Weg (Buchung, Änderung des Mindestbestands, später Import), keine Änderung an der Buchungsfunktion; Meldung höchstens einmal in 24 Stunden | 0.15.0 |
| 15.12.2026 | Löschfrist „nach 2 Geschäftsjahren“: Geschäftsjahr des Eintrags plus zwei volle Geschäftsjahre; Beginn des Geschäftsjahres per Umgebungsvariable | Einträge bleiben mindestens zwei volle Geschäftsjahre nachvollziehbar; der Beginn ist Sache des Betriebs und gehört nicht ins Repo | 0.14.0 |
| 15.12.2026 | Verlassen-Schutz vergleicht mit dem Ausgangsstand und endet erst nach erfolgreichem Speichern | keine Abfrage nach zurückgenommener Eingabe; Eingaben bleiben auch nach einer Ablehnung durch den Server geschützt | 0.13.0 |
| 15.12.2026 | Rolle „Transport“: „Stapler“ in der unteren Leiste statt „Übersicht“ | Staplerfahrer arbeiten am Handscanner; „Scannen“ muss unten bleiben, die Übersicht ist auch über den Pfad erreichbar | 0.12.0 |
| 15.12.2026 | Derselbe Träger bzw. dasselbe Teil in mehreren offenen Transporten: Hinweis statt Sperre | Termine verschieben sich oft; eine Sperre würde Anfragen blockieren, die später ohnehin passen | 0.12.0 |
| 15.12.2026 | Transport wird automatisch „erledigt“, wenn alle Zeilen über Stapler-Aufträge erledigt sind; Transporte mit losen Teilen nur von Hand | lose Teile werden nicht gescannt, ihr Abschluss lässt sich nicht nachweisen | 0.12.0 |
| 15.12.2026 | Push je Gerät mit Wahl „nur bis zum Abmelden“ (Standard, an die Sitzung gebunden) oder „bleibt eingeschaltet“ | geteilte Handscanner: keine Hinweise der vorigen Person; eigenes Diensthandy ohne tägliches Neueinschalten | 0.11.0 |
| 15.12.2026 | Push nur an bekannte Push-Dienste (Google, Mozilla, Apple, Microsoft) über https, ohne Weiterleitung | sonst könnte der Server beliebige Adressen aufrufen (SSRF) | 0.11.0 |
| 15.12.2026 | Versand im Worker aus der Tabelle der Benachrichtigungen (Spalte „Push ausstehend“) statt eigener Warteschlange | ein Weg für App und Push; Auffrischen sendet neu, kein Fluten | 0.11.0 |
| 15.12.2026 | VAPID-Schlüssel erzeugt die App selbst, privat mit `ENCRYPTION_KEY` verschlüsselt in `app_setting` | kein weiteres Geheimnis im Betrieb; ein Wechsel von `ENCRYPTION_KEY` erfordert neues Einschalten von Push | 0.11.0 |
| 14.12.2026 | Transport-Termine nicht in der Vergangenheit; je Person und Seite ein ungelesener Hinweis; 30 Anfragen bzw. Antworten je Person in 15 Minuten | Eingabefehler vermeiden; kein Fluten anderer Personen | 0.10.0 |
| 14.12.2026 | Transportziel aus dem Katalog „Orte außerhalb“ oder „ins Lager“; „von“ aus dem aktuellen Ort, bei der Anfrage als Text festgehalten | auswertbar, keine Tippvarianten; Herkunft bleibt nachvollziehbar, auch wenn sich der Ort ändert | 0.10.0 |
| 14.12.2026 | Antworten nur Rolle „Transport“, anfragen Bearbeiten und Bereichsverwaltung, annehmen nur die anfragende Person, zurückziehen sie oder die Bereichsverwaltung; Übergänge zusätzlich per Trigger | Rollentabelle der Spec; Regeln gelten auch bei Fehlern im Code | 0.10.0 |
| 14.12.2026 | Name der anfragenden bzw. antwortenden Person sichtbar für Bearbeiten, Transport und Bereichsverwaltung, nicht für „Nur lesen“ | Rückfragen nötig; Datensparsamkeit für reine Leser | 0.10.0 |
| 14.12.2026 | Benachrichtigungen schreibt nur der Server (Besitzer-Verbindung); lesen und als gelesen markieren nur die Person selbst (RLS); Text ohne Inhalte und Namen, Link nur auf eigene Pfade | Kap. 7; keine fremden Hinweise erzeugen oder lesen | 0.10.0 |
| 14.12.2026 | Web-Push mit `web-push` 4.0.0 (MPL-2.0) freigegeben, Umsetzung in Etappe 3b | keine selbstgebaute Kryptografie (ASVS); unverändert genutzt, Lizenz passt | 0.10.0 |
| 14.12.2026 | Service Worker speichert nur Build-Dateien und die Offline-Seite; kein Arbeiten ohne Verbindung | keine Bestandsdaten auf geteilten Geräten; Buchungen ohne aktuellen Stand würden zu Doppelbelegungen führen | 0.9.0 |
| 14.12.2026 | Neue Version: Service Worker sofort aktiv (`skipWaiting`), Hinweis „Neu laden“ statt automatischem Neuladen | keine alten Dateien nach dem Ausrollen; niemand verliert mitten im Scannen oder Erfassen Eingaben | 0.9.0 |
| 14.12.2026 | Kein `Clear-Site-Data` beim Abmelden | der Cache enthält keine Daten; der gemerkte Scanmodus des Geräts soll beim Personenwechsel bleiben | 0.9.0 |
| 14.12.2026 | Export als CSV (UTF-8 mit BOM, Semikolon) statt .xlsx | kein weiteres Paket; Excel öffnet die Datei direkt | 0.8.0 |
| 14.12.2026 | Zellen, die mit `=`, `+`, `-`, `@`, Tab oder Wagenrücklauf beginnen, bekommen ein führendes `'` | Schutz vor Formel-Injektion beim Öffnen in Excel (auch im Notfall-Export) | 0.8.0 |
| 14.12.2026 | Export für alle Rollen des Bereichs, mit den Filtern der Liste; jeder Export im Protokoll; höchstens 50 000 Zeilen | wer die Liste sieht, darf sie mitnehmen; nachvollziehbar, wer Bestandsdaten exportiert | 0.8.0 |
| 14.12.2026 | Notfall-Export im Worker täglich je Bereich als CSV und PDF in ein Host-Verzeichnis (Tagesordner, 14 Tage), ohne Namen von Personen | ohne App, Datenbank und Sicherung lesbar; Datensparsamkeit | 0.8.0 |
| 14.12.2026 | Excel-Import zurückgestellt | Spalten der vorhandenen Listen stehen noch nicht fest | 0.8.0 |
| 14.12.2026 | Code-Erkennung über die eingebaute `BarcodeDetector`-Schnittstelle; wo sie fehlt, `barcode-detector` 3.2.5 mit `zxing-wasm` 3.1.8 (Versionen fest), nur bei Bedarf geladen; die WASM-Datei liefert die App selbst aus | iOS und Firefox haben keine eingebaute Erkennung; kein Nachladen von fremden Servern (CSP bleibt `self`) | 0.7.0 |
| 14.12.2026 | CSP `script-src` um `'wasm-unsafe-eval'` erweitert | nötig zum Übersetzen der WASM-Erkennung; erlaubt kein `eval` für JavaScript | 0.7.0 |
| 14.12.2026 | Sitzungen auf geteilten Handscannern bleiben wie bisher (8 bzw. 12 Stunden); dafür „Person wechseln“ auf jeder Scan-Seite | Wunsch der Fachseite; Risiko: Buchungen unter dem Namen der vorherigen Person, wenn niemand wechselt | 0.7.0 |
| 14.12.2026 | Rechte je Scan-Aufgabe: Ein- und Auslagern mit Transport, Beladen, Alles in einem und Status nur mit Bearbeiten | Transport bewegt Träger, ändert aber keine Teile | 0.7.0 |
| 14.12.2026 | Kamerabilder werden nur im Browser ausgewertet, nie gespeichert oder gesendet; nur der erkannte Code geht an den Server | Datensparsamkeit, keine Bilder von Personen | 0.7.0 |
| 14.12.2026 | Kennungen (Suchschlüssel) im Bereich eindeutig über Träger, Fächer, Teile und Mengenartikel, geprüft per Trigger unter einer Sperre je Bereich; eigene Kennungen nur ASCII und nicht im Schema einer Art | ein Scan findet genau eines; keine Doppelgänger; fortlaufende Vergabe bleibt frei | 0.6.0 |
| 14.12.2026 | Mengenartikel buchen nur über `bestand_book_stock` (Bestand und Verlauf gemeinsam) | Bestand ohne Buchung oder Buchung ohne Bestand ist ausgeschlossen, auch für Transport | 0.6.0 |
| 14.12.2026 | Bildverarbeitung mit `sharp` 0.35.6 (feste Version); die mitgelieferte libvips steht unter LGPL-3.0 und bleibt eine austauschbare Bibliothek | Standard in Node, schnell, entfernt Metadaten; Lizenzhinweis im README | 0.6.0 |
| 14.12.2026 | Fotos: Upload unter zufälliger ID in `incoming/`, Worker kodiert neu (WebP) und legt nach SHA-256 ab; Original wird gelöscht; nur JPEG, PNG, WebP (am Inhalt geprüft) | keine Metadaten, kein Pfad aus der Anfrage, Bildbomben begrenzt (50 Mio. Bildpunkte) | 0.6.0 |
| 14.12.2026 | Worker fragt wartende Fotos alle 2 Sekunden ab (statt Warteschlange) | die App braucht dafür keinen pg-boss-Zugang; Fotos erscheinen nach wenigen Sekunden | 0.6.0 |
| 14.12.2026 | Kennung über die Funktion `bestand_next_number` (SECURITY DEFINER, prüft die Rolle) | Bearbeiten vergibt Nummern, ohne die Art ändern zu dürfen; keine doppelten Nummern bei gleichzeitigem Erfassen | 0.6.0 |
| 14.12.2026 | Teil liegt auf einem Träger **oder** in einem Fach für lose Teile (Prüfung in Code und Datenbank) | eindeutiger Lagerort, Fächer nur für Träger bleiben frei | 0.6.0 |
| 14.12.2026 | Feldzuordnung des Terminplans als Einstellung der IT statt fester Zuordnung im Code | Feldnamen der echten Schnittstelle ließen Rückschlüsse auf Betreiber und Branche zu (Repository öffentlich) | 0.5.0 |
| 14.12.2026 | Adresse und Zugang des Terminplans nur in der Konfiguration des Workers, nicht in der Oberfläche; nur https, keine Weiterleitungen | kein SSRF über die Oberfläche; Zugang nicht in der Datenbank | 0.5.0 |
| 14.12.2026 | Projekte von Hand für Vorhaben vor dem Terminplan; später Zusammenführen mit dem gelieferten Projekt | Werkstätten und Fundus brauchen Projekte oft Monate vor der Veröffentlichung | 0.5.0 |
| 14.12.2026 | Nicht mehr gelieferte Projekte bleiben als beendet; keine Personennamen aus dem Terminplan | Teile und Belege behalten ihr Projekt; Datensparsamkeit | 0.5.0 |
| 14.12.2026 | Projekte gelten für alle Bereiche; lesen jede Rolle, Projekte von Hand die Bereichsverwaltung irgendeines Bereichs (RLS `bestand_any_role`) | ein Projekt nutzt Teile aus mehreren Bereichen | 0.5.0 |
| 14.12.2026 | Etiketten mit `bwip-js` (QR, Code 128) und `pdfkit` (PDF), Versionen fest; QR-Codes als Vektorgrafik, nur Standardschriften | ein Paket für alle Codes ohne weitere Abhängigkeiten; genaue Maße in Millimetern statt Browserdruck; `pdfkit` ist 0.x, Updates nur mit Tests | 0.4.0 |
| 14.12.2026 | PDF der Etiketten in einem eigenen Thread der App (`worker_threads`), nacheinander, höchstens 3 wartend, statt im Worker-Container | ohne Dateiablage (kommt mit Etappe 2) gibt es keinen Weg, das Ergebnis aus dem Worker-Container auszuliefern; der Thread hält die App trotzdem reaktionsfähig. Mit der Dateiablage in den Worker-Container verlegen | 0.4.0 |
| 14.12.2026 | QR-Code und Barcode enthalten die Bezeichnung ohne Leerraum (z. B. „07B03“) | Suche findet jede Schreibweise; manche Handscanner geben Leerzeichen falsch weiter; kein zweites Nummernsystem | 0.4.0 |
| 14.12.2026 | Arten, Merkmale und Kataloge pflegt die Bereichsverwaltung; Profile und Aktiv-Schalter der Bereiche der System-Admin | Fachwissen liegt im Bereich; Freischalten von Funktionen bleibt zentral | 0.3.0 |
| 14.12.2026 | Kennung der Teile = Vorsilbe je Art + fortlaufende Nummer; Vorsilbe nach dem Anlegen fest und nicht gleich einer Trägervorsilbe | Scan eindeutig, gedruckte Etiketten bleiben gültig | 0.3.0 |
| 14.12.2026 | Orte außerhalb des Lagers als Katalog statt Freitext; Einstellungen werden ausgeblendet, nie gelöscht | Auswertbar (wo stehen Träger), keine Tippvarianten; Verlauf bleibt lesbar | 0.3.0 |
| 14.12.2026 | Einlagern sperrt das Fach mit einer Advisory-Sperre je Fach (statt Zeilensperre) | Die App-Rolle darf Fächer nicht ändern; zwei gleichzeitige Buchungen dürfen die Fassung nicht ohne Rückfrage überschreiten | 0.2.0 |
| 14.12.2026 | Bezeichnungen von Fächern sind im Bereich eindeutig nach Suchschlüssel (ohne Trennzeichen und führende Nullen) | Scan und Tippen finden genau ein Fach; Doppelte werden beim Anlegen abgelehnt | 0.2.0 |
| 14.12.2026 | Namen im Verlauf liest die Besitzer-Verbindung nach Personen-ID nach; die App-Rolle hat keinen Zugriff auf Personen | Personen bleiben außerhalb der RLS-Rolle, nur angezeigte Namen werden verknüpft | 0.2.0 |
| 14.12.2026 | Microsoft-Sitzung höchstens 12 Stunden (8 Stunden ohne Aktivität) | Sperren und Gruppenänderungen in Entra wirken spätestens am nächsten Arbeitstag; geteilte Handscanner | 0.1.0 |
| 14.12.2026 | Notfallzugang wird nur auf dem Server eingerichtet (Skript), Passwort zufällig, TOTP; kein Einrichtungslink in der App | kleinste Angriffsfläche, nur für die IT gebraucht | 0.1.0 |
| 14.12.2026 | Entra-Anmeldung der App mit Zertifikat statt Client-Secret | kein geteiltes Geheimnis in Umgebungsvariablen, Zertifikat als Docker-Secret | 0.1.0 |
| 14.12.2026 | Zugang nur mit Rolle in einem Bereich oder Admin-Gruppe; keine eigene Zugangsgruppe | eine Stelle für Rechte (Zuordnung Gruppe → Rolle) | 0.1.0 |
| 14.12.2026 | System-Admins sehen Bereichsdaten nur mit eigener Rolle | geringste Rechte; Verwaltung und Inhalte getrennt | 0.1.0 |
| 14.12.2026 | Zwei Datenbankrollen: Besitzer (Anmeldung, Verwaltung) und `bestand_app` mit RLS für Bereichsdaten; ohne `APP_DATABASE_PASSWORD` startet die App nicht | Bereichstrennung auch bei Fehlern im Code | 0.1.0 |
| 14.12.2026 | Worker und Notfall-Skript laufen ohne Build direkt aus TypeScript (Node entfernt die Typen); Code nutzt nur löschbare Typ-Syntax (`erasableSyntaxOnly`) | kein zweiter Build, gleicher Code wie die App | 0.1.0 |
| 14.12.2026 | Browser-Tests mit eigenem `e2e/package.json` gegen das gebaute Image | Testwerkzeuge nicht im App-Image | 0.1.0 |
| 26.12.2026 | Browser-Tests je Geräteprofil in einem eigenen CI-Job mit eigener Datenbank; bei reinen `docs/`-Änderungen im Pull Request übersprungen, auf `main` und täglich immer. Pflichtprüfung ist der Sammeljob `e2e` | kürzere Wartezeit im Pull Request, ohne Tests zu streichen | – |
| 14.12.2026 | Fachbegriffe nur in Konfiguration bzw. Datenbank; neutrale Namen im Code (`area`, `item`, `carrier`, `slot`, `delivery`) | öffentliches Repository; weitere Bereiche ohne neuen Code | 0.1.0 |
| 14.12.2026 | Ein Kern mit Bereichsprofilen (Träger, Textil, Pflege) statt getrennter Apps | gleiche Bausteine (Lagerorte, Scannen, Lieferungen, Änderungsscheine), ein Login | 0.1.0 |
| 14.12.2026 | Identifikation per QR-Code und Barcode; RFID zurückgestellt | Kosten und Geräte; Kennungen bleiben für RFID offen | 0.1.0 |
| 14.12.2026 | Merkmale je Bereich als JSONB, geprüft gegen eine Definition je Bereich; kein freies Merkmal-Wert-Modell | erweiterbar, aber Suche und Tests bleiben übersichtlich | 0.1.0 |
| 14.12.2026 | Lieferungen als gemeinsames Modul (intern, Reinigung, Leihe, Einsatz extern, Werkstatt) | ein Ablauf: packen, ausgeben, Rückgabe gegen die Liste | 0.1.0 |
| 14.12.2026 | Externe Empfänger erhalten nur PDF bzw. Mail, keinen Zugang | Schutzbedarf normal, keine Konten für Externe | 0.1.0 |
| 14.12.2026 | Keine Körper- oder Kopfmaße von Personen, keine Zuordnung Teil → Person | Datenschutz, Mitbestimmung | 0.1.0 |

## Akzentfarbe als Inline-Stylesheet (0.46.0)

Die Akzentfarbe des Betreibers steht in der Datenbank und wird vom Server als `<style id="akzent">` in jede ausgelieferte HTML-Seite geschrieben (nur geprüfte Hex-Werte aus `lib/farbe.ts`). Das ist nur möglich, weil `style-src` `'unsafe-inline'` erlaubt (wie schon für Sveltes Stile). Fällt `'unsafe-inline'` einmal weg, braucht der Block eine Nonce (`%sveltekit.nonce%`), sonst wird die Farbe still blockiert und es gilt das neutrale Blau.

## Unterabfragen in der Auswahl: Spalten der äußeren Tabelle mit Tabellennamen (0.50.0, 19.12.2026)

**Entscheidung:** In `sql`-Ausdrücken der Auswahl (`select({ … })`) einer Abfrage ohne Join schreiben Unterabfragen die Spalte der äußeren Tabelle ausdrücklich als `tabelle.spalte` (z. B. `stock_item.id`), nicht als `${stockItems.id}`.

**Grund:** drizzle schreibt Spalten in der Auswahl einer Abfrage ohne Join ohne Tabellennamen (`"id"`). Hat die Tabelle der Unterabfrage eine gleichnamige Spalte, bezieht Postgres sie auf diese – still falsch. So war in der Projektliste der nächste Termin immer leer (`e.project_id = "id"` traf `schedule_event.id`). In `where` und bei Abfragen mit Join schreibt drizzle den Tabellennamen dazu; die übrigen Stellen im Code sind deshalb richtig, wurden aber geprüft.

## Träger „außerhalb“ ohne die bereitgemeldeten (0.50.0, 19.12.2026)

**Entscheidung:** Der Filter `wo=aussen` der Träger-Liste (und ihr Export) zeigt nur Träger außerhalb, die nicht zum Einlagern bereitgemeldet sind; die bereitgemeldeten haben einen eigenen Filter `wo=bereit`.

**Grund:** In der Lager-Übersicht und in den Typ-Karten sind „außerhalb“ und „bereit“ schon getrennte Zustände; die Liste zählte bisher beide als außerhalb, die Chips hätten sonst nicht zur Übersicht gepasst. Links aus der Übersicht (`?wo=aussen`, `?ort=`) gelten unverändert.

## Bereichstrennung: lesbare Bereiche einmal je Abfrage (0.49.0, 19.12.2026)

**Entscheidung:** Die Lese-Richtlinien der Bereichstabellen prüfen `area_id = ANY ((SELECT bestand_read_areas())::uuid[])` statt `bestand_may_read(area_id)`.

**Grund:** `bestand_may_read` lief je Zeile (rund 12 µs); bei 20 000 Teilen kostete jeder Durchlauf etwa 240 ms, die Liste mit Zahlen über eine Sekunde. Als Teilabfrage ohne Bezug zur Zeile rechnet Postgres die Liste der Bereiche einmal (InitPlan). Die Regel ist dieselbe (aktive Person, aktiver Bereich, mindestens eine Rolle); ein DB-Test vergleicht beide für jede Person und jeden Bereich. Die Cast-Schreibweise ist nötig, weil `= ANY ((SELECT …))` sonst als Mengen-Vergleich gelesen wird.

**Nicht geändert:** Richtlinien mit Zusatzbedingungen (`area`, Merklisten) und alle Schreib-Richtlinien (`bestand_may` je Zeile, bei Einzelzeilen unkritisch).

