# Änderungen

Format: `## [X.Y.Z] – JJJJ-MM-TT` mit `### Neu`, `### Geändert`, `### Behoben`. Versionen nach SemVer.

## Unveröffentlicht

## [0.72.0] – 2026-12-23

### Neu

- Regalansicht: Ein Klick auf ein Fach listet unten gleich auf, was auf dem Träger bzw. lose im Fach liegt (Kennung und Bezeichnung, höchstens 30, dann „und N weitere“).
- Regalansicht: Summe der freien Plätze unter der Spalte „frei“.

### Behoben

- Einstellungen › Merkmale: Die Knöpfe für die Reihenfolge waren bei schmalem Fenster oder vielen Werten abgeschnitten.



## [0.71.0] – 2026-12-23

### Neu

- Zusammenstellungen: Teile, die zusammengehören, mit Nummer wie „1/8“ in Liste und Detailseite. Anlegen, ordnen, umbenennen und auflösen über „Zusammenstellungen“ auf der Seite der Teile (Rolle Bearbeiten und Bereichsverwaltung). Ein Teil gehört höchstens zu einer; ausgesonderte Teile zählen nicht mit.
- Transport anfragen: Hinweis, wenn von einer Zusammenstellung etwas fehlt, mit „Fehlende hinzufügen“. Die Anfrage bleibt trotzdem möglich.
- Das Wort „Zusammenstellung“ lässt sich je Bereich unter Einstellungen › Begriffe umbenennen.

### Datenbank

- Migrationen 0042 und 0043: Tabellen `item_group` und `item_group_member` mit Richtlinien.



## [0.70.0] – 2026-12-23

### Neu

- Änderungsscheine: beim Anlegen wählbar, wer eine Mail bekommt (Personen mit Rolle im Bereich, Postfächer, Verteiler; höchstens 10). Die Liste und die Vorauswahl pflegt die Bereichsverwaltung unter Einstellungen › Absender und Empfänger. Die Mail enthält weiter nur einen Link.
- Änderungsscheine: freiwilliges Datum „Fertig bis“, in der Liste und auf dem Schein, mit Hinweis „überfällig“. Legende zur Dringlichkeit: Sofort heute, Eilig innerhalb einer Woche, Normal ohne Frist.
- Änderungsscheine drucken, wahlweise mit Foto (ohne Verlauf und ohne Namen daraus). Merklisten zeigen und drucken auf Wunsch das erste Foto je Teil.

### Geändert

- Liste der Änderungsscheine: bei gleicher Dringlichkeit zuerst, was früher fertig sein soll.

### Datenbank

- Migrationen 0040 und 0041: Tabellen `repair_recipient` und `repair_order_recipient` mit Richtlinien, Spalte `repair_order.due_on`. Das bisherige Postfach der Werkstatt wird als vorausgewählter Empfänger „Werkstatt“ übernommen und in der alten Spalte geleert.



## [0.69.0] – 2026-12-23

### Neu

- Projekte an Teilen: beim Erfassen und Ändern wählbar, mehrere je Teil. Die Liste filtert danach, die Suche findet Titel und Kürzel; der CSV-Export hat eine Spalte dafür. „Erfassen und nächstes“ behält die Projekte.
- Kürzel (1 bis 8 Buchstaben oder Ziffern, eindeutig) und ein Datum je Projekt, auch bei gelieferten Projekten. Es pflegt die Bereichsverwaltung auf der Projektseite. Das Kürzel steht in Listen und auf dem Etikett eines Teils, nicht in der Kennung; auf dem Etikett höchstens drei, danach „+n“.
- Die Projektseite zeigt, wie viele Teile je Bereich zugeordnet sind.
- Verwaltung › Projekte und Terminplan: Name für das Datum, Vorgabe „Beginn“.

### Geändert

- Zusammenführen nimmt die Zuordnungen aller Bereiche mit, dazu Kürzel und Datum, wenn das gelieferte Projekt keine hat.

### Datenbank

- Migrationen 0037 bis 0039: Tabellen `item_project` und `project_label` mit Richtlinien. Gäste sehen beides nicht.

## [0.68.0] – 2026-12-23

### Behoben

- Suche in der Teile-Liste: findet jetzt auch Art, Schlagworte und Merkmale (stand in der Spezifikation, fehlte) und mehrere Wörter in beliebiger Reihenfolge. Zahlen in Maßen und Zahlenfeldern müssen genau stimmen. Gilt auch für den CSV-Export.

### Neu

- Einstellungen › Merkmale: Reihenfolge mit ↑ und ↓ festlegen; sie gilt beim Erfassen und auf der Detailseite. Neue Merkmale stehen am Ende.

### Geändert

- Regalansicht ab 1024 px über die ganze Breite des Fensters. Das gewählte Fach steht in einer Leiste am unteren Fensterrand statt in einer Spalte rechts; Esc oder „Schließen“ beendet die Auswahl. Tablet und Handy unverändert.
- Auf der Detailseite eines Teils und in der Regalansicht steht der Name des Trägertyps statt des allgemeinen Worts für Träger.
- „Mit dem Projekt aus dem Terminplan zusammenführen“ erscheint nur, wenn es Projekte aus dem Terminplan gibt.

### Datenbank

- Migration 0036: Schreibrecht auf die Reihenfolge der Merkmale (nur Bereichsverwaltung, bestehende Richtlinie), bisherige Reihenfolge fest nummeriert.

## [0.67.0] – 2026-12-23

### Neu

- Konten löschen: Der Worker löscht Gäste 30 Tage nach dem Ende ihres Zugangs, gesperrte Personen und Personen, die es in Entra nicht mehr gibt, nach 6 Monaten. System-Admins können gesperrte Personen und Gäste mit beendetem Zugang früher löschen.
- Täglicher Abgleich mit Entra, ob Konten noch bestehen (mit dem vorhandenen Leserecht).
- Platzhalter „Gelöschte Person“ in Verlauf, Protokoll und Rückmeldungen.

### Geändert

- Transporte und Änderungsscheine, die nie abgeschlossen wurden, verlieren die Namen nach derselben Frist wie abgeschlossene, gerechnet ab der letzten Änderung.
- Zuletzt genutzte Orte beim Erfassen werden nach dem Abmelden vom Gerät gelöscht.

### Datenbank

- Migration 0035: `person.disabled_at`, `person.entra_missing_since`. Bei schon gesperrten Personen beginnt die Frist mit dem Sperren laut Protokoll, sonst mit dem Update. Schon fällige Konten löscht der Worker beim ersten täglichen Aufräumen nach dem Update.

## [0.66.6] – 2026-12-22

### Geändert

- Neuigkeiten in der App für 0.66.2 bis 0.66.5 nachgetragen (Filter ohne Treffer, Darstellung auf schmalen Bildschirmen, Gäste ohne Wert und Änderungsdatum, Terminplan ohne Einrichtung).

## [0.66.5] – 2026-12-22

### Behoben

- Verwaltung › Personen: Die Chips stießen ohne Abstand an die Liste; Suche und Chips stehen jetzt im selben Listenkopf wie auf den übrigen Listen.

