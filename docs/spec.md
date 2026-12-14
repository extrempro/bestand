# Bestand – Spezifikation

Stand: Version 0.1.0 · 14.12.2026 (Etappe 1a umgesetzt)

Diese Spezifikation beschreibt, **was** die App können soll und **welche Regeln** gelten. Wie es technisch umgesetzt wird, steht nur dort, wo es eine Entscheidung gibt. Einstellbare Werte stehen mit ihrem **Standardwert** dabei.

Kennzeichnung: **Muss** – entschieden · **Vorschlag** – noch nicht bestätigt · **Zurückgestellt** – später · **[OFFEN]** – zu entscheiden.

## 1. Rahmen

### 1.1 Zweck

Bestand verwaltet Gegenstände, die gelagert, bewegt, reserviert, ausgegeben und zurückgenommen werden. Die App ist in **Bereiche** gegliedert. Jeder Bereich hat eigene Arten, Merkmale, Lagerorte, Rollen und Abläufe, nutzt aber denselben Kern. Weitere Bereiche kommen über Konfiguration dazu, nicht über neuen Code.

Die Fachbegriffe eines Bereichs (Name, Arten, Merkmale, Ladungsträger, Orte) stehen **nur in der Konfiguration bzw. Datenbank**. Im Code, in Seeds und Tests werden neutrale Bezeichnungen verwendet.

### 1.2 Begriffe

| Begriff | Bedeutung |
|---|---|
| Bereich | abgegrenzter Bestand mit eigenen Arten, Merkmalen, Rollen und Lagerorten (Beispiele: „Bereich A“ bis „Bereich C“) |
| Bereichsprofil | Satz von Funktionen, die ein Bereich nutzt (Kap. 6.10) |
| Teil | Einzelstück mit eigener Kennung |
| Mengenartikel | Ware ohne Einzelkennung mit Bestand und Mindestbestand, optional je Größe |
| Zusammenstellung | Gruppe von Teilen, die zusammen verwendet wird (Baugruppe, Set) |
| Art | Typ eines Teils innerhalb eines Bereichs, mit eigener Größenart |
| Größenart | wie die Größe einer Art angegeben wird: keine, Konfektionsgröße mit Maßen, Kopfumfang in cm, Schuhgröße |
| Merkmal | einstellbare Eigenschaft je Bereich (Auswahl, Zahl, Text, Farbe, Maß, Ja/Nein) |
| Lagerort | Knoten im Ortsbaum: Ort › Regal › Ebene › Fach bzw. Ort › Gang › Stange |
| Fach | kleinster fester Lagerplatz mit **Fassung** in halben Plätzen und **Art** (Träger, Mengenartikel, gesperrt) |
| Ladungsträger (Träger) | bewegliche Einheit mit eigener Kennung, die Teile trägt und selbst in einem Fach oder an einem Ort steht (Wagen ganz/halb, Rollständer, Schachtel, Formkopf) |
| Projekt | Vorhaben, für das Teile verwendet werden; kommt aus der Terminplan-Schnittstelle |
| Termin | einzelner Einsatz eines Projekts aus dem Terminplan (Datum, Uhrzeit) |
| Verwendung | Zweck innerhalb eines Projekts, dem Teile zugeordnet sind (z. B. „Verwendung 1“); **keine Person** |
| Bewegung | jede Änderung von Ort, Träger oder Status eines Teils |
| Transport | Anfrage, Teile oder Träger von A nach B zu bringen, mit Antwort |
| Lieferung | Liste von Teilen, die den Bestand verlassen und zurückkommen (intern, Reinigung, Leihe extern, Einsatz extern, Werkstatt extern) |
| Änderungsschein | gemeldeter Schaden bzw. Änderungsauftrag an einem Teil, optional mit markiertem Foto |
| Kennung | frei definierbarer Code (Buchstaben und Ziffern) plus lesbare Nummer, als QR-Code und Barcode auf dem Etikett |

### 1.3 Verbindliche Anforderungen

- **Muss** DSGVO (Kap. 11)
- **Muss** WCAG 2.2 AA
- **Muss** OWASP ASVS 5.0 Level 2
- **Muss** Deutsch, Anrede „du“
- **Muss** hell und dunkel, PC/Tablet/Handy/Handscanner, PWA

### 1.4 Technik und Betrieb (entschieden)

