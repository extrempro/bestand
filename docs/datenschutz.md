# Datenschutz

Stand: 23.12.2026. Beschreibt, welche Daten über Personen die Anwendung heute speichert, wozu, wer sie sieht und wann sie gelöscht werden. Grundlage: [`spec.md`](spec.md), Kapitel 11. Frühere Stände stehen in der Git-Historie, Änderungen der App in [`CHANGELOG.md`](../CHANGELOG.md).

Das Dokument ist eine technische Beschreibung. Es ersetzt weder die Datenschutzinformation für die Nutzenden noch den Eintrag im Verzeichnis der Verarbeitungstätigkeiten. Rechtsgrundlagen, Verantwortliche und Auftragsverarbeiter legt der Betreiber dort fest.

## 1. Grundsätze

- Keine Auswertung pro Person: keine Statistik, keine Aktivitätsübersicht, kein Export der Personenliste. Die letzte Anmeldung zeigt die App nicht an, nur „noch nicht angemeldet“.
- Keine Körper- oder Kopfmaße von Personen und keine Zuordnung Teil → Person. Teile stehen bei der Verwendung im Projekt.
- Namen in Verläufen dienen nur der Nachvollziehbarkeit und werden nach Frist entfernt (Abschnitt 4).
- Benachrichtigungen, Push und Mails enthalten keine fachlichen Inhalte und keine Namen anderer.
- Bereiche sind in der Datenbank getrennt. System-Admins sehen Inhalte eines Bereichs nur mit eigener Rolle darin.

## 2. Welche Daten, wozu, wer sieht sie, wie lange

Gelöscht wird, wo nicht anders angegeben, durch den Worker beim täglichen Aufräumen. „Alle Rollen“ heißt: alle Rollen des Bereichs außer Gast.

### Konto und Anmeldung

| Daten | Zweck | Wer sieht es | Frist |
|---|---|---|---|
| Name, Mail, Art der Anmeldung, Objekt-ID in Entra, Status (aktiv, gesperrt), System-Admin ja/nein | Anmeldung, Rechte | System-Admins; Bereichsverwaltung für Personen mit Rolle im eigenen Bereich und in der Suche beim Hinzufügen; die Person selbst ihren Namen | nach Ende des Zugangs, siehe Abschnitt 5 |
| Gesperrt seit, in Entra nicht mehr gefunden seit | Beginn der Löschfrist | System-Admins sehen, ab wann das Konto gelöscht wird | mit dem Konto; beim Entsperren bzw. Wiederfinden sofort |
| Zeitpunkt der letzten Anmeldung | erkennen, ob ein Konto schon genutzt wurde | niemand; sichtbar nur „noch nicht angemeldet“ | mit dem Konto |
| Rollen je Bereich, Herkunft (Gruppe oder App), wer sie wann vergeben hat, „gültig bis“ | Rechte | System-Admins; Bereichsverwaltung im eigenen Bereich | bis zum Entziehen; abgelaufene gelten sofort nicht mehr und werden täglich gelöscht |
| Sitzungen: Hash des Tokens, Browserkennung, IP gekürzt (/24 bzw. /48), Zeiten | Sicherheit | niemand in der App | beim Abmelden sofort, sonst nach Ablauf: höchstens 12 Stunden, ohne Aktivität 8 Stunden (Microsoft), 2 Stunden (Gäste), 30 Minuten (Notfallzugang) |
| Notfallzugang: Kennung, Passwort als Argon2id-Hash, TOTP-Schlüssel verschlüsselt | Anmeldung, wenn Microsoft ausfällt | Kennung im Protokoll: System-Admins; Geheimnisse niemand | mit dem Konto |
| Gastzugang: Passwort als Argon2id-Hash, TOTP-Schlüssel verschlüsselt, Ende des Zugangs | Anmeldung ohne Microsoft-Konto | Ende des Zugangs: System-Admins, Bereichsverwaltung; Geheimnisse niemand | mit dem Konto; Zugang endet nach höchstens 183 Tagen, eine neue Einladung kann ihn verlängern |
| Einladung eines Gastes: Hash des Links, wer eingeladen hat, Ablauf, genutzt | Gastzugang einrichten | den Link sieht nur die einladende Person, einmal | Link gilt 72 Stunden und einmal; der Eintrag wird 30 Tage nach dem Erstellen gelöscht |
| Darstellung (hell, dunkel, automatisch), Führung beendet am | Bedienung | nur die Person selbst | mit dem Konto |