### Geändert

- Filter-Chips ohne Treffer werden ausgeblendet (außer dem ersten und dem gewählten), damit die Zeile seltener umbricht.

### Tests

- Neu: Bausteine stoßen nicht aneinander (Seitentest auf allen Seiten, Geräten, hell und dunkel).

## [0.66.4] – 2026-12-22

### Behoben

- „Umstieg von Gruppen“ auf Handy und Handscanner: die Tabelle lief über den Rand, jetzt je Zeile gestapelt.
- Verwaltungsübersicht: lange Hinweise in den Kacheln brechen um.
- Fachansicht im Lager auf schmalen Bildschirmen: „Wohin“ und „Auslagern“ liefen über die Karte, lange Orte verbreitern das Feld nicht mehr.
- Lange Bezeichnungen in Kartenlisten brechen um.
- Fehlende Abstände und Eckenrundung durch nicht vorhandene Variablen (`--abstand-5`, `--radius`).
- Suchfeld bei den Schlagworten im Stil der übrigen Felder.

### Geändert

- Abstände durchgehend aus der Skala (`--abstand-*`, neu `--einzug` für Aufzählungen); begründete Ausnahmen sind im CSS markiert.

### Tests

- Neu: Abstände nur aus der Skala und keine unbekannten CSS-Variablen (Vitest); nichts läuft aus seinem Element (Seitentest auf allen Seiten, Geräten, hell und dunkel); Seed mit absichtlich langen Texten.

## [0.66.3] – 2026-12-22

### Behoben

- Terminplan ohne Einrichtung gilt nicht mehr als Fehler: Ohne Feldzuordnung ruft der Worker nichts ab (nur den Probeabruf), die Seite zeigt statt der roten Meldung einen Hinweis, was fehlt. Bei leerem `TERMINPLAN_URL` steht dort „nicht eingerichtet“, und die alten Fehlschläge zählen nicht mehr. Unter „Betrieb“ und für `/health/betrieb` wartet der Terminplan dann auf die Einrichtung, statt eine Störung zu melden.
- Die rote Meldung nennt `TERMINPLAN_URL` und `TERMINPLAN_TOKEN` nur noch bei Verbindungs- oder Anmeldefehlern.
- `.env.example`: `TERMINPLAN_URL` leer statt einer Beispieladresse.

## [0.66.2] – 2026-12-22

### Geändert

- Gäste sehen am Teil keinen Wert und kein Änderungsdatum mehr und können nicht danach sortieren (das Datum verrät, wann ein Teil zuletzt bewegt wurde). Der Status bleibt sichtbar.

## [0.66.1] – 2026-12-22

### Geändert

- Protokoll der Anmeldung am Notfallzugang mit eigenem Kontingent.

## [0.66.0] – 2026-12-21

### Geändert

- Gäste sehen nur noch Einzelteile mit Angaben, Merkmalen, Schlagworten und Fotos: keinen Ort, keinen Verlauf, keine Mengenartikel, Lager, Träger, Transporte, Änderungsscheine und Projekte. Neue Tätigkeit `einsehen` (alle Rollen außer „Gast“); Migration 0034 sperrt die Daten auch in der Datenbank (`bestand_see_areas()`).

## [0.65.1] – 2026-12-21

### Geändert

- Protokollangaben der Anmeldung am Notfallzugang vereinheitlicht.

## [0.65.0] – 2026-12-21

### Neu

- „Verwaltung › Betrieb“ (nur lesen): je Aufgabe des Workers (Aufräumen, Notfall-Export, Terminplan, Mails und Mindestbestand, Bilder, Push) Zustand, letzter Lauf und letzter Erfolg; Version von App und Worker; Notfallzugang (eingerichtet, zuletzt genutzt, letzter Fehlversuch); Störungen unter „Zu tun“.
- `/health/betrieb` für die Überwachung (z. B. Zabbix): mit `BETRIEB_TOKEN` 200 oder 503 mit dem Zustand je Aufgabe, ohne Zeiten oder Inhalte. Neue Variable `BETRIEB_TOKEN` (`.env.example`, `docker-compose.yml`).

### Geändert

- Der Worker meldet Start, Herzschlag und jeden Lauf in `app_setting` (`betrieb.*`); das Aufräumen zählt gescheiterte Schritte.

## [0.64.0] – 2026-12-21

### Geändert

- Protokoll in Klartext („Rolle gegeben: Bearbeiten für …“), nach Tagen gruppiert, mit Filtern nach Art (mit Zahl), Zeitraum, Bereich und Suche nach Person oder Mail; Einzelheiten (Ereigniscode, Angaben, gekürzte Adresse) aufklappbar. 50 Einträge je Seite statt 200. Kein Export.

## [0.63.0] – 2026-12-21

### Neu

- Verwaltung neu geordnet: Seitenmenü am PC, Übersicht mit Kacheln in Gruppen (Zugang, Inhalte, Aussehen und Betrieb), je Kachel der Stand, oben „Zu tun“ (Bereich ohne Bereichsverwaltung, wiederholt fehlgeschlagene Terminplan-Abrufe, offene Rückmeldungen).
- Terminplan: „Probeabruf“ zeigt vor dem Speichern, wie das erste Projekt mit der Zuordnung aussähe und welche Felder leer bleiben; der Worker holt, übernimmt nichts.

### Geändert

- „Begriffe“ ist Teil von „Projekte und Terminplan“ (alte Adresse leitet weiter); die Feldzuordnung ist eingeklappt, solange es eine gibt.
- Bereiche als Tabelle mit Zahl der Personen und Bereichsverwaltung; Anlegen und Bearbeiten auf eigenen Seiten.
- Darstellung mit Reitern; die Anmeldeseite zeigt beim Tippen eine Vorschau.

## [0.62.0] – 2026-12-21

### Neu

- Gäste: Die Bereichsverwaltung lädt unter „Einstellungen › Personen und Rollen › Gast einladen“ Personen ohne Microsoft-Konto ein (Zugang höchstens 6 Monate, höchstens bis zur eigenen Bereichsverwaltung). Die App zeigt einen einmal gültigen Link (72 Stunden), den die Bereichsverwaltung selbst weitergibt; es geht keine Mail hinaus. Mit dem Link legt der Gast ein Passwort fest (mindestens 12 Zeichen) und verbindet eine Authenticator-App (QR-Code über bwip-js, Schlüssel zum Abtippen). „Zugang neu einrichten“ gibt einen neuen Link, das alte Passwort gilt dann nicht mehr.
- Anmeldung „Als Gast anmelden“ mit Mail, Passwort und Code; Bremse je Adressbereich und je Mail; Sitzung 2 Stunden ohne Aktivität, höchstens 12 Stunden und nie über das Ende des Zugangs.
- Rolle „Gast“: liest wie „Nur lesen“, sieht aber keine Namen anderer Personen und hat keine Exporte, Merklisten oder Belege (auch in der Datenbank gesperrt). „Verwaltung › Personen“ hat den Filter „Gäste“.

### Geändert