- **Muss** Stack wie in `CLAUDE.md` (SvelteKit 3, PostgreSQL 18, Drizzle, pg-boss, Docker).
- **Muss** nur intern erreichbar (VPN-Reverse-Proxy), Anmeldung über Entra ID. Externe Empfänger erhalten nur PDF bzw. Mail, **keinen Zugang**.
- **Muss** Schutzbedarf **normal**: keine Schreibrechte in anderen Systemen, keine besonders schützenswerten Personendaten.
- **Muss** Identifikation per **QR-Code und Barcode**. RFID ist zurückgestellt; Kennungen sind so gestaltet, dass RFID später ohne Umbau dazukommen kann.

## 2. Grundprinzipien

1. Rechte bestimmen, was man sieht – Prüfung immer auch auf dem Server.
2. Anlegen nur über einen Knopf.
3. Direkt verlinkbar (Filter in der Adresse).
4. Erklärungen am Ort („i“), Hilfe bleibt aktuell.
5. Sparsame Voreinstellungen bei Benachrichtigungen.
6. **Scannen zuerst:** Jeder Ablauf, der einen Gegenstand betrifft, geht per Scan; Tippen und Auswählen sind die Alternative.
7. **Erfassen bei Bewegung:** Niemand muss vorab alles erfassen. Ein Teil wird spätestens erfasst, wenn es zum ersten Mal bewegt, reserviert oder ausgegeben wird (Schnellerfassung in rund 30 Sekunden).

## 3. Rollen und Rechte

Rollen gelten **je Bereich** (Entra-Gruppe → Rolle je Bereich).

| Rolle | Darf |
|---|---|
| System-Admin | Bereiche, Merkmale, Rollen-Zuordnung, Adressbuch, „Ansicht als …“ |
| Bereichsverwaltung | alles von „Bearbeiten“, dazu Lager einrichten (Regale, Fächer, Träger), Kataloge, Ausmustern, Empfänger im Adressbuch |
| Bearbeiten | erfassen, beladen, ein- und auslagern, reservieren, Lieferungen packen und ausgeben, Transporte anfragen, Änderungsscheine, Etiketten |
| Transport | Transportanfragen beantworten, Stapler-Aufträge abarbeiten, ein- und auslagern |
| Nur lesen | suchen, ansehen, Merk- und Anprobe-Listen, drucken |

- **Muss** Rechte-Tabelle aller Routen in diesem Kapitel, sobald Routen entstehen.
- **Muss** System-Admins sehen Bereichsdaten nur mit eigener Rolle im Bereich (Verwaltung ja, Inhalte nein).
- **Muss** Ohne Rolle in einem Bereich (und ohne System-Admin) keine Anmeldung.
- **Muss** Wird eine Zuordnung Gruppe → Rolle entfernt, endet die Rolle sofort; neue Zuordnungen gelten ab der nächsten Anmeldung.

#### Rechte-Tabelle der Routen (Stand Etappe 1a)

| Route | Ohne Anmeldung | Rolle im Bereich | System-Admin | Sonst |
|---|---|---|---|---|
| `/anmelden`, `/anmelden/entra`, `/anmelden/entra/callback`, `/anmelden/notfall` | ja | – | – | – |
| `/health` | ja (nur „ok“) | – | – | – |
| `/abmelden` (POST) | – | jede angemeldete Person | ja | 401 |
| `/` | → Anmeldung | eigene Bereiche | ja | – |
| `/bereich/[slug]` | → Anmeldung | jede Rolle in diesem Bereich | nur mit Rolle | 404 |
| `/verwaltung`, `/verwaltung/bereiche`, `/verwaltung/rollen`, `/verwaltung/protokoll` (Seiten und Aktionen) | → Anmeldung | – | ja | 403 |
- **[OFFEN]** Gibt es Bereiche, die einander sehen dürfen (z. B. Lesezugriff auf andere Bereiche)? Annahme: nein.

## 4. Anmeldung und Konten