### Arbeit im Bereich

| Daten | Zweck | Wer sieht es | Frist |
|---|---|---|---|
| Verlauf der Träger, Teile und Mengenartikel: wer hat wann erfasst, geändert, gescannt, umgelagert, gebucht | Nachvollziehbarkeit | alle Rollen | Name nach Abschnitt 4 entfernt |
| Transporte: wer hat angefragt, beantwortet, angenommen, erledigt, zurückgezogen | Rückfragen, Nachvollziehbarkeit | Namen: Bereichsverwaltung, Bearbeiten, Transport; die übrigen Rollen sehen den Transport ohne Namen | Name nach Abschnitt 4 entfernt, gerechnet ab der letzten Änderung |
| Änderungsscheine: wer hat angelegt, wer den Status geändert | Auftrag an die Werkstatt, Nachvollziehbarkeit | alle Rollen | Name nach Abschnitt 4 entfernt, gerechnet ab der letzten Änderung |
| Wer ein Schlagwort vorgeschlagen oder eine Einstellung der App zuletzt geändert hat | Nachvollziehbarkeit | niemand in der App | mit dem Konto |
| Fotos von Teilen und Änderungsscheinen | Erkennen, Schäden, Pflege | Fotos von Teilen alle Rollen und Gäste; Änderungsscheine alle Rollen | entfernte Fotos von Teilen nach einem Tag; sonst solange Teil oder Schein bestehen (Begründung in Abschnitt 8) |
| Merklisten: Besitzerin, Name der Liste, gemerkte Einträge | Planung | die Besitzerin; geteilte Listen alle Rollen mit Namen der Besitzerin | bis zum Löschen, spätestens 12 Monate nach der letzten Änderung oder mit dem Konto |
| Belege: Empfänger und Zweck als freier Text | Lieferschein, Zoll-Warenliste | wer den Beleg erstellt | nicht gespeichert, nur im erzeugten PDF |
| Absender für Belege | Belege | Bereichsverwaltung; der Absender steht auf jedem Beleg | bis zur Änderung; hier Funktionsangaben statt Personen eintragen |
| Empfänger von Änderungsscheinen (seit 0.70.0): Personen mit Rolle im Bereich, Postfächer und Verteiler mit Adresse | Auftrag an die Zuständigen; Mail nur mit Link | Namen und Bezeichnungen: alle Rollen außer Gästen; Adressen in der Oberfläche nur Bereichsverwaltung | in der Liste, bis die Bereichsverwaltung sie entfernt oder das Konto gelöscht wird; am Schein fallen Personen nach Abschnitt 4 weg. Postfächer: Funktionsadressen statt persönlicher eintragen |
| Freie Texte (Notizen, Bemerkungen, Beschreibungen) | fachliche Angaben | wer den Eintrag sieht; Notizen an Teilen auch Gäste | mit dem Eintrag; die App prüft sie nicht auf Namen, deshalb dort keine Namen eintragen |
| Projekte und Termine aus dem Terminplan (Titel, Untertitel, Kategorie, Zeiten, Ort, Art) | Zuordnung | alle Rollen | Projekte bleiben als „beendet“ erhalten; keine Felder mit Personennamen zuordnen (Abschnitt 6) |

### Hinweise und Rückmeldungen