- Neue Tätigkeiten „exportieren“ und „merken“ (alle Rollen außer „Gast“). Migration 0033 (Rolle und Anmeldeart `gast`, `person.access_until`, Tabelle `guest_invite`, Richtlinien der Merklisten). Der Worker beendet Sitzungen von Gästen mit beendetem Zugang und löscht alte Einladungen.

## [0.61.0] – 2026-12-21

### Neu

- „Verwaltung › Umstieg von Gruppen“ (vorher „Rollen“): Vorschau je Bereich und Rolle, „Rollen übernehmen“ macht nach Rückfrage alle Rollen aus Entra-Gruppen zu Rollen in der App (unbefristet; vorhandene bleiben unverändert) und entfernt alle Zuordnungen. Protokoll `role.granted` (`quelle: gruppe`) und `roles.migrated`. Die Kachel erscheint nur, solange es etwas umzustellen gibt.

### Geändert

- Neue Zuordnungen Gruppe → Rolle lassen sich nicht mehr anlegen. System-Admins bleiben über die Admin-Gruppe in Entra (`GroupMember.Read.All` bleibt nötig).
- Handbuch: Rollen vergibt die Bereichsverwaltung.

## [0.60.0] – 2026-12-21

### Neu

- Rollen in der App: „Verwaltung › Personen“ (System-Admins, alle Bereiche) und „Einstellungen › Personen und Rollen“ (Bereichsverwaltung, eigener Bereich). Person suchen (bekannte Personen und Verzeichnis in Entra), Rolle geben mit optionalem „Gültig bis“, entziehen nach Rückfrage. Rollen aus Entra-Gruppen gelten weiter und werden angezeigt.
- Sicherungen: eigene und letzte Bereichsverwaltung nicht entziehbar; Vergabe von „Bereichsverwaltung“ meldet die App den System-Admins.
- System-Admins: Person sperren und entsperren, alle Sitzungen beenden; „Verlauf der Rechte“ je Person.
- Abgelaufene Rollen gelten sofort nicht mehr (auch in der Datenbank); der Worker löscht sie täglich (`role.expired`).

### Geändert

- Neue Anwendungsberechtigung `User.ReadBasic.All` in Entra für die Suche (siehe `docs/inbetriebnahme.md`). Migration 0032 (Spalten an `person_area_role`, Rollen-Funktionen mit Ablauf).

## [0.59.2] – 2026-12-21

### Geändert

- Neuigkeiten: zuerst die neuesten 5 Versionen, „Ältere anzeigen“ lädt je 10 nach (Stand in der Adresse, geht ohne JavaScript, Fokus auf die erste neue Version). Die Texte kommen vom Server statt im Programmcode der Seite.

### Behoben

- Untertitel der Neuigkeiten nennt den eingestellten Namen der Anwendung.

## [0.59.1] – 2026-12-20

### Behoben

- Träger lassen sich im Lager und in ihrer Liste auch nur über die Nummer finden („412“ oder „0412“ findet „KW-0412“); in der Liste genügt der Anfang der Nummer.

## [0.59.0] – 2026-12-20

### Geändert

- Handbuch kompakt: Startseite mit Suche, „Für dich wichtig“ und Kapiteltiteln; jedes Kapitel auf eigener Seite `/handbuch/<kennung>` mit Blättern. 18 statt 23 Kapitel, rund 40 % weniger Text; Grenzen im Test. Info-Symbole führen direkt zum Kapitel, frühere Kennungen und Sprungmarken leiten weiter.

## [0.58.0] – 2026-12-20

### Neu

- „Verwaltung › Darstellung“: Name der Anwendung und Kurzname unter dem App-Symbol. Gilt für Kopf, Anmeldeseite, Browser-Tab, Führung, Handbuch, Mail-Betreff, Push-Titel und Manifest (Audit `settings.app_name`).

### Geändert

- Manifest kommt vom Server statt aus `static/`; Offline-Seite ohne Namen.
- „Anmeldeseite ansehen“ in der Darstellung öffnet eine Vorschau (vorher Weiterleitung, weil angemeldet).
- Anmeldeseite: keine Version mehr; Link zum Notfallzugang nur, wenn Microsoft nicht eingerichtet ist oder die Anmeldung fehlschlug.

## [0.57.0] – 2026-12-20

### Neu

- Rückmeldung als Dialog über der Seite, mit Screenshot (am PC „Diesen Tab aufnehmen“, überall „Bild einfügen oder wählen“), Schwärzen über ein Raster ohne Ziehen und technischen Angaben (vorausgewählt, abwählbar, vorher sichtbar). Worker kodiert das Bild neu und entfernt Metadaten; Tabelle `feedback_image`, Spalte `feedback.technik`.
- Fehlernummer `F-XXXXXX` für unerwartete Serverfehler auf der Fehlerseite und im Server-Log.
- „Verwaltung › Rückmeldungen“: Vorschaubild, technische Angaben, „Angaben kopieren“.

## [0.56.0] – 2026-12-20

### Geändert

- Anmeldung neu: links eine Fläche in der Akzentfarbe mit Logo bzw. Bildmarke, Überschrift, Satz und Version, rechts die Karte mit großem Knopf „Mit Microsoft anmelden“ und Hinweis „Weiter zu Microsoft …“ nach dem Klick. Notfallzugang im selben Rahmen mit Hinweis auf das Protokoll. Am Handy steht die Fläche schmal oben.

### Neu

- „Verwaltung › Darstellung“: Abschnitt „Anmeldeseite“ mit Überschrift, Satz und Mailadresse für Fragen zum Zugang (öffentlich sichtbar, Audit-Log).

## [0.55.2] – 2026-12-20

### Behoben

- Basis-Image auf `node:26.15.1-alpine` festgelegt (Version und Digest), `engines.node` `>=26.15.1`, CI und Release mit Node 26.15.1.

## [0.55.1] – 2026-12-19

### Behoben

- Absender der Belege: Speichern steht jetzt im Audit-Log (`area.sender`, nur Zahl der Zeilen, nicht der Text).

## [0.55.0] – 2026-12-19

### Geändert

- Bereichseinstellungen neu: Übersicht mit Stand der Einrichtung und Kacheln, je Thema eine eigene Seite (Arten, Merkmale, Schlagworte, Prüfstatus, Orte außerhalb, Absender und Werkstatt, Begriffe und Kennfarbe), am PC mit Seitenmenü.
- Listen als Tabelle mit Verwendung; „Ändern“ und „+ anlegen“ in einer Fläche neben der Liste.
- Merkmalswerte einzeln mit Reihenfolge (↑ ↓) und Vorschau „So sieht es beim Erfassen aus“.
- Bereichswechsel behält die Unterseite der Einstellungen.

## [0.54.0] – 2026-12-19

### Geändert

- Detailseite eines Teils neu gegliedert: Fotos links (eines groß, Vorschauen zum Wechseln, „＋“), daneben die Karten „Wo“, „Eigenschaften“ und „Weitere Angaben“ mit „Ändern“ zum passenden Feld; „Etikett“ oben bei den Aktionen.
- Ort mit Links zu Träger und Fach, Schlagworte als Links in die gefilterte Liste (mit Gruppe), Notiz mit Zeilenumbrüchen, „zuletzt geändert“ im Kopf.