- **Muss** Entra ID (OIDC), Gruppenmitgliedschaft über Graph; lokaler Notfallzugang für System-Admins.
- **Muss** Entra: Authorization Code Flow mit PKCE, Anmeldung der App mit Zertifikat (kein Client-Secret), delegierte Rechte `User.Read` und `GroupMember.Read.All`, Gruppen über `transitiveMemberOf` (auch verschachtelt). System-Admins über eine Admin-Gruppe (`ENTRA_ADMIN_GROUP_ID`).
- **Muss** Notfallzugang: wird auf dem Server eingerichtet (`scripts/notfall-admin.ts`, zufälliges Passwort, TOTP), Anmeldung mit Kennung, Passwort und Code in einem Schritt; höchstens 5 Versuche je Kennung und Adressbereich und 20 Versuche je Adressbereich in 15 Minuten, gezählt vor der Prüfung. Sperren über dasselbe Skript.
- **Muss** Sitzungen: Microsoft-Anmeldung 8 Stunden ohne Aktivität, höchstens 12 Stunden; Notfallzugang 30 Minuten ohne Aktivität, höchstens 12 Stunden. Konto immer auswählen lassen (geteilte Geräte).
- **[OFFEN]** Handscanner **persönlich oder geteilt**? Bei geteilten Geräten: gemeinsam genutzte Geräte über Intune (Shared Device Mode), jede Person meldet sich selbst an. Anmeldung per Ausweis-Scan nur nach Abstimmung mit der Mitbestimmung.
- **[OFFEN]** Modell und Betriebssystem der Handscanner.

## 5. Navigation und Seitenaufbau

- **Muss** Bereichswahl oben; Menü, Leiste unten und Daten wechseln mit dem Bereich.
- **Muss** unter 1024 px Leiste unten (vier Einträge + „Mehr“, „Scannen“ hervorgehoben), ab 1024 px Seitenleiste.
- **Muss** Am Handy: Filter als Blatt von unten, Listen als Zeilen statt Tabelle, Fenster als Blatt von unten, Änderungsschein und Foto als Vollbild.
- **Muss** Scanmodus je Gerät: „Kamera“ oder „Handscanner“, auf dem Gerät gemerkt (Kap. 6.3).
- **Muss** Pfad auf allen Detailseiten, am Handy als „‹ Zurück zu …“.

## 6. Funktionen

### 6.1 Bestand und Suche (alle Bereiche)

- **Muss** Liste bzw. Galerie mit Suche (Kennung, Bezeichnung, Träger, Merkmale) und Filtern nach Projekt, Zusammenstellung, Tag, Status, Art und bereichseigenen Merkmalen. Farbmerkmale als Farbfelder.
- **Muss** Größenfilter richtet sich nach der Größenart der gewählten Art (Konfektion ± 1 Größe, Kopfumfang ± 1 cm).
- **Muss** 20 Einträge, dann „Weitere N anzeigen“ (Galerie: 24).
- **Muss** Detailseite: Angaben, Fotos und Dokumente, Kennung, Lagerort mit Pfad, Projekte, Zusammenstellung, Reservierungen, Verlauf, aktuelle Lieferung („Unterwegs bei … bis …“).
- **Muss** Schnellerfassung: Foto, Art, Größe, wenige Pflichtmerkmale, Kennung (Vorschlag oder vorhandenes Etikett scannen), Lagerort.
- **Muss** Excel-Export jeder Liste; Excel-Import mit Vorlage, Prüfvorschau und Übernahme.

### 6.2 Lagerorte, Fächer und Träger

- **Muss** Regal anlegen: Kennung, Ort, Ebenen × Plätze, Fassung je Fach (Standard: 2 halbe Plätze), Nummernschema **Regal-Ebene-Platz** (`A-2-03`) oder **fortlaufend** (`A-07`), Vorschau, Fächer entstehen automatisch.
- **Muss** Fächer bearbeiten mit Mehrfachauswahl: Fassung, Art (Träger, Mengenartikel, gesperrt), löschen nur wenn leer (mit Rückfrage), sonst sperren.
- **Muss** Träger anlegen einzeln oder als Serie (von–bis), Größe ganz/halb, optional Tragfähigkeit; vorhandene Nummernschilder übernehmen.
- **Muss** Etiketten-Sammeldruck je Regal bzw. Serie; Fach-Etiketten im großen Format für die Traverse.
- **Muss** Lageransicht nach Ebenen (oberste zuerst), Belegung, gesperrte Fächer, „Bereit zum Einlagern“, Träger außerhalb.
- **Muss** Fehlerprüfung: Doppelzuordnung oder Überbelegung nur nach Rückfrage, dann als „überbelegt“ markiert.
- **[OFFEN]** Vorhandenes Nummernschema von Fächern und Trägern (wird übernommen, kein zweites System).

### 6.3 Scannen

