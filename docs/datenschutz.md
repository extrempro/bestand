# Datenschutz

Stand: Version 0.37.0 · 17.12.2026 (zuletzt: Führung beim ersten Anmelden). Grundlage: [`spec.md`](spec.md), Kapitel 11.

## Verarbeitung

| Daten | Zweck | Wer sieht es | Frist (Standard) |
|---|---|---|---|
| Name, Mail, Entra-Objekt-ID, Rollen je Bereich, letzte Anmeldung | Anmeldung, Rechte | System-Admins (Protokoll), die Person selbst | solange das Konto aktiv ist |
| Sitzungen (Hash des Tokens, Browserkennung, IP gekürzt auf /24 bzw. /48) | Sicherheit | niemand in der App | bis Ablauf bzw. Inaktivität, danach gelöscht (Worker, täglich) |
| Protokoll (Anmeldungen, Fehlversuche, Änderungen an Rechten, IP gekürzt) | Sicherheit, Nachvollziehbarkeit | System-Admins | 365 Tage, danach gelöscht (Worker, täglich) |
| Wer hat was gebucht, gepackt, beantwortet (ab 0.2.0: Ein- und Auslagern von Trägern mit Name und Zeit) | Nachvollziehbarkeit | alle Rollen des Bereichs, auch „Nur lesen“ (Spec Kap. 11) | Personenbezug nach 2 Geschäftsjahren entfernen |
| Unterschrift bei der Übergabe an Externe (Name + Bild) | Nachweis | Bearbeiten, Bereichsverwaltung | Abschluss der Lieferung + 1 Jahr |
| Adressbuch externer Empfänger (Ansprechperson, Funktionsadresse) | Versand | Bearbeiten, Bereichsverwaltung | bis Widerruf bzw. 2 Jahre ohne Nutzung |
| Fotos von Teilen (neu kodiert, ohne Metadaten wie EXIF und GPS; Hinweis „nur das Teil fotografieren“) | Erkennen, Schäden, Pflege | Rollen des Bereichs | mit dem Teil; entfernte Fotos löscht der Worker nach einem Tag |
| Verlauf der Teile und Mengenartikel (wer hat erfasst, umgelagert, gebucht; Name und Zeit) | Nachvollziehbarkeit | alle Rollen des Bereichs | Personenbezug nach 2 Geschäftsjahren entfernen (Worker, täglich; siehe unten) |
| Projekte und Termine aus dem Terminplan (ohne Personennamen: Leitung und Besetzung werden nicht übernommen) | Zuordnung, Reservierung | alle Rollen | solange das Projekt besteht |
| Wer ein Projekt von Hand angelegt, geändert oder zusammengeführt hat | Nachvollziehbarkeit | System-Admins (Protokoll) | 365 Tage |
| Transporte: wer angefragt, beantwortet, angenommen, zurückgezogen hat (Name und Zeit) | Rückfragen, Nachvollziehbarkeit | Bearbeiten, Transport, Bereichsverwaltung des Bereichs (nicht „Nur lesen“) | Personenbezug nach 2 Geschäftsjahren entfernen (Worker, täglich; siehe unten) |
| Push-Anmeldungen der Geräte (Adresse beim Push-Dienst, Schlüssel, Person, ggf. Sitzung, letzter Erfolg) | Push auf das Gerät | nur der Server; die Person sieht die Zahl ihrer Geräte | bis zum Abmelden bzw. Ablauf der Sitzung oder Ausschalten; entfernt, wenn das Gerät Push abmeldet, fünfmal scheitert, die Person gesperrt ist oder seit 180 Tagen kein Push ankam |
| Benachrichtigungen (Empfänger, kurzer Hinweis ohne Inhalte und Namen, gelesen ja/nein) | Hinweis auf Neuigkeiten | nur die Person selbst | gelesen 90 Tage, sonst 365 Tage (Worker, täglich) |
| Merklisten (Besitzerin, Name der Liste, gemerkte Teile, geteilt ja/nein) | Sammeln für Planung, Transport | die Besitzerin; geteilte Listen alle Rollen des Bereichs mit Namen der Besitzerin | bis zum Löschen, spätestens 12 Monate nach der letzten Änderung (Worker, täglich) |
| Belege (Empfänger und Zweck als freier Text, Absender des Bereichs) | Lieferschein, Zoll-Warenliste | wer den Beleg erstellt; Absender alle Rollen des Bereichs | Empfänger und Zweck nur im erzeugten PDF, nicht gespeichert; im Protokoll nur Art und Anzahl (365 Tage) |
| Änderungsscheine (wer angelegt und wer den Status geändert hat, Name und Zeit; Foto des Teils) | Auftrag an die Werkstatt, Nachvollziehbarkeit | alle Rollen des Bereichs | Personenbezug bei erledigten Scheinen nach 2 Geschäftsjahren entfernen (Worker); Foto mit dem Schein |
| Ausgehende Mails (Empfängeradresse, Betreff und Text ohne fachliche Inhalte: „Neuigkeiten zu …“ mit Link) | Hinweis per Mail (Mindestbestand) | niemand in der App; Protokoll nur mit Domain | gesendet bzw. gescheitert 30 Tage, dann gelöscht (Worker, täglich) |
| Zeitpunkt, zu dem die Führung beim ersten Anmelden beendet oder abgebrochen wurde (seit 0.37.0) | Führung nur einmal zeigen | niemand in der App (nur der Server) | mit dem Konto |
| Darstellung der Oberfläche (automatisch, hell, dunkel; seit 0.35.0) | Bedienung | nur die Person selbst (und der Server beim Ausliefern der Seiten) | mit dem Konto |
| Rückmeldungen (Name der Person, Art Fehler/Idee, freier Text, Seite, App-Version, Zeit, erledigt ja/nein; seit 0.33.0; seit 0.57.0 optional ein Bild, das die Person selbst aufnimmt oder wählt und vorher schwärzen kann, und abwählbare technische Angaben zu Browser und Gerät ohne Eingaben oder Seiteninhalt) | Fehler beheben, Ideen sammeln, Rückfragen | System-Admins | erledigte 90 Tage nach „erledigt“, dann gelöscht (Worker, täglich), Bild und Angaben mit der Rückmeldung (Bilddatei spätestens beim nächsten täglichen Aufräumen); offene bis zur Bearbeitung; Löschen von Hand jederzeit (Protokoll). Der Name bleibt sichtbar, auch wenn die Person deaktiviert ist; nur beim Löschen der Person bleibt die Rückmeldung ohne Namen |
| Wer welche Liste mit welchen Filtern exportiert hat | Nachvollziehbarkeit | System-Admins (Protokoll) | 365 Tage |