## [0.53.0] – 2026-12-19

### Neu

- Schlagwort-Gruppen; in der Liste je Gruppe ein Filter, mehrere Schlagworte zugleich.
- Fehlende Schlagworte beim Erfassen und Ändern vorschlagen (Bearbeiten) bzw. anlegen (Bereichsverwaltung).
- Eigene Einstellungsseite für Schlagworte: Vorschläge übernehmen, Gruppen pflegen, Zahl der Verwendungen, Zusammenführen.

### Geändert

- Datenbank: Tabelle `tag_group`, Spalten `group_id`, `proposed`, `proposed_by` an `catalog_entry`, GIN-Index auf `item.tag_ids`; Einfüge-Regel für Vorschläge.

## [0.52.0] – 2026-12-19

### Neu

- Teil erfassen und ändern in Abschnitten: „Etikett und Foto“, „Was ist es?“, „Wo steht es?“, selten Geändertes unter „Mehr“.
- Schlagworte als Eingabe mit Vorschlägen beim Tippen (mit Zahl der Verwendungen), gewählte als Chips, „Häufig“ mit einem Klick.
- Merkmale mit wenigen Werten als Chips, Farben als Farbfelder.
- „Scannen“ mit der Kamera für Etikett und Ort; „Zuletzt“ benutzte Orte auf diesem Gerät.
- „Erfassen und nächstes“ für Serien: Art, Ort und Schlagworte bleiben stehen.
- Vorschau beim Erfassen am PC.

## [0.51.0] – 2026-12-19

### Neu

- Kopf neu: Bereich mit Kennfarbe und eigener Rolle; den Schalter gibt es nur, wer Rollen in mehreren Bereichen hat, sonst steht dort nur der Bereich.
- Bereichsauswahl mit Kachel in der Kennfarbe, Rollen je Bereich und „Alle Bereiche im Überblick“; am Handy als Blatt von unten.
- Beim Wechsel des Bereichs bleibt die geöffnete Liste offen (wenn es sie im anderen Bereich gibt und die Rolle reicht).
- „?“ im Kopf öffnet das Handbuch; Konto als Kreis mit Initialen.

## [0.50.0] – 2026-12-19

### Neu

- Träger-Liste nach dem Listen-Muster: Typen als Karten mit Balken (Klick filtert), Zustand als Chips mit Zahl (Im Lager, Außerhalb, Bereit zum Einlagern), Suche beim Tippen, Typ als Auswahl, Fach als Link, Zahl der Teile und offener Transport je Träger; Export und Etiketten unter „⋯“.
- Mengenartikel: Suche beim Tippen, „Unter Mindestbestand“ als Chip mit Zahl, Bestand als Balken mit Strich beim Mindestbestand, Ort je Artikel; Export unter „⋯“.
- Änderungsscheine: Status als Chips mit Zahl (Nicht erledigt, Offen, In Arbeit, Erledigt, Alle) und „nur meine“; Anfang der Beschreibung und Teil als Link in der Zeile.
- Projekte: Suche beim Tippen, „Laufende“ und „Mit beendeten“ als Chips mit Zahl.
- Merklisten: Zahl je Gruppe, letzte Änderung je Liste, Leer-Zustände mit dem nächsten Schritt.

### Geändert

- Träger „außerhalb“ zählt (in Liste und Export) die zum Einlagern bereitgemeldeten nicht mehr mit; dafür gibt es „Bereit zum Einlagern“ (`wo=bereit`).

### Behoben

- Projekte: Der nächste Termin fehlte in der Liste immer.

## [0.49.0] – 2026-12-19

### Neu

- Teile-Liste nach dem neuen Listen-Muster: Suche wirkt beim Tippen, Status als Knöpfe mit Zahl und „Reparatur nötig“, gesetzte Filter einzeln entfernbar, Sortierung (Kennung, Bezeichnung, zuletzt geändert), Fach und Träger im Ort als Links, CSV-Export unter „⋯“, nach „Weitere anzeigen“ Fokus auf dem ersten neuen Eintrag.
- Gemeinsame Bausteine für Listen: `Chips`, `GesetzteFilter`, `MehrMenue`, `lib/listen.ts`.

### Geändert

- Bereichstrennung beim Lesen deutlich schneller: die lesbaren Bereiche werden einmal je Abfrage ermittelt statt je Zeile (gleiche Regel). Bei 20 000 Teilen lädt die Liste in etwa 0,15 statt 1,1 Sekunden.

## [0.48.0] – 2026-12-18

### Neu

- Transporte: Liste mit „Wartet auf dich“, Filtern mit Zahl (Offen, Wartet auf Antwort, Bestätigt, Abgeschlossen) und Gruppen nach Tagen (Überfällig, Heute, Morgen, Später); Kennungen als Links.
- Transport anfragen in vier Schritten mit Zusammenfassung: Kennungen per Scan oder Enter, sofort geprüft (Ort jetzt, ausgemustert, weitere offene Transporte); Ziel als Wahlkacheln, zuletzt gewählte Orte, Schnellwahl für Tag und Uhrzeit, „Fester Termin | Zeitraum“.
- Woche: sieben Spalten mit farbigen Blöcken; am Handy Tagstreifen und nur der gewählte Tag.
- Transport-Detail: Hinweis bei Vorschlag oder neuer Anfrage, Ablauf als Stufen, Antworten als Wahlkacheln, Angaben und Verlauf rechts.

### Behoben

- Radios und Checkboxen in Formularfeldern wurden wie Textfelder gezeichnet (breit, mit Rahmen) – betraf „Transport anfragen“, Transport-Antworten, Benachrichtigungen und Rückmeldung.
- Eingaben vor dem Laden: Behält Svelte einen Wert selbst (Feld mit Bindung), zählt der Verlassen-Schutz ihn jetzt trotzdem als Änderung.

## [0.47.0] – 2026-12-18

### Neu

- Verwaltung › Darstellung: eigenes Logo hochladen (JPEG, PNG oder WebP bis 2 MB, kein SVG). Der Worker kodiert es neu, entfernt Metadaten und verkleinert auf höchstens 640 × 160; im Kopf steht es statt der Bildmarke. Entfernen mit Rückfrage, beides protokolliert.

### Geändert

- Baustein Dateiwahl: Kamera abschaltbar, eigene Höchstgröße und eigenes Wort („Bild“ statt „Foto“).

## [0.46.0] – 2026-12-18

### Neu

- Bildmarke „Fächer“ im Kopf, als Favicon und App-Symbol.
- Verwaltung › Darstellung: eigene Akzentfarbe für die ganze App. Reicht der Kontrast nicht (4,5 : 1), zeigt die Seite die Messwerte und schlägt eine passende Farbe vor; die dunkle Variante leitet Bestand selbst ab.
- Kennfarbe je Bereich (Einstellungen › Bezeichnungen): Punkt in der Bereichsauswahl und Streifen unter dem Kopf, mit Prüfung auf 3 : 1 und Vorschlag.