- **Muss** Kamera (Handy, Tablet) und Handscanner im Tastaturmodus mit Enter in **einer** Eingabe; mehrere Scans hintereinander.
- **Muss** Handscanner-Modus: kein Kamerabild, Eingabefeld behält den Fokus (auch nach Rückfragen), `inputmode="none"`, großer „Letzter Scan“ grün/rot, Ton und Vibration.
- **Muss** Aufgaben je Bereichsprofil:
  - **Beladen:** Träger, dann Teile → „bereit zum Einlagern“.
  - **Einlagern:** Träger, dann Fach (zwei Scans); gesperrte, reservierte und volle Fächer werden abgefangen.
  - **Auslagern:** Träger, dann Ziel (große Knöpfe).
  - **Alles in einem:** Träger, Teile, Fach bzw. Ort.
  - **Status setzen:** Ziel wählen, dann Teile scannen (z. B. zur Anprobe, in den Einsatz, zurück in den Bestand; gereinigt; ausgeben).
- **Muss** Am Tablet bleibt der Bildschirm auf Scan-Seiten an (Wake Lock).
- **Muss** Scan-Seiten mit Zielen von mindestens 56 px.

### 6.4 Transporte und Stapler-Aufträge

- **Muss** Transportanfrage: Träger und/oder Teile, von, nach, fester Termin oder Zeitraum, Bemerkung.
- **Muss** Antworten durch „Transport“: bestätigen, unter Vorbehalt, anderen Termin vorschlagen, erledigt; Anfragende können annehmen oder zurückziehen.
- **Muss** Kalender (Woche; unter 1024 px Tagesliste) und Liste, Woche blätterbar.
- **Muss** Stapler-Aufträge aus bestätigten Transporten, die einen Träger ins Regal bringen oder holen: große Karten („WG-… aus Fach … → Ziel“), Start führt in den passenden Scan-Ablauf, falscher Träger wird abgewiesen, sind alle Träger gescannt, ist der Transport erledigt und die anfragende Person wird benachrichtigt.

### 6.5 Projekte

- **Muss** Projekte kommen aus der Terminplan-Schnittstelle; Schreibweise ist damit vorgegeben, keine Pflege in der App.
- **Muss** Projektseite: Träger, Teile nach Zusammenstellung, Mengenartikel, Gesamtzahl.
- **Muss** Belege als PDF: Lieferschein, **Zoll-Warenliste** (für ein Carnet: Wert, Gewicht, Ursprungsland je Position; das Carnet selbst stellt die Kammer aus).

### 6.6 Reservierungen

- **Muss** Reservieren für Projekt, Verwendung und Zeitraum; aus Teil, Zusammenstellung oder Anprobe-Liste.
- **Muss** Warnung bei Überschneidung mit bestehenden Reservierungen, dann „Trotzdem reservieren“; beide Seiten werden informiert.
- **Muss** Übersicht aller Reservierungen mit markierten Überschneidungen; „Lieferliste erzeugen“ aus einer Reservierung.

### 6.7 Lieferungen (gemeinsames Modul)

- **Muss** Arten: intern, Reinigung, Leihe extern, Einsatz extern (ggf. mit Zoll-Warenliste), Werkstatt extern.
- **Muss** Anlegen: Art, Empfänger aus dem Adressbuch, optional Teile aus einer Reservierung, Zweck, „Rückgabe bis“ (nicht bei intern).
- **Muss** Packen per Scan: vorgeschlagene Teile „✓ gepackt“ bzw. „fehlt noch“, zusätzliche als „zusätzlich“; Teile, die anderswo unterwegs sind, werden abgefangen.
- **Muss** Bei externen Arten vor dem Ausgeben **Unterschrift** der Übergabe (Name + Unterschrift am Gerät oder auf Papier).
- **Muss** Ausgeben: Status der Teile („Unterwegs“, „Verliehen“, „In Reinigung“, „In Änderung“), PDF per Mail an den Empfänger, falls Mail hinterlegt.
- **Muss** PDF: Kopf (Absender, Empfänger, Zweck, Daten), Positionen (Kennung, Bezeichnung, Größe, **Zustand bei Ausgabe**, Pflege, bei extern **Wert**), Summen, Übergabe-/Übernahmevermerk; nach Rückgabe Spalte „Rückgabe“ mit Abweichungen.
- **Muss** Rückgabe per Scan mit **Zustand je Teil**: in Ordnung, Reinigung, beschädigt. „Beschädigt“ legt einen Änderungsschein an, „Reinigung“ merkt das Teil für die nächste Reinigungs-Lieferung vor. Fehlende Teile halten die Lieferung als „teilweise zurück“ offen.
- **Muss** Überfällige Lieferungen rot, Zähler im Menü, Erinnerung an die verantwortliche Person intern.
- **Zurückgestellt** Leihgebühr, Kaution, Leihvertrag (höchstens als Anhang), automatische Mahnungen an Externe.
- **Vorschlag** Bereich mit Trägern nutzt dasselbe Modul (ersetzt den einfachen Lieferschein).