| Daten | Zweck | Wer sieht es | Frist |
|---|---|---|---|
| Benachrichtigungen: Empfänger, kurzer Hinweis, gelesen am | Hinweis auf Neuigkeiten | nur die Person selbst | gelesene nach 90 Tagen, alle nach 365 Tagen |
| Push je Gerät: Adresse beim Push-Dienst, Schlüssel, Person, ggf. Sitzung, letzter Erfolg | Push auf das Gerät | niemand; die Person sieht die Zahl ihrer Geräte | beim Ausschalten; mit der Sitzung, wenn „nur bis zum Abmelden“ gewählt ist; wenn der Dienst das Gerät abmeldet oder fünfmal ablehnt; bei gesperrten Personen; nach 180 Tagen ohne Erfolg |
| Ausgehende Mails: Empfängeradresse, Betreff, Text („Neuigkeiten zu …“ mit Link) | Hinweis per Mail | niemand in der App | 30 Tage, beim Löschen des Kontos sofort |
| Rückmeldungen: Name, Art, freier Text, Seite, App-Version, Zeit; freiwillig ein Bild und technische Angaben | Fehler beheben, Ideen sammeln, Rückfragen | System-Admins | 90 Tage nach „erledigt“, Bild und Angaben mit der Rückmeldung; Löschen von Hand jederzeit; offene bleiben bis zur Bearbeitung |

### Protokoll und Betrieb

| Daten | Zweck | Wer sieht es | Frist |
|---|---|---|---|
| Protokoll: Anmeldungen und Fehlversuche, Änderungen an Rechten, Gästen und Einstellungen, Buchungen und andere Vorgänge im Bestand, Exporte (Liste und Filter), Belege (Art und Anzahl), Push ein/aus, Mails (nur Domain); jeweils mit Person (soweit bekannt), Zeit, IP gekürzt | Sicherheit, Nachvollziehbarkeit | System-Admins; keine Exportfunktion | 365 Tage |
| Fehlversuche ohne Anmeldung: eingegebene Mail (nur gültige Adressen) bzw. Kennung (nur vorhandene) | Angriffe erkennen | System-Admins (Protokoll) | 365 Tage |
| Bremse für Anmeldeversuche: Adressbereich, Mail bzw. Kennung | Schutz vor Ausprobieren | niemand; nur im Arbeitsspeicher | Zählfenster 15 Minuten, spätestens beim Neustart |
| Server-Log bei unerwarteten Fehlern: Fehlernummer, Pfad, erste Zeile der Meldung, Stapelzeilen; bei Datenbankfehlern nur Code und Constraint | Fehlersuche | IT auf dem Server | Ringpuffer, 3 Dateien je 10 MB und Container |
| Betriebsstand des Workers: Zeiten, Zahlen, kurze Fehlercodes | Überwachung | System-Admins; `/health/betrieb` nur mit Zugangsschlüssel und nur Zustände | wird überschrieben; ohne Personenbezug |

## 3. Was auf dem Gerät liegt

- **Cookies:** ein Sitzungs-Cookie (bis zum Abmelden, höchstens 12 Stunden) und während der Microsoft-Anmeldung ein Cookie für den Ablauf (10 Minuten). Beide sind technisch notwendig. Keine Cookies für Analyse oder Werbung.
- **Lokaler Speicher des Browsers:** Scan-Modus (Kamera oder Handscanner), zuletzt gesehene Version der Neuigkeiten und je Bereich die drei zuletzt beim Erfassen genutzten Orte. Keine Namen von Personen. Die Orte löscht die Anmeldeseite, also nach dem Abmelden oder wenn die Sitzung abgelaufen ist. Scan-Modus und Version bleiben auf dem Gerät.
- **Service Worker:** nur Programmdateien und die Offline-Seite, keine Bestandsdaten, Fotos oder Namen.
- **Fehlerliste für Rückmeldungen:** nur im Arbeitsspeicher der geöffneten Seite.
- **Kamera beim Scannen:** Bilder werden nur im Browser ausgewertet, nicht gespeichert und nicht gesendet. An den Server geht nur der erkannte Code. Die Kamera läuft nur, solange der Kameramodus offen ist.

## 4. Namen aus Verläufen entfernen