## Maßnahmen

- Keine Auswertung pro Person.
- Keine Körper- oder Kopfmaße von Personen, keine Zuordnung Teil → Person; Teile stehen bei der Verwendung im Projekt.
- Fotos werden neu kodiert, Metadaten (EXIF, GPS) entfernt; Hinweis „nur das Teil fotografieren“.
- Benachrichtigungen ohne fachliche Inhalte und ohne Namen anderer; das gilt auch für Mails.
- Mails nur aus dem Funktionspostfach und nur an erlaubte Domains (`MAIL_ALLOWED_DOMAINS`); der Mailinhalt wird über Microsoft 365 versendet.
- Service Worker (PWA): speichert auf dem Gerät nur Programmdateien und die Offline-Seite, keine Bestandsdaten, Fotos oder Namen.
- Push läuft über den Dienst des Browsers (Google, Apple, Microsoft oder Mozilla, ggf. außerhalb der EU). Der Hinweis ist Ende-zu-Ende verschlüsselt; der Dienst sieht nur Zeitpunkt, Größe und die Geräteadresse. Text ohne Inhalte und Namen. Push ist freiwillig und je Gerät abschaltbar. [OFFEN] Einordnung durch den Datenschutz (Drittland, Hinweis im Verzeichnis der Verarbeitungen).
- Exporte und Notfall-Export enthalten keine Namen von Personen (kein Verlauf). Der Notfall-Export liegt außerhalb der App; Zugriff regelt die IT auf dem Host (siehe `inbetriebnahme.md`).
- Kamera beim Scannen: Bilder werden nur im Browser ausgewertet, nicht gespeichert und nicht gesendet; an den Server geht nur der erkannte Code. Die Kamera läuft nur, solange die Scan-Seite im Kameramodus offen ist.
- Scans (Beladen, Status setzen, Ein- und Auslagern) stehen wie andere Buchungen mit Name und Zeit im Verlauf.

## Löschfrist im Verlauf (seit 0.14.0)

- Der Worker entfernt täglich den Namen aus dem Verlauf, wenn nach dem Geschäftsjahr des Eintrags zwei weitere volle Geschäftsjahre vorbei sind (also nach zwei bis drei Jahren). Der Eintrag selbst bleibt, angezeigt wird „–“.
- Betrifft: Bewegungen der Träger, Verlauf der Teile und Mengenartikel, erledigte Änderungsscheine (wie Transporte nach dem Abschluss), abgeschlossene Transporte (erledigt, zurückgezogen) mit anfragender Person und Verlauf. Bei Transporten zählt das Geschäftsjahr des Abschlusses, nicht das einzelne Ereignis (Namen bleiben dadurch eher länger). Offene Transporte behalten alle Namen.
- Jeder Lauf mit Änderungen steht im Protokoll (Stichtag und Anzahl je Tabelle, ohne Personen).
- Der Beginn des Geschäftsjahres kommt aus `GESCHAEFTSJAHR_BEGINN` (MM-TT, Standard 01-01).
- Nicht erfasst: freie Texte (Bemerkungen, Notizen). Wer dort Namen einträgt, sollte das vermeiden; eine Prüfung freier Texte gibt es nicht.

## Offen