### 6.8 Änderungsscheine

- **Muss** Beschreibung (Pflicht), Dringlichkeit, optional Foto mit Markierungen (Stift, Pfeil, Kreis, **Nummern per Tippen** als Alternative ohne Ziehen, Rot/Gelb, Rückgängig), Nummern mit eigener Beschreibung; Original und markierte Fassung werden gespeichert.
- **Muss** Versand per Mail an die zuständige Werkstatt des Bereichs (einstellbar).
- **Muss** Werkzeugleiste unter dem Foto; am Handy Vollbild; erste Fassung ohne Zoom beim Zeichnen.

### 6.9 Merk- und Anprobe-Listen

- **Muss** Teile merken, Liste teilen (Link für Angemeldete), drucken bzw. mailen, alles reservieren, Transport anfragen.

### 6.10 Bereichsprofile

Ein Bereich schaltet die Funktionen ein, die er braucht. Drei Profile sind vorgesehen:

| Profil | Kennzeichen | Funktionen |
|---|---|---|
| **Träger** | Großteile und Mengenartikel auf Trägern im Hochregal | Beladen/Ein-/Auslagern, Stapler-Aufträge, Lager einrichten, Transporte, Zoll-Warenliste |
| **Textil** | Teile mit Größenart (Konfektion, Kopfumfang), Zusammenstellungen, Lagerung an Stangen, in Rollständern und Schachteln | Galerie mit Farb-/Größenfilter, Schnellerfassung, Anprobe-Liste, Reservierungen, Lieferungen inkl. Reinigung, Status-Scan, waschfeste Textiletiketten |
| **Pflege** | Teile mit Pflegezähler, Hygienestatus, Warnmerkmal (z. B. Material mit Allergiegefahr), Lagerung auf Formträgern | Vorbereitungsliste je Termin, Pflege-Dokumentation mit Fotos, Hygiene-Scan, Warnhinweis an Teil und Lieferliste |

Profil **Pflege** im Einzelnen:
- **Vorschlag** Vorbereitungsliste je Termin aus dem Terminplan: je Verwendung die Teile mit Aufgabe (vorbereiten, waschen und neu vorbereiten, bereitlegen), abhaken; ungereinigte Teile lassen sich nicht abhaken. „Termin beendet – zurückmelden“ zählt den Pflegezähler hoch bzw. setzt Hygiene auf „ungereinigt“.
- **Vorschlag** Pflegezähler mit Grenze (Standard: 8 Einsätze), danach Aufgabe „waschen“.
- **Vorschlag** Hygiene: nach dem Einsatz „ungereinigt“ bis zum Scan „gereinigt“; ungereinigte Teile werden bei der Ausgabe abgewiesen.
- **Vorschlag** Pflege-Dokumentation je Projekt: bis zu drei Fotos (vorne, seitlich, hinten) mit Markierungen und Notiz.
- **Muss** Warnmerkmal deutlich an Karte, Detailseite und Lieferliste.
- **[OFFEN]** Wird die Vorbereitungsliste gebraucht, und wie wird heute vorbereitet?

## 7. Benachrichtigungen

| Anlass | Empfänger | Weg (Standard) |
|---|---|---|
| Transport beantwortet / Gegenvorschlag / erledigt | anfragende Person | App + Push |
| neue Transportanfrage | Rolle „Transport“ | App |
| Mindestbestand unterschritten | Bereichsverwaltung | Mail |
| Lieferung überfällig | verantwortliche Person | App + Mail |
| Überschneidung bei Reservierung | beide Reservierenden | App |
| Änderungsschein | zuständige Werkstatt | Mail |

Benachrichtigungen enthalten keine fachlichen Inhalte und keine Namen anderer, nur „Es gibt Neuigkeiten zu T-0032“ mit Link.

## 8. Verwaltung