## [0.45.0] – 2026-12-18

### Geändert

- Die Seite „Auslastung“ ist in der Lager-Übersicht aufgegangen: „Träger nach Typ“ steht als Tabelle unten im Lager, der Hinweis bei wenig freiem Platz oben. Der Menüeintrag entfällt, alte Links leiten aufs Lager weiter.

## [0.44.0] – 2026-12-18

### Geändert

- Seiten von Fach, Träger und Mengenartikel neu gegliedert: Kopf mit Zustand und Kennzahlen, Aktionen oben rechts, Karten mit Kopfzeile, rechts der Verlauf als Zeitleiste (zuerst fünf Einträge, dann „Alle anzeigen“). Auslagern mit „Wohin“ und Einlagern per Scan stehen jeweils in einer Zeile.

### Neu

- Die Seite eines Trägers zeigt unter „Darauf“, was auf ihm liegt, mit Status.
- Die Seite eines Fachs zeigt lose Teile und Mengenartikel im Fach und je Träger die Zahl der Teile.

## [0.43.0] – 2026-12-18

### Geändert

- Regalansicht am Handy nach Entwurf: eine kurze Kennzahlenzeile, drei Filter, die Suche hinter einer Lupe, die Farben aufklappbar unter der Liste, „Etiketten drucken“ und „Fächer bearbeiten“ nur am Seitenende. Jede Reihe zeigt zugeklappt einen Strich je Fach in der Farbe seines Zustands. Das Blatt unten ist kompakter.

## [0.42.0] – 2026-12-18

### Geändert

- Bereiche heben sich deutlicher ab: Seite etwas dunkler, Karten, Listen und Tabellen mit sichtbarem Rand und leichtem Schatten; Angaben als Raster mit kleiner Bezeichnung; Tabellen ab fünf Zeilen mit Zebrazeilen. Feldränder bleiben dabei bei mindestens 3 : 1.
- Links ruhiger: im Text eine dünne Linie mit Abstand, beim Darüberfahren voll; der Pfad oben ohne Linie. Neue Bausteine für Kennungen als Pille, Kopfzeilen von Karten und Verläufe als Zeitleiste.

## [0.41.0] – 2026-12-18

### Geändert

- Regalansicht eines Lagerorts: alle Fächer eines Lagerblocks als Raster (je Reihe eine Zeile, Ebenen nebeneinander) mit Farben und Legende, Filter und Feld zum Hervorheben; ein Klick zeigt das Fach mit Inhalt, letzten Bewegungen und „Auslagern“ bzw. „Einlagern“ daneben, am Handy als Blatt von unten. Am Handy und Tablet Reihen als aufklappbare Zeilen mit großen Kästchen. „Fächer bearbeiten“ und „Etiketten drucken“ stehen oben und sind unten zugeklappt.

## [0.40.0] – 2026-12-18

### Geändert

- Lager-Übersicht neu aufgebaut: Kennzahlen als eine Zeile (am Handy drei kleine Kacheln), Suche oben; Lagerorte als Karten mit freien Plätzen und einem Balken für belegt, frei und gesperrt; Lagerorte ohne Träger-Plätze zeigen abgelegte Teile, Mengenartikel und „unter Mindestbestand“. „Bereit zum Einlagern“ hat einen Knopf „Einlagern“. Träger außerhalb des Lagers sind nach Ort gruppiert; ein Klick zeigt die Liste dieses Orts.

## [0.39.0] – 2026-12-18

### Geändert

- Änderungsschein neu aufgebaut: zuerst das Foto in einem festen Rahmen, darunter Werkzeug (Nummer, Kreis, Pfeil, Stift) als Gruppe mit Hilfetext, Farben als runde Punkte, „Rückgängig“, „Alles entfernen“ (mit Rückfrage) und „Vollbild“ (deckt am Handy auch die untere Leiste, „Fertig“ oder Esc); am Handy ist der Rahmen hochkant; Texte je Nummer mit farbiger Marke. Danach Beschreibung und Dringlichkeit nebeneinander; der Hinweis sagt, dass die Werkstatt benachrichtigt wird.

### Behoben

- Schwebende Fehlermeldungen verdecken am Seitenende keine Knöpfe mehr.
- Änderungsschein: Bei einem Fehler (z. B. zu kurze Beschreibung) erschien „Nicht gefunden“ und die Eingaben waren weg. Jetzt bleibt die Seite mit allen Eingaben stehen und der Fehler steht am Feld.

## [0.38.0] – 2026-12-18

### Geändert

- Fotos wählen überall gleich (Teil erfassen, Foto am Teil hinzufügen, Änderungsschein): „Foto aufnehmen“ öffnet am Handy und Tablet die Kamera, „Foto wählen“ Galerie oder Dateien, am PC auch Hineinziehen. Danach Vorschau mit Name und Größe, „Anderes Foto“ und „Entfernen“. Falscher Dateityp oder zu große Datei wird sofort gemeldet.

### Behoben

- Am Handy ließ sich beim Teil kein vorhandenes Foto aus der Galerie wählen, weil sich nur die Kamera öffnete.
- Fehler beim Hochladen eines Fotos am Teil („Bitte ein Foto wählen.“) stehen jetzt am Feld.

## [0.37.0] – 2026-12-17

### Neu

- Führung beim ersten Anmelden: In wenigen Schritten zeigt Bestand, wo was ist – passend zu den eigenen Rollen. Jederzeit beenden (Esc) und über „Führung starten“ im Menü oben rechts neu starten.

## [0.36.0] – 2026-12-17

### Geändert

- Rückmeldungen wie „Gespeichert.“ oder Fehler erscheinen schwebend unten in der Mitte (am Handy über der unteren Leiste) statt oben auf der Seite – auch auf langen Seiten sichtbar. Erfolg verschwindet nach 6 Sekunden, Fehler bleiben bis zum Schließen oder zur nächsten Eingabe.
- „Neue Version“ erscheint im selben Bereich mit „Neu laden“ und „Später“; auf Scan-Seiten klein in der Kopfzeile.

## [0.35.0] – 2026-12-17

### Neu

- Darstellung im Menü oben rechts: „Automatisch“ (folgt dem Gerät), „Hell“ oder „Dunkel“. Die Wahl wird im Konto gespeichert, gilt auf allen Geräten und ist sofort da, ohne Aufblitzen.

## [0.34.0] – 2026-12-17

### Neu

- Handbuch im Menü oben rechts: Kapitel für die eigenen Rollen, in den Begriffen des Bereichs, mit Suche und „Alle Kapitel zeigen“. Jedes Kapitel sagt, wozu es da ist, und hat „So geht's“, „Begriffe“ und „Gut zu wissen“.
- Info-Symbole „i“ führen mit „Mehr im Handbuch“ zum passenden Kapitel (neuer Tab, Eingaben bleiben stehen).

## [0.33.0] – 2026-12-17

### Neu