- Transporte, die nie abgeschlossen werden (z. B. dauerhaft „unter Vorbehalt“), behalten die Namen ohne Frist. Fachlich klären: alte offene Transporte automatisch schließen oder regelmäßig zum Abschließen anzeigen.

- Abstimmung mit der Mitbestimmung (Buchungsverlauf, Unterschrift, ggf. Anmeldung an geteilten Geräten).
- Löschkonzept für die fachlichen Daten (Buchungsverlauf, Unterschriften, Adressbuch) mit den jeweiligen Etappen umsetzen; Sitzungen und Protokoll räumt der Worker seit Etappe 1a auf.
- Personen, die Entra entfernt oder sperrt, bleiben bis zum Abgleich (spätere Etappe) als Datensatz stehen; anmelden können sie sich nicht mehr.

### Bild und technische Angaben bei Rückmeldungen (seit 0.57.0)

- Ein Bild kann Daten anderer zeigen. Deshalb nimmt die App nur auf, was die Person auslöst (nur der eigene Tab, der Browser fragt), zeigt das Bild vor dem Senden an und lässt Felder schwärzen; gesendet wird nur das geschwärzte Bild. Der Worker entfernt Metadaten (EXIF/GPS). Sehen dürfen es nur System-Admins.
- Die Fehlerliste im Browser liegt nur im Arbeitsspeicher der Seite (kein Speichern im Browser) und geht nur mit, wenn die Person die technischen Angaben nicht abwählt.
- Das Server-Log zur Fehlernummer enthält Pfad, erste Zeile der Fehlermeldung und Stapelzeilen; bei Datenbankfehlern nur Code und Constraint, keine Eingaben.
- Fehlertexte aus dem Browser können fachliche Inhalte enthalten; deshalb sind die Angaben vor dem Senden sichtbar und abwählbar.

### Betrieb (seit 0.65.0)

- Der Worker legt je Aufgabe nur Zeiten, Zahlen und kurze Fehlercodes ab, keine Inhalte und keine Personen. „Verwaltung › Betrieb“ zeigt für den Notfallzugang nur, wann er zuletzt genutzt und wann zuletzt falsch versucht wurde (aus dem Protokoll, das System-Admins ohnehin sehen). `/health/betrieb` gibt nur Zustände heraus.

### Probeabruf des Terminplans (seit 0.63.0)

- Der Probeabruf legt nur Zahlen, das erste Projekt (Kennung, Titel, Untertitel, Kategorie, erster Termin mit Ort und Art) und die leeren Felder ab, keine Rohdaten. Was dort steht, bestimmt die Feldzuordnung: Wer sie einrichtet (System-Admins), ordnet keine Felder mit Personennamen zu – wie bei der normalen Zuordnung, deren Werte für alle sichtbar übernommen werden.

### Gäste (seit 0.62.0)

- **Neu gespeichert:** Name und Mail des Gastes (von der Bereichsverwaltung eingegeben), Ende des Zugangs, Passwort nur als Argon2id-Hash, TOTP-Schlüssel verschlüsselt, Einladung (Hash des Links, wer eingeladen hat, Ablauf, genutzt).
- **Wer sieht es:** System-Admins und die Bereichsverwaltung der Bereiche, in denen der Gast eine Rolle hat (Name, Mail, Rolle, Ablauf). Gäste selbst sehen keine Namen anderer Personen.
- **Was Gäste sehen (seit 0.66.0):** nur Einzelteile ohne Ort und Verlauf, seit 0.66.2 auch ohne Wert und Änderungsdatum, keine Transporte, Änderungsscheine oder Projekte. Was in Freitexten (Notiz, Beschreibung) steht, sieht ein Gast mit – dort keine Namen eintragen, wenn Gäste im Bereich sind.
- **Fristen:** Zugang höchstens 6 Monate. Danach gilt die Rolle nicht mehr und wird gelöscht (Worker), Sitzungen enden. Einladungen 30 Tage nach Ablauf oder Nutzung gelöscht. Das Gastkonto selbst (Name, Mail) bleibt für Protokoll und erneute Einladung; Gastkonten zu löschen gibt es noch nicht (offener Punkt).
- **Weitergabe:** Die App mailt nicht an Gäste; die Bereichsverwaltung gibt den Link selbst weiter.

### Rollen in der App (seit 0.60.0)

- Neu gespeichert: wer eine in der App vergebene Rolle vergeben hat und wann, dazu optional „gültig bis“. Wer Personen hinzufügt, legt eine Person mit Name, Mail und Entra-ID an, bevor sie sich zum ersten Mal anmeldet.
- Die Suche im Verzeichnis zeigt der Bereichsverwaltung und den System-Admins Name und Mail von Konten in Entra (so viel wie das Adressbuch in Outlook). Suchbegriffe und Treffer werden nicht gespeichert und nicht protokolliert.
- Die Seiten zeigen nur Rechte: keine letzte Anmeldung, keine Aktivität je Person, kein Export.
- Protokoll der Rechteänderungen wie das übrige Protokoll (365 Tage).