- **Muss** Bereiche, Arten (mit Größenart), Merkmale, Kataloge (Tags, Prüfstatus, Orte außerhalb), Kennungsaufbau je Art.
- **Muss** Adressbuch externer Empfänger (Name, Ansprechperson, Funktionsadresse), nur Bereichsverwaltung.
- **Muss** Zuständige Werkstatt bzw. Postfach je Bereich für Änderungsscheine.
- **Muss** „Ansicht als …“ nach Baukasten.

## 9. Datenmodell

Neutrale Namen; fachliche Namen kommen aus der Konfiguration.

| Tabelle | Wichtige Felder |
|---|---|
| `person` | Entra-Objekt-ID, Mail, Anzeigename, Herkunft (Entra/lokal), Status, System-Admin, letzte Anmeldung |
| `local_credential` | Notfallzugang: Kennung, Passwort-Hash (Argon2id), TOTP-Schlüssel verschlüsselt, Fehlversuche |
| `session` | Hash des Tokens, Person, Art, Aktivität, Ablauf, gekürzte IP |
| `area_role_mapping` | Entra-Gruppe → Rolle in einem Bereich |
| `person_area_role` | Rollen je Person und Bereich mit Herkunftsgruppe (Grundlage der RLS) |
| `audit_log` | Protokoll sicherheitsrelevanter Ereignisse |
| `area` | Kurzname, Name, Profil(e), Einstellungen, aktiv |
| `item_type` | Bereich, Name, Größenart, Kennungsaufbau |
| `attribute_def` | Bereich, Name, Typ, Auswahlwerte, Pflicht |
| `item` | Bereich, Art, Kennung, Bezeichnung, Merkmale (JSONB, gegen `attribute_def` geprüft), Größe, Zustand, Status, Wert, Ursprungsland, Gewicht, Träger oder Lagerort, Pflegezähler, Hygiene |
| `stock_item` | Mengenartikel: Bestand, Mindestbestand, je Größe optional, Fach |
| `group` | Zusammenstellung: Projekt, Verwendung, Teile |
| `location` | Ortsbaum: Ort, Regal (Ebenen, Plätze, Schema), Fach (Fassung, Art, aktiv) |
| `carrier` | Träger: Kennung, Typ, Größe (ganz/halb), Fach oder Ort, bereit |
| `movement` | Verlauf: was, wer, wann, von, nach |
| `project` | aus Terminplan, nur lesen |
| `schedule_event` | Termine aus Terminplan, nur lesen |
| `reservation` | Projekt, Verwendung, Zeitraum, Teile |
| `transport` | Von, nach, Termin/Zeitraum, Status, Antwort, Vorschlag, Träger, Teile, erledigte Träger |
| `delivery` | Art, Empfänger, Zweck, Daten, Status, vorgeschlagene, gepackte, zurückgekommene Teile, Zustand je Teil, Unterschrift |
| `recipient` | Adressbuch extern |
| `change_request` | Teil, Beschreibung, Dringlichkeit, Fotos (Original + markiert), Markierungen, Status |
| `care_doc` | Pflege-Dokumentation: Teil, Projekt, Fotos, Notiz |
| `file` | SHA-256, Typ, Größe, verschlüsselt |

## 10. Schnittstellen

| System | Zweck | Art |
|---|---|---|
| Entra ID / Graph | Anmeldung, Gruppen | lesen |
| Terminplan-Schnittstelle | Projekte und Termine | lesen (Muster aus einem bestehenden Projekt) |
| Graph Mail | Lieferlisten, Änderungsscheine, Erinnerungen | senden aus einem Funktionspostfach |
| Etikettendrucker | Etiketten | **[OFFEN]** Druck per PDF oder Druckersprache |

## 11. Datenschutz und Löschfristen

| Daten | Zweck | Frist (Standard) |
|---|---|---|
| Wer hat was gebucht, gepackt, beantwortet | Nachvollziehbarkeit | Personenbezug im Verlauf nach 2 Geschäftsjahren entfernen |
| Unterschrift der Übergabe (Name + Bild) | Nachweis gegenüber Externen | mit Abschluss der Lieferung + 1 Jahr |
| Adressbuch extern (Ansprechperson, Mail) | Versand | bis Widerruf bzw. 2 Jahre ohne Nutzung |
| Fotos | Teile erkennen, Schäden, Pflege | mit dem Teil; Hinweis „nur das Teil fotografieren“ |