- „Rückmeldung geben“ im Menü oben rechts: Fehler oder Idee an die IT schicken, mit Name und der Seite, von der man kommt.
- System-Admins bekommen dazu einen Hinweis und sehen die Rückmeldungen unter „Verwaltung › Rückmeldungen“; dort als erledigt markieren, wieder öffnen oder löschen. Erledigte werden nach 90 Tagen gelöscht.

## [0.32.0] – 2026-12-17

### Neu

- Seite „Neuigkeiten“ im Menü oben rechts: Was sich in Bestand ändert, in einfacher Sprache, das Neueste zuerst. Solange etwas Neues auf diesem Gerät nicht angesehen wurde, zeigen Konto-Knopf und Menü „neu“.

## [0.31.2] – 2026-12-17

### Behoben

- Auch einzeilige Felder, Auswahllisten und Optionen behalten, was vor dem fertigen Laden der Seite eingegeben oder ausgewählt wurde (z. B. Datum und Uhrzeit in „Transport anfragen“).

## [0.31.1] – 2026-12-17

### Behoben

- Was in „Transport anfragen“ (Träger und Teile, Bemerkung), „Änderungsschein anlegen“, „Lager einrichten“ und den Bereichseinstellungen in ein mehrzeiliges Feld getippt oder gescannt wurde, bevor die Seite fertig geladen war, ging verloren. Die mehrzeiligen Felder behalten die Eingabe jetzt.
- Nach dem Speichern in den Bereichseinstellungen zeigt das Feld „Werte“ eines Merkmals wieder die gespeicherten Werte statt eines leeren Felds.

## [0.31.0] – 2026-12-17

### Geändert

- Orientierung auf den übrigen Seiten: Startseite, Benachrichtigungen, Teil erfassen, Änderungsschein anlegen, Projekte, Träger, Stapler-Aufträge und die Verwaltung (Übersicht, Bereiche, Rollen, Protokoll, Terminplan) sagen unter der Überschrift, wozu sie dienen. Eine leere Typen-Liste erklärt, was ein Typ ist.

## [0.30.0] – 2026-12-17

### Geändert

- Handy und Handscanner im ruhigen Design: Scan-Aufgaben am Handy als eine Liste auf einer Fläche; der aktuelle Scan-Schritt steht in einer ruhigen Akzentfläche; Angaben eines Fachs als Zeilen auf einer Fläche (auch am PC); Auslagern-Formular mit Abstand zum Rand.

## [0.29.0] – 2026-12-17

### Geändert

- Einstellungen im ruhigen Design: ab Tablet quer stehen Gruppentitel und ihr Satz links, die Einstellungen rechts; Gruppen sind durch eine feine Linie getrennt. Jede Gruppe sagt jetzt in einem Satz, wo sie wirkt.

## [0.28.0] – 2026-12-17

### Geändert

- Fächerraster im ruhigen Design: jedes Fach zeigt seinen Zustand mit einem Punkt (frei, Träger, lose Teile oder Mengenartikel, gesperrt, überbelegt) und Text, eine Legende erklärt die Punkte; ab Tablet steht die Ebene links neben ihren Fächern. Belegte Fächer ohne farbigen Rand.
- Aufklappbare Abschnitte: Titel und Zusatz mit Abstand; Etiketten drucken als eigene Fläche unter den Reihen.

## [0.27.0] – 2026-12-17

### Geändert

- Lager im ruhigen Design: Überblick mit freien Plätzen, bereiten und außerhalb stehenden Trägern als Kennzahlen (am Handy drei kleine Kacheln nebeneinander); ab Tablet quer links Suche und Lagerorte, rechts was außerhalb wartet.

## [0.26.0] – 2026-12-17

### Geändert

- Teil-Detail nach dem ruhigen Design: Kennung über dem Namen, Status als Pille, Angaben als Zeilen auf einer Fläche mit dem Ort zuerst; ab Tablet quer zweispaltig mit Änderungsscheinen und Verlauf als Zeitleiste rechts.
- Status-Pillen nach den Richtlinien: „im Bestand“ grün, „außer Haus“ blau, „ausgesondert“ grau.

## [0.25.0] – 2026-12-16

### Geändert

- Ruhigeres Design: Listen und Abschnitte liegen auf einer Fläche mit feinen Linien, mehr Abstand zwischen Gruppen, ein gedämpfter Akzent, Status als Pille mit Punkt, Rückmeldungen als gedämpfte Fläche, Pfeile an aufklappbaren Abschnitten. Zähler in der Seitenleiste nur noch als leise Zahl.
- Kennungen in derselben Schrift wie der Text, mit gleich breiten Ziffern.

### Behoben

- Fehlende Leerzeichen in einigen Sätzen (Lager, Transporte, Warenliste).

## [0.24.0] – 2026-12-16

### Geändert

- Lager, Lagerort, Fach, Lager einrichten, Scannen, Transporte und Auslastung sagen unter der Überschrift, wozu die Seite dient. Leere Listen erklären, was dort hingehört.
- Scannen: Jede Kachel nennt den Zweck der Aufgabe und den Ablauf; auch die Aufgabe selbst nennt den Zweck.
- Lager einrichten: „Bezeichnung der Fächer“ mit Beispiel statt „Nummernschema“; Erklärungen („i“) zu Fassung und Art der Fächer, auch auf der Fachseite.

## [0.23.0] – 2026-12-16

### Geändert

- Einstellungen eines Bereichs nach Zweck gegliedert: Erfassen, Wohin es geht, Belege und Mails, Bezeichnungen. Jede Gruppe sagt, wo die Einstellungen wirken; jeder Abschnitt hat eine Kurzbeschreibung.
- Beim Anlegen einer Art zeigt eine Vorschau die erste Kennung.
- Klarere Beschriftungen: „Welche Größe wird erfasst?“, „Zur Auswahl anbieten“ statt „sichtbar“, Knöpfe mit Gegenstand, „Schlagworte“ statt „Tags“ (auch in Liste, Detail und Export).

### Neu

- Info-Symbol „i“ mit Erklärung in einer Blase, zuerst bei Aufbau der Kennung, Typ eines Merkmals und Pflicht beim Erfassen.

## [0.22.0] – 2026-12-16

### Neu

- Bezeichnungen je Bereich: Die Bereichsverwaltung benennt Teil, Träger und Änderungsschein unter „Einstellungen › Begriffe“ (Einzahl, Mehrzahl, Artikel). Der System-Admin benennt Projekt für alle Bereiche unter „Verwaltung › Begriffe“.
- Die Wörter erscheinen überall: Menüs, Überschriften, Knöpfe, Meldungen, Benachrichtigungen, Exporte, Notfall-Export und Belege.

### Geändert

- Einige Texte umformuliert, damit sie mit jedem Wort stimmen (z. B. „Kennung (Träger)“, „Typ angelegt“).

## [0.21.0] – 2026-12-16

### Geändert