- Der Worker entfernt den Namen, wenn nach dem Geschäftsjahr des Eintrags zwei weitere volle Geschäftsjahre vorbei sind, also nach zwei bis drei Jahren. Der Eintrag selbst bleibt, angezeigt wird „–“.
- Betroffen sind der Verlauf der Träger, Teile und Mengenartikel, Transporte und Änderungsscheine.
- Bei Transporten und Änderungsscheinen zählt die letzte Änderung, nicht das einzelne Ereignis. Das gilt auch für Vorgänge, die nie abgeschlossen werden.
- Den Beginn des Geschäftsjahres legt `GESCHAEFTSJAHR_BEGINN` fest (MM-TT, Standard 01-01).
- Jeder Lauf mit Änderungen steht im Protokoll, nur mit Stichtag und Anzahl je Tabelle.
- Nicht erfasst sind freie Texte.
- Sicherungen enthalten gelöschte Daten und Namen weiter, bis sie nach ihrer eigenen Frist gelöscht werden. Diese Frist legt der Betreiber fest.

## 5. Konten löschen

Der Worker löscht Konten beim täglichen Aufräumen:

| Konto | Frist |
|---|---|
| Gast | 30 Tage nach dem Ende des Zugangs; gesperrte Gäste 6 Monate nach dem Sperren |
| gesperrte Person | 6 Monate nach dem Sperren |
| Person, die es in Entra nicht mehr gibt | 6 Monate, nachdem der tägliche Abgleich das festgestellt hat |

- **Von Hand:** System-Admins können gesperrte Personen und Gäste mit beendetem Zugang früher löschen.
- **Was gelöscht wird:** Name, Mail, Objekt-ID, Rollen, Sitzungen, Zugangsdaten, Einladungen, Push, Benachrichtigungen, Merklisten (auch geteilte) und Mails an die Person. Ihre Mailadresse verschwindet auch aus Fehlversuchen im Protokoll.
- **Was bleibt:** Einträge in Verlauf, Protokoll und Rückmeldungen. Statt des Namens steht dort „Gelöschte Person“, für alle gleich und ohne Nummer, damit sich die Einträge keiner Person mehr zuordnen und nicht untereinander verknüpfen lassen. Freie Texte bleiben unverändert. Wer etwas getan hat, lässt sich danach auch bei einem Vorfall nicht mehr feststellen.
- **Ausnahme:** Solange Rollen noch aus Entra-Gruppen kommen, bleiben gesperrte Konten bestehen, die es in Entra noch gibt. Mit dem Konto fiele die Sperre weg, und die Person könnte sich wieder anmelden.
- **Nur in Entra deaktiviert:** Das erkennt die App nicht, weil sie dafür mehr Leserechte bräuchte. Solche Personen sperren System-Admins in der App.
- **Notfallzugänge** werden nicht automatisch gelöscht; hier Funktionsangaben statt Personen eintragen.
- Jede Löschung steht im Protokoll, nur mit dem Grund.

## 6. Andere Systeme

| System | Was die App überträgt oder liest | Hinweis |
|---|---|---|
| Microsoft Entra ID und Graph | liest bei der Anmeldung Name, Mail, Objekt-ID, Kontostatus und Gruppen der Person; sucht beim Hinzufügen von Personen nach Name oder Mail; fragt täglich je Objekt-ID, ob es das Konto noch gibt | Name und Mail werden bei jeder Anmeldung aktualisiert. Die Suche zeigt höchstens 10 Treffer mit Name und Mail; Suchbegriffe und Treffer werden in der App nicht gespeichert und nicht protokolliert |
| Microsoft 365 (Mail) | Empfängeradresse, Betreff, Text mit Link | nur aus dem Funktionspostfach, nur an Domains aus `MAIL_ALLOWED_DOMAINS`, ohne Kopie in „Gesendete Elemente“. An Gäste mailt die App nicht; den Einladungslink gibt die Bereichsverwaltung selbst weiter |
| Push-Dienst des Browsers (Google, Apple, Microsoft, Mozilla) | Hinweis Ende-zu-Ende verschlüsselt | der Dienst sieht Zeitpunkt, Größe und Geräteadresse, möglicherweise außerhalb der EU. Freiwillig und je Gerät abschaltbar |
| Terminplan-Schnittstelle | nur lesen: Projekte und Termine | die Feldzuordnung richten System-Admins ein und ordnen keine Felder mit Personennamen zu. Der Probeabruf speichert nur Zahlen, das erste Projekt und die leeren Felder, keine Rohdaten |