- **Muss** keine Auswertung pro Person.
- **Muss** **keine Körper- oder Kopfmaße von Personen**, keine Zuordnung Teil → Person. Teile stehen bei der **Verwendung** im Projekt. Maße stehen nur am Teil.
- **Zurückgestellt** Maßblätter je Person: eigenes Modul mit eigenen Rechten, Fristen und Abstimmung mit der Mitbestimmung.
- **Muss** Bilder werden neu kodiert, Metadaten (EXIF, GPS) entfernt.

## 12. Sicherheit

- **Muss** ASVS 5.0 L2, Nachweis in `docs/sicherheit.md`.
- **Muss** Sicherheitskritische Pfade mindestens: Anmeldung, Rechteprüfung, Bereichstrennung (RLS), Uploads und Dateiauslieferung, PDF-Erzeugung, Import, Mailversand, Workflows.
- **Muss** Uploads am Inhalt prüfen, Größe begrenzen (Standard: 15 MB je Bild); Bilder schon im Browser auf etwa 1.600 px verkleinern.
- **Muss** Importe (Excel) nur als Daten lesen, Formeln ignorieren, Prüfvorschau vor Übernahme.

## 13. Betrieb

- **Muss** Docker, Arcane, VPN-Reverse-Proxy, Sicherung mit Wiederherstellungstest.
- **Muss** **Notfall-Export**: täglich ein lesbarer Bestand (Excel und PDF: Fach › Träger › Teil, unterwegs, reserviert), getrennt von der Sicherung abgelegt, ohne App lesbar.
- **Muss** `docs/inbetriebnahme.md` beschreibt die Einrichtung der Handscanner (Tastaturmodus mit Enter) und des Etikettendrucks.

## 14. Etappen und Abnahme

| Etappe | Inhalt | Abnahmekriterien | Status |
|---|---|---|---|
| 0 | Mengen erheben, Etikett und Drucker testen, Handscanner und Scanner mit Reichweite am echten Regal testen, klickbarer Entwurf abstimmen | Etikett hält, Scanner gewählt, Entwurf abgestimmt | Entwurf liegt vor |
| 1 | 1a Grundgerüst, Anmeldung, Rollen je Bereich, Protokoll, CI · 1b Bereiche mit Profilen und Merkmalen, Lagerorte und Träger · 1c Terminplan-Anbindung | Bereich mit Merkmalen anlegen, Rechte greifen, Projekte kommen an | 1a umgesetzt (Bereiche nur mit Name und Kurzname), 1b und 1c offen |
| 2 | Profil Träger: Teile, Mengenartikel, Scannen (alle Aufgaben), Fehlerprüfung, Verlauf, Etiketten, Notfall-Export, Import | ein echtes Regal vollständig erfasst | offen |
| 3 | Transporte, Kalender, Stapler-Aufträge | echter Transport bis „erledigt“ | offen |
| 4 | Änderungsscheine mit Foto, Belege (Lieferschein, Zoll-Warenliste), Merklisten, Mindestbestand | Belege von den Fachleuten abgenommen | offen |
| 5 | Profil Textil: Galerie, Größenarten, Schnellerfassung, Zusammenstellungen, Reservierungen, Lieferungen inkl. Reinigung | erste echte Leihe und Reinigung abgewickelt | offen |
| 6 | Profil Pflege: Warnmerkmal, Formträger, Vorbereitungsliste, Pflegezähler, Hygiene, Pflege-Dokumentation | nach Gespräch mit dem Fachbereich festgelegt | offen |

## 15. Offene Entscheidungen

| Nr. | Frage | Bereich |
|---|---|---|
| 1 | Vorhandenes Nummernschema von Fächern und Trägern | Träger |
| 2 | Handscanner persönlich oder geteilt; Modell und Betriebssystem | alle |
| 3 | Scanner mit Reichweite für Fächer in der Höhe oder Etiketten am Regalfuß | Träger |
| 4 | Mengen und vorhandene Listen je Bereich | alle |
| 5 | Heutige Arbeitsweise, Nutzerkreis, Verleih an Externe | Textil |
| 6 | Vorlage der Lieferliste, typische externe Empfänger, Unterschrift nötig, Werte auf der Liste | Textil |
| 7 | Vorbereitungsliste gebraucht? Heutige Dokumentation maßgefertigter Teile | Pflege |
| 8 | Etikettendrucker und Etikettenmaterial (Traverse, Textil, Formträger) | alle |
| 9 | Lesezugriff zwischen Bereichen | alle |