- Listen für Teile, Mengenartikel, Träger, Transporte und Änderungsscheine: ab Tablet als Tabelle, am Handy als Karten; Status als farbige Pille mit Text.
- Kompakte Filterleiste; am Handy Suche, „Filter“ und „Anzeigen“, die Auswahlfelder öffnet „Filter“. „Filter aufheben“, wenn Filter gesetzt sind.
- Merklisten als Karten; Transporte mit Umschalter Liste/Woche.
- Tabellen, die waagerecht scrollen, sind per Tastatur erreichbar (auch im Protokoll).

## [0.20.0] – 2026-12-16

### Geändert

- Neuer Rahmen: kompakte Kopfzeile mit Bereichswahl, Benachrichtigungen und Konto-Menü; Seitenleiste mit Symbolen und Gruppen; am Handy Leiste unten mit Symbolen und hervorgehobenem Scannen, der Rest unter „Mehr“.
- Ein Bereich beginnt mit dem Bestand; mit nur einem Bereich führt die Startseite direkt dorthin. Die eigenen Rollen stehen im Konto-Menü.
- Zahl offener Änderungsscheine und heutiger Stapler-Aufträge in der Navigation.
- Neue Farben (Akzent, Grautöne, Status-Pillen) in hell und dunkel, Feldränder mit mindestens 3:1.

## [0.19.0] – 2026-12-15

### Neu

- Profile schalten Funktionen: Nur Bereiche mit dem Profil „Träger“ haben Träger, Auslastung, Transporte, Stapler-Aufträge, die Zoll-Warenliste und die Scan-Aufgaben mit Trägern. Teile, Mengenartikel, Lager, Merklisten, Lieferschein, Änderungsscheine, Etiketten, Export und „Status setzen“ hat jeder Bereich.
- Bereiche ohne Träger: Ort eines Teils ist nur ein Fach.

### Geändert

- Vorhandene Bereiche ohne Profil bekommen beim Update das Profil „Träger“, damit nichts verschwindet.
- Abschalten eines Profils blendet die Funktionen aus; die Daten bleiben und sind nach dem Wiedereinschalten wieder da.
- Übersicht eines Bereichs mit Kachel „Teile“; veralteter Hinweis entfernt.

### Behoben

- Anmeldung: große Anfragen ohne Sitzung werden abgewiesen, bevor sie gelesen werden.
- Ungültige Adresse eines Teils zeigt „Nicht gefunden“ statt eines Fehlers.
- Weiterleitung zur Anmeldung mit den Sicherheits-Headern.

## [0.18.0] – 2026-12-15

### Neu

- Änderungsscheine: auf der Seite eines Teils mit Beschreibung, Dringlichkeit und optional einem Foto mit Markierungen (Nummern per Tippen, Kreis, Pfeil, Stift) und Text je Nummer. Die markierte Fassung entsteht auf dem Server.
- Neue Rolle „Werkstatt“: sieht den Bereich und setzt den Status von Änderungsscheinen (offen, in Arbeit, erledigt).
- Hinweis an die Werkstatt in der App und Mail an das Postfach der Werkstatt (nur mit Link); Einstellung unter „Belege und Werkstatt“.
- Liste „Änderungsscheine“ im Bereich.

### Geändert

- Löschfrist: erledigte Änderungsscheine verlieren nach zwei vollen Geschäftsjahren die Namen.

## [0.17.0] – 2026-12-15

### Neu

- Belege als PDF aus einer Merkliste: Lieferschein und Zoll-Warenliste (für ein Carnet, mit Wert, Gewicht und Ursprungsland je Teil; Träger mit ihrer Ladung). Fehlende Angaben werden vorher angezeigt.
- Einstellungen › Belege: Absender im Kopf der Belege.

## [0.16.0] – 2026-12-15

### Neu

- Merklisten: Teile, Träger und Mengenartikel mit „Merken“ sammeln, eigene Listen je Bereich, mit dem Bereich teilen, drucken, „Transport anfragen“ für die ganze Liste.

### Geändert

- „Transport anfragen“ kann mehrere Kennungen vorbelegen.
- Listen ohne Änderung seit 12 Monaten werden gelöscht.

## [0.15.0] – 2026-12-15

### Neu

- Mindestbestand: Fällt der Bestand eines Mengenartikels darunter, bekommt die Bereichsverwaltung einen Hinweis in der App und eine Mail (einmal je Unterschreiten, höchstens einmal am Tag).
- Mengenartikel: Filter „nur unter Mindestbestand“ in Liste und CSV-Export.
- Mailversand über Microsoft 365 aus einem Funktionspostfach.

### Betrieb

- Neue Einstellungen `MAIL_SENDER` und `MAIL_ALLOWED_DOMAINS`; der Worker braucht das Entra-Zertifikat und das Senderecht in Exchange (siehe `docs/inbetriebnahme.md`).

## [0.14.0] – 2026-12-15

### Neu

- Löschfrist im Verlauf: Nach dem Geschäftsjahr eines Eintrags und zwei weiteren vollen Geschäftsjahren steht im Verlauf von Trägern, Teilen, Mengenartikeln und abgeschlossenen Transporten statt des Namens „–“. Die Einträge selbst bleiben.

### Betrieb

- Neue Einstellung `GESCHAEFTSJAHR_BEGINN` (MM-TT, Standard 01-01) für den Worker (siehe `docs/inbetriebnahme.md`).

## [0.13.1] – 2026-12-15

### Geändert

- Lehnt die App eine Eingabe ab, erscheint unten im Fenster „Nicht gespeichert – prüfe die markierten Felder.“ und der Cursor steht im ersten markierten Feld; die Meldung oben auf einzelnen Seiten entfällt.

## [0.13.0] – 2026-12-15

### Neu

- Ungespeicherte Eingaben in Formularen sind geschützt: Vor dem Verlassen der Seite fragt die App „Seite verlassen?“ („Bleiben“ vorausgewählt), beim Schließen oder Neuladen der Browser.
- Keine Abfrage ohne Änderung, nach dem Zurücknehmen einer Eingabe und nach erfolgreichem Speichern; lehnt der Server ab, bleibt der Schutz.

## [0.12.0] – 2026-12-15

### Neu

- Stapler-Aufträge für die Rolle „Transport“: große Karten aus bestätigten Transporten (holen bzw. einlagern), „Start“ führt in den Scan-Ablauf, ein falscher Träger wird abgewiesen.
- Sind alle Träger eines Transports erledigt, ist der Transport erledigt und die anfragende Person bekommt einen Hinweis.
- Hinweis, wenn ein Träger oder Teil in einem weiteren offenen Transport steht.
- Auf Handy, Tablet und Handscanner steht „Stapler“ für die Rolle „Transport“ in der unteren Leiste (neben Start, Teile, Scannen); die Übersicht liegt dann unter „Mehr“.

### Geändert

- Hinweise in der App und per Push gehen nur noch an Personen, die im Bereich eine Rolle haben.

## [0.11.0] – 2026-12-15

### Neu

- Web-Push auf Handy, Tablet, Handscanner und PC: auf der Seite „Benachrichtigungen“ je Gerät einschalten, „nur bis zum Abmelden“ (geteilte Geräte) oder „bleibt eingeschaltet“; Testhinweis; auf allen Geräten ausschalten.
- Push zeigt nur „Neuigkeiten zu …“, Klick öffnet die Seite.