Exporte aus der App und der tägliche Notfall-Export enthalten keine Namen von Personen und keinen Verlauf; freie Texte können trotzdem Namen enthalten. Der Notfall-Export liegt außerhalb der App und wird 14 Tage aufbewahrt; den Zugriff regelt die IT auf dem Server (siehe [`inbetriebnahme.md`](inbetriebnahme.md)).

## 7. Schutzmaßnahmen

- **Fotos:** Die App kodiert sie neu und entfernt alle Metadaten (EXIF, GPS); das Original wird danach gelöscht. Beim Hochladen steht der Hinweis, nur das Teil und keine Personen zu fotografieren.
- **Gäste:** sehen nur Einzelteile mit Angaben und Fotos, ohne Ort, Wert, Änderungsdatum und Verlauf. Sie sehen keine Namen anderer Personen und keine Transporte, Änderungsscheine oder Projekte.
- **Rückmeldungen mit Bild:** Die Person wählt das Bild selbst oder nimmt es nach Rückfrage des Browsers auf, sieht es vor dem Senden und kann Stellen schwärzen. Gesendet wird nur das geschwärzte Bild. Der Server entfernt die Metadaten.
- **Technische Angaben zu Rückmeldungen:** vor dem Senden sichtbar und abwählbar. Sie enthalten Angaben zu Browser, System, Bildschirm, Sprache und Zeitzone und die letzten Fehler, keine Eingaben und keinen Seiteninhalt. Fehlertexte aus dem Browser können in Einzelfällen fachliche Inhalte enthalten.
- **Sperren:** System-Admins können Personen sperren. Das beendet alle Sitzungen, Push endet ebenfalls. Der Name bleibt in Verläufen und Rückmeldungen sichtbar, bis das Konto gelöscht wird (Abschnitt 5).
- **Speicherung:** Dateien liegen auf einem Volume, das der Betreiber auf dem Host verschlüsselt; die App verschlüsselt sie nicht selbst.
- Weitere technische Maßnahmen stehen in [`sicherheit.md`](sicherheit.md).

## 8. Offene Punkte

**In der App zu lösen**

- **Auskunft:** Es gibt keine Funktion, die alle Daten zu einer Person zusammenstellt.

**Bewusst ohne Frist**

- **Fotos von Teilen und Änderungsscheinen** bleiben, solange der Eintrag besteht. Sie zeigen das Teil und keine Personen (Hinweis beim Hochladen), und Metadaten werden entfernt. Zeigt ein Foto doch eine Person, wird es von Hand entfernt.

**Vom Betreiber zu klären**

- Abstimmung mit der Mitbestimmung: Verlauf mit Namen, Protokoll, Fristen für Konten, ggf. Anmeldung an geteilten Geräten.
- Einordnung von Push durch den Datenschutz (Drittland, Eintrag im Verzeichnis der Verarbeitungstätigkeiten).
- Aufbewahrungsfrist der Sicherungen.

**Geplant, heute nicht gespeichert**

Für diese Funktionen gibt es noch keine Daten in der App. Vor der Einführung kommen sie in Abschnitt 2, die Unterschrift nach Abstimmung mit der Mitbestimmung.

| Daten | Zweck | Wer soll es sehen | Vorgesehene Frist |
|---|---|---|---|
| Unterschrift bei der Übergabe an Externe (Name und Bild) | Nachweis | Bearbeiten, Bereichsverwaltung | 1 Jahr nach Abschluss der Lieferung |
| Adressbuch externer Empfänger (Ansprechperson, Mail) | Versand | Bearbeiten, Bereichsverwaltung | bis Widerruf bzw. 2 Jahre ohne Nutzung |