### Betrieb

- Der Worker braucht `ORIGIN` und ausgehend https zu den Push-Diensten (siehe `docs/inbetriebnahme.md`).

## [0.10.0] – 2026-12-14

### Neu

- Transporte: Träger und Teile an einen Ort oder ins Lager anfragen, mit festem Termin oder Zeitraum; Antworten der Rolle „Transport“ (bestätigen, unter Vorbehalt, anderer Termin, erledigt); Vorschlag annehmen, Anfrage zurückziehen.
- Transporte als Liste und als Woche zum Blättern.
- „Transport anfragen“ auf der Seite eines Trägers bzw. Teils.
- Benachrichtigungen in der App: Glocke mit Zahl ungelesener, Seite „Benachrichtigungen“.

## [0.9.0] – 2026-12-14

### Neu

- Bestand lässt sich als App installieren (Handy, Tablet, Handscanner, PC) und startet schneller.
- Ohne Verbindung erscheint „Keine Verbindung“ statt einer Fehlerseite.
- Hinweis bei neuer Version mit „Neu laden“.

### Geändert

- Seitenwechsel ohne Verbindung zeigt „Keine Verbindung“ statt einer englischen Fehlermeldung.

## [0.8.0] – 2026-12-14

### Neu

- Export der Listen Teile, Mengenartikel und Träger als CSV für Excel, mit den gewählten Filtern („Als CSV exportieren“).
- Notfall-Export: täglich je Bereich eine CSV und ein PDF mit dem ganzen Bestand (Ort › Fach › Träger › Teil), 14 Tage aufbewahrt, ohne App lesbar. Verzeichnis auf dem Server über `NOTFALL_HOST_DIR`.

### Geändert

- `NOTFALL_EXPORT_DIR` in `.env.example` heißt jetzt `NOTFALL_HOST_DIR` (Verzeichnis auf dem Host).
- Text-Merkmale werden wie Bezeichnungen bereinigt (gleiche Schreibweise, keine unsichtbaren Zeichen).
- Größenfilter robuster bei Größen, die keine Zahl sind.

## [0.7.0] – 2026-12-14

### Neu

- Scannen: eigene Seite je Bereich mit den Aufgaben Einlagern, Auslagern, Beladen, Alles in einem und Status setzen.
- Kamera am Handy und Tablet oder Handscanner (Tastatureingabe mit Enter); Modus wird auf dem Gerät gemerkt.
- Großer „Letzter Scan“ grün oder rot, Ton und Vibration; der Bildschirm bleibt auf Scan-Seiten an.
- „Person wechseln“ auf jeder Scan-Seite für geteilte Geräte.
- Navigation im Bereich: „Scannen“.

### Geändert

- Sicherheitsrichtlinie (CSP) erlaubt WASM für die Code-Erkennung in Browsern ohne eingebaute Erkennung.

## [0.6.0] – 2026-12-14

### Neu

- Teile: erfassen mit fortlaufender Kennung oder vorhandenem Etikett, Merkmale der Art, Größe, Zustand, Status, Wert, Ursprungsland, Gewicht, Tags, Prüfstatus und Ort (Träger oder Fach für lose Teile). Liste mit Suche und Filtern, Detailseite mit Verlauf, Etikett je Teil.
- Fotos zu Teilen: werden neu kodiert, Metadaten (EXIF, GPS) entfernt; nur angemeldet sichtbar.
- Mengenartikel: Bestand je Fach, Zu- und Abgang mit Verlauf, Mindestbestand.
- Navigation im Bereich: „Teile“.

### Geändert

- Anfragen bis 16 MB (für Fotos); neues Volume `files` für die Dateiablage.

## [0.5.0] – 2026-12-14

### Neu

- Projekte aus dem Terminplan: Der Worker holt Projekte und Termine alle 5 Minuten (ohne Personennamen); nicht mehr gelieferte Projekte bleiben als beendet. Bei leerer oder stark geschrumpfter Antwort bleibt der alte Stand.
- Seite „Projekte“ mit Suche und kommenden Terminen, für alle Rollen.
- Projekte von Hand für Vorhaben, die noch nicht im Terminplan stehen; später mit dem Projekt aus dem Terminplan zusammenführen.
- Verwaltung › Terminplan: Stand, letzte Abrufe, „Jetzt abrufen“ und Feldzuordnung der Schnittstelle.

## [0.4.0] – 2026-12-14

### Neu

- Etiketten drucken als PDF: für einen Lagerblock (auch einzelne Reihen), eine Fläche, ein Fach, einen Träger oder alle Träger mit gleichem Anfang der Kennung. Format groß (150 × 100 mm) oder klein (62 × 29 mm), mit großer Nummer, QR-Code und Barcode.

## [0.3.0] – 2026-12-14

### Neu

- Seite „Einstellungen“ für die Bereichsverwaltung: Arten mit Größenart und Kennung (Vorsilbe + fortlaufende Nummer), Merkmale (Auswahl, Zahl, Text, Farbe, Maß, Ja/Nein) und die Kataloge Tags, Prüfstatus und Orte außerhalb. Einträge werden ausgeblendet statt gelöscht.
- Verwaltung › Bereiche: Name, Profile (Träger, Textil, Pflege) und aktiv ändern.

### Geändert

- Auslagern: Der Ort wird aus dem Katalog „Orte außerhalb“ gewählt statt frei eingegeben; frühere Angaben bleiben im Verlauf lesbar.
- Vorsilben von Trägern und Arten dürfen sich nicht überschneiden.
- Auswahlwerte von Farben: ungültige Farbcodes werden gemeldet statt in den Namen übernommen.

## [0.2.0] – 2026-12-14

### Neu

- Lager einrichten: Lagerblöcke mit Nummernschema aus Bausteinen (Reihe, Ebene, Platz; Zahl oder Buchstabe; Trennzeichen; Vorsilbe) mit Vorschau, Flächen mit Feldern, die sich umbenennen lassen (alter Name noch 90 Tage auffindbar).
- Fächer einzeln oder gemeinsam ändern: Art (Träger, Träger und lose Teile, lose Teile, Mengenartikel), Fassung, zulässige Trägertypen, Sperre.
- Trägertypen mit Größe, Maßen und Tragfähigkeit; Träger als Serie anlegen.
- Träger von Hand ein- und auslagern, mit Prüfung (gesperrt, nicht zulässig, Fach nur für Teile) und Rückfrage bei Überbelegung; „Bereit zum Einlagern“; Verlauf je Fach und Träger.
- Suche nach Fach oder Träger in jeder Schreibweise („7b3“ findet „07 B 03“).
- Seite „Auslastung“ mit freien Plätzen, Belegung je Lagerblock, Fläche und Ebene, Trägern nach Typ und freien Plätzen je Typ; Kachel auf der Startseite des Bereichs.
- Navigation im Bereich: Übersicht, Lager, Auslastung, Träger; unter 1024 px vier Einträge und „Mehr“.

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
