# Bestand – Spezifikation

Stand: Version 0.2.0 · 14.12.2026 (Etappe 1a und 1b-1 umgesetzt)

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
| Bezeichnungen | wie Teil, Träger, Änderungsschein, Zusammenstellung (je Bereich) und Projekt (für alle) in der Oberfläche heißen (Kap. 6.11); die Spec nutzt die Standardwörter |
| Teil | Einzelstück mit eigener Kennung |
| Mengenartikel | Ware ohne Einzelkennung mit Bestand und Mindestbestand, optional je Größe |
| Zusammenstellung | Gruppe von Teilen, die zusammen verwendet wird (Baugruppe, Set) |
| Art | Typ eines Teils innerhalb eines Bereichs, mit eigener Größenart |
| Größenart | wie die Größe einer Art angegeben wird: keine, Konfektionsgröße mit Maßen, Kopfumfang in cm, Schuhgröße |
| Merkmal | einstellbare Eigenschaft je Bereich (Auswahl, Zahl, Text, Farbe, Maß, Ja/Nein) |
| Lagerort | Knoten im Ortsbaum: Ort › Lagerblock › Ebene › Fach bzw. Ort › Fläche › Feld bzw. Ort › Gang › Stange |
| Lagerblock | Raster aus festen Fächern (Reihen × Ebenen × Plätze), z. B. ein Regal oder eine Regalreihe, mit eigenem Nummernschema |
| Fläche | Lagerort ohne festes Raster, in **Felder** geteilt, die sich umbenennen, teilen oder zusammenlegen lassen |
| Fach | kleinster fester Lagerplatz (auch ein Feld einer Fläche) mit **Fassung** in halben Plätzen, **Art** (Träger, Teile, gemischt, Mengenartikel, gesperrt) und **zulässigen Trägertypen** |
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
  - **Umgesetzt (0.9.0):** installierbar (Manifest, eigene Icons, auch maskierbar); Service Worker speichert nur die Dateien des aktuellen Builds (Skripte, Styles, Schriften, Code-Erkennung), **nie** Seiten, Antworten, Fotos oder Exporte; ohne Verbindung eine Offline-Seite. Kein Arbeiten ohne Verbindung (Buchungen brauchen den aktuellen Stand). Neue Version: Service Worker sofort aktiv, alte Caches gelöscht; Hinweis „Neu laden“ (Prüfung bei Seitenwechsel und alle 5 Minuten), kein automatisches Neuladen.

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
| Werkstatt | wie „Nur lesen“, dazu den Status von Änderungsscheinen setzen (seit 0.18.0) |

- **Muss** Rechte-Tabelle aller Routen in diesem Kapitel, sobald Routen entstehen.
- **Muss** System-Admins sehen Bereichsdaten nur mit eigener Rolle im Bereich (Verwaltung ja, Inhalte nein).
- **Muss** Ohne Rolle in einem Bereich (und ohne System-Admin) keine Anmeldung.
- **Muss** Wird eine Zuordnung Gruppe → Rolle entfernt, endet die Rolle sofort. Seit 0.61.0 gibt es keine neuen Zuordnungen mehr; Rollen werden in der App vergeben (Kapitel „Rollen in der App“, Abschnitt „Umstieg von Gruppen“).

#### Rechte-Tabelle der Routen (Stand Etappe 3b)

| Route | Ohne Anmeldung | Rolle im Bereich | System-Admin | Sonst |
|---|---|---|---|---|
| `/anmelden`, `/anmelden/entra`, `/anmelden/entra/callback`, `/anmelden/notfall`, `/anmelden/gast` und `/anmelden/gast/einrichten/[token]` (seit 0.62.0), `/anmelden?vorschau=1` (seit 0.58.0: nur System-Admins sehen die Seite angemeldet, andere werden weitergeleitet), `/anmelden/logo` (seit 0.56.0: nur das aktuelle, neu kodierte Logo, ohne Parameter) | ja | – | – | – |
| `/manifest.webmanifest` (seit 0.58.0 vom Server: Name und Kurzname aus der Darstellung, sonst fest) | ja | – | – | – |
| `/health` | ja (nur „ok“) | – | – | – |
| `/health/betrieb` (seit 0.65.0, Überwachung) | nur mit `Authorization: Bearer <BETRIEB_TOKEN>`; ohne Zugang 401, ohne eingerichteten Zugang 404 | – | – | – |
| `/abmelden` (POST) | – | jede angemeldete Person | ja | 401 |
| `/` | → Anmeldung | eigene Bereiche | ja | – |
| `/bereich/[slug]` | → Anmeldung | jede Rolle in diesem Bereich | nur mit Rolle | 404 |
| `/verwaltung` (Übersicht mit Stand, seit 0.63.0), `/verwaltung/bereiche`, `/verwaltung/bereiche/neu`, `/verwaltung/bereiche/[id]` (Name, Profile, aktiv; seit 0.63.0 eigene Seiten), `/verwaltung/rollen` (seit 0.61.0 „Umstieg von Gruppen“: `?/uebernehmen`, `?/entfernen`), `/verwaltung/protokoll`, `/verwaltung/betrieb` (seit 0.65.0, nur lesen), `/verwaltung/terminplan` (`?/zuordnung`, `?/abrufen`, seit 0.63.0 `?/probe` und `?/projekt`), `/verwaltung/begriffe` (seit 0.63.0 Weiterleitung), `/verwaltung/darstellung` (`?/akzent`, `?/logo`, `?/logo_entfernen`, `?/anmeldung`, `?/name`) (Seiten und Aktionen) | → Anmeldung | – | ja | 403 |
| `/bereich/[slug]/lager`, `…/lager/[id]`, `…/lager/fach/[id]`, `/bereich/[slug]/auslastung` (leitet aufs Lager weiter), `/bereich/[slug]/traeger`, `…/traeger/[id]` (ansehen, suchen) | → Anmeldung | jede Rolle im Bereich außer Gast (seit 0.66.0: 403) | nur mit Rolle | 404 |
| `…/lager/einrichten` (Seite und Aktionen), `…/lager/[id]?/aendern`, `…/lager/fach/[id]?/bearbeiten`, `?/umbenennen`, `…/traeger?/typ`, `?/serie`, `/bereich/[slug]/einstellungen` (Übersicht) und Unterseiten `…/arten` (`art_neu`, `art_aendern`), `…/merkmale` (`merkmal_neu`, `merkmal_aendern`, seit 0.68.0 `merkmal_schieben`), `…/pruefstatus` und `…/orte` (`neu`, `aendern`) | → Anmeldung | Bereichsverwaltung | nur mit Rolle | 403 (fremder Bereich 404) |
| `/bereich/[slug]/teile`, `…/teile/[id]` (ansehen, suchen) | → Anmeldung | jede Rolle im Bereich (Gast seit 0.66.0 ohne Ort, Verlauf und Änderungsscheine) | nur mit Rolle | 404 |
| `/bereich/[slug]/mengen`, `…/mengen/[id]` (ansehen, suchen) | → Anmeldung | jede Rolle im Bereich außer Gast (seit 0.66.0: 403) | nur mit Rolle | 404 |
| `…/teile/neu`, `…/teile/[id]?/aendern`, `?/foto`, `?/foto_entfernen`, `…/mengen?/anlegen` | → Anmeldung | Bereichsverwaltung, Bearbeiten | nur mit Rolle | 403 (fremder Bereich bzw. fremdes Teil 404) |
| `…/mengen/[id]?/buchen` | → Anmeldung | Bereichsverwaltung, Bearbeiten, Transport | nur mit Rolle | 403 (fremder Bereich 404) |
| `/bereich/[slug]/export/teile`, `…/export/mengen`, `…/export/traeger` (GET, CSV) | → Anmeldung | jede Rolle im Bereich außer Gast | nur mit Rolle | 404 (unbekannte Liste 404; von fremder Seite 403) |
| `/bereich/[slug]/transporte` (Liste, Woche), `…/transporte/[id]` | → Anmeldung | jede Rolle im Bereich außer Gast (Namen nur Bearbeiten, Transport, Bereichsverwaltung) | nur mit Rolle | 404 |
| `…/transporte/neu` (Seite und `?/anlegen`) | → Anmeldung | Bereichsverwaltung, Bearbeiten | nur mit Rolle | 403 (fremder Bereich 404) |
| `…/transporte/kennung?k=` (Kennung prüfen, JSON) | → Anmeldung | Bereichsverwaltung, Bearbeiten | nur mit Rolle | 403 (fremder Bereich 404; zu lang 400; zu viele 429) |
| `…/transporte/[id]?/antworten` | → Anmeldung | Transport | nur mit Rolle | 403 (fremder Bereich bzw. fremder Transport 404) |
| `…/transporte/[id]?/annehmen`, `?/zurueckziehen` | → Anmeldung | anfragende Person (zurückziehen auch Bereichsverwaltung) | nur mit Rolle | 400 (fremder Bereich 404) |
| `/bereich/[slug]/merklisten` (Seite, `?/anlegen`, `?/merken`) | → Anmeldung | jede Rolle im Bereich außer Gast | nur mit Rolle | 404 |
| `…/merklisten/[id]` (Seite; `?/umbenennen`, `?/teilen`, `?/entfernen`, `?/loeschen`) | → Anmeldung | Besitzerin; geteilte Listen lesen alle Rollen des Bereichs | nur mit Rolle | 404 (nicht sichtbar), 403 (ändern ohne Besitz) |
| `…/merklisten/[id]/beleg` (POST, PDF) | → Anmeldung | Bereichsverwaltung, Bearbeiten (Liste sichtbar) | nur mit Rolle | 403 (fremder Bereich bzw. Liste 404) |
| `/bereich/[slug]/zusammenstellungen`, `…/zusammenstellungen/[id]` (ansehen, seit 0.71.0) | → Anmeldung | jede Rolle im Bereich außer Gast (403) | nur mit Rolle | 404 |
| `…/zusammenstellungen?/anlegen`, `…/zusammenstellungen/[id]?/hinzufuegen`, `?/entfernen`, `?/schieben`, `?/umbenennen`, `?/aufloesen` | → Anmeldung | Bereichsverwaltung, Bearbeiten | nur mit Rolle | 403 (fremder Bereich bzw. fremde Zusammenstellung 404) |
| `/bereich/[slug]/aenderungen`, `…/aenderungen/[id]` (ansehen) | → Anmeldung | jede Rolle im Bereich außer Gast | nur mit Rolle | 404 |
| `…/aenderungen/neu` (Seite und `?/anlegen`) | → Anmeldung | Bereichsverwaltung, Bearbeiten | nur mit Rolle | 403 (fremder Bereich 404) |
| `…/aenderungen/[id]?/status` | → Anmeldung | Bereichsverwaltung, Bearbeiten, Werkstatt | nur mit Rolle | 403 (fremder Bereich 404) |
| `…/einstellungen/belege?/empfaenger_person`, `?/empfaenger_postfach`, `?/empfaenger_vorauswahl`, `?/empfaenger_entfernen` (seit 0.70.0) | → Anmeldung | Bereichsverwaltung | nur mit Rolle | 403 (fremder Bereich 404) |
| `…/einstellungen/schlagworte` (Seite und Aktionen `gruppe_neu`, `gruppe_aendern`, `gruppe_schieben`, `gruppe_loeschen`, `schlagwort_neu`, `schlagwort_aendern`, `zusammenfuehren`) | → Anmeldung | Bereichsverwaltung | nur mit Rolle | 403 (fremder Bereich 404) |
| `POST …/schlagworte` (Schlagwort vorschlagen bzw. anlegen) | 401 | Bearbeiten (Vorschlag), Bereichsverwaltung (anlegen) | nur mit Rolle, nur eigene Herkunft | 403 (fremder Bereich 404) |
| `…/einstellungen/belege?/absender`, `…/einstellungen/bezeichnungen?/begriffe`, `…/einstellungen/bezeichnungen?/kennfarbe` | → Anmeldung | Bereichsverwaltung | nur mit Rolle | 403 (fremder Bereich 404) |
| `/bereich/[slug]/stapler`, `…/stapler/[auftrag]` (Seite und `?/traeger`, `?/holen`, `?/bringen`) | → Anmeldung | Transport | nur mit Rolle | 403 (fremder Bereich bzw. fremder Auftrag 404) |
| `/benachrichtigungen` (Seite, `?/oeffnen`, `?/gelesen`, `?/push_an`, `?/push_status`, `?/push_aus`, `?/push_alle_aus`, `?/push_test`) | → Anmeldung | jede angemeldete Person, nur eigene Hinweise und Geräte | ja | fremde ID 404; fremdes Gerät ohne Wirkung; unbekannter Push-Dienst 400; 10 Anmeldungen bzw. Testhinweise in 15 Minuten |
| `/rueckmeldung` (Seite, `?/senden`) | → Anmeldung | jede angemeldete Person | ja | 10 Rückmeldungen je Stunde; Rücksprungziel nur eigener Pfad; seit 0.57.0 optional ein Bild (PNG/JPEG/WebP, höchstens 10 MB, am Inhalt geprüft) und technische Angaben (feste Felder, höchstens 8 KB) |
| `/verwaltung/rueckmeldungen` (Seite, `?/erledigt`, `?/offen`, `?/loeschen`) | → Anmeldung | System-Admins | ja | 403 (unbekannte Rückmeldung 404) |
| `/verwaltung/personen` (Seite, `?q=&bereich=&rolle=&filter=&n=`), `/verwaltung/personen/hinzufuegen` (`?q=`, `?/geben`), `/verwaltung/personen/[id]` (`?/geben`, `?/entziehen`, `?/sperren`, `?/entsperren`, `?/sitzungen`, `?/loeschen` seit 0.67.0), seit 0.60.0 | → Anmeldung | System-Admins | ja | 403; unbekannte Person 404; sich selbst sperren oder löschen abgelehnt; Konto löschen nur nach beendetem Zugang |
| `…/einstellungen/personen` (Seite, `?/entziehen`), `…/einstellungen/personen/hinzufuegen` (`?q=`, `?/geben`), seit 0.60.0; `…/einstellungen/personen/gast` (Seite, Standardaktion), seit 0.62.0 | → Anmeldung | Bereichsverwaltung (nur der eigene Bereich, Bereich aus der Adresse) | nur mit Rolle | 403 (fremder Bereich 404); eigene und letzte Bereichsverwaltung nicht entziehbar |
| `/verwaltung/rueckmeldungen/bild/[id]` (GET, seit 0.57.0) | → Anmeldung | System-Admins | – | 403; unbekannt oder noch nicht aufbereitet 404; nur das neu kodierte WebP |
| `/fuehrung` (POST) | → 401 | jede angemeldete Person, nur die eigene Führung | ja | – |
| `/darstellung` (POST) | → 401 | jede angemeldete Person, nur die eigene Darstellung | ja | unbekannter Wert 400; Rücksprung nur eigener Pfad |
| `/zugang` (Seite, Standardaktion), seit 0.62.0 | → Anmeldung | nur Gast-Sitzungen, eigenes Passwort | – | andere Sitzungen 404 |
| `/handbuch` (Seite, `?bereich=`) | → Anmeldung | jede angemeldete Person; Kapitel nach eigenen Rollen, Bereich nur aus den eigenen | ja | unbekannter Bereich: erster eigener Bereich |
| `/handbuch/[id]` (Kapitel, `?bereich=`, seit 0.59.0) | → Anmeldung | jede angemeldete Person; Kapitel anderer Rollen lesbar mit Hinweis | ja | unbekanntes Kapitel 404; frühere Kennungen → 308 aufs heutige Kapitel |
| `/neuigkeiten` (Seite, `?anzahl=`) | → Anmeldung | jede angemeldete Person | ja | – (keine Daten aus der Datenbank); seit 0.59.2 vom Server: zuerst 5 Versionen, „Ältere anzeigen“ je 10 mehr; ungültige Anzahl → 5 |
| `/dateien/[id]/[groesse]` (Fotos) | → Anmeldung | jede Rolle im Bereich des Teils | nur mit Rolle | 404 |
| `/marke/[sha]` (eigenes Logo) | → Anmeldung | jede angemeldete Person, nur das aktuelle Logo | ja | 404 |
| `/projekte`, `/projekte/[id]` (ansehen, suchen) | → Anmeldung | jede Rolle außer Gast in irgendeinem Bereich (seit 0.66.0) | nur mit Rolle | 403 (unbekanntes Projekt 404) |
| `/projekte/[id]?/kennzeichnen` (Kürzel und Datum, auch gelieferte; seit 0.69.0) | → Anmeldung | Bereichsverwaltung in irgendeinem Bereich | nur mit Rolle | 403 (zusammengeführt oder unbekannt: 400) |
| `/projekte?/anlegen`, `/projekte/[id]?/aendern`, `?/zusammenfuehren` (nur Projekte von Hand) | → Anmeldung | Bereichsverwaltung in irgendeinem Bereich | nur mit Rolle | 403 (geliefertes Projekt: 400) |
| `/bereich/[slug]/etiketten` (GET, PDF) | → Anmeldung | Bereichsverwaltung, Bearbeiten | nur mit Rolle | 403 (fremder Bereich bzw. fremdes Fach 404) |
| `…/lager/fach/[id]?/einlagern`, `?/auslagern`, `…/traeger/[id]?/einlagern`, `?/auslagern`, `?/bereit` | → Anmeldung | Bereichsverwaltung, Bearbeiten, Transport | nur mit Rolle | 403 (fremder Bereich 404) |
| `/bereich/[slug]/scannen`, `…/scannen/einlagern`, `…/scannen/auslagern` (Seiten und Aktionen `erkennen`, `einlagern`, `auslagern`) | → Anmeldung | Bereichsverwaltung, Bearbeiten, Transport | nur mit Rolle | 403 (fremder Bereich 404) |
| `…/scannen/beladen`, `…/scannen/alles`, `…/scannen/status` (Seiten und Aktionen `erkennen`, `beladen`, `bereit`, `einlagern`, `auslagern`, `status`) | → Anmeldung | Bereichsverwaltung, Bearbeiten | nur mit Rolle | 403 (fremder Bereich 404, unbekannte Aufgabe 404, Aktion einer anderen Aufgabe 404) |
- **[OFFEN]** Gibt es Bereiche, die einander sehen dürfen (z. B. Lesezugriff auf andere Bereiche)? Annahme: nein.

## 4. Anmeldung und Konten

- **Muss** Entra ID (OIDC), Gruppenmitgliedschaft über Graph; lokaler Notfallzugang für System-Admins.
- **Muss** Entra: Authorization Code Flow mit PKCE, Anmeldung der App mit Zertifikat (kein Client-Secret), delegierte Rechte `User.Read` und `GroupMember.Read.All`, Gruppen über `transitiveMemberOf` (auch verschachtelt). Seit 0.60.0 zusätzlich das Anwendungsrecht `User.ReadBasic.All` (Token der App per Zertifikat) nur für die Suche beim Hinzufügen von Personen. System-Admins über eine Admin-Gruppe (`ENTRA_ADMIN_GROUP_ID`).
- **Muss** Notfallzugang: Link auf der Anmeldeseite nur, wenn Microsoft nicht eingerichtet ist oder die Anmeldung fehlschlug (seit 0.58.0); sonst über die Adresse `/anmelden/notfall`. Wird auf dem Server eingerichtet (`scripts/notfall-admin.ts`, zufälliges Passwort, TOTP), Anmeldung mit Kennung, Passwort und Code in einem Schritt; höchstens 5 Versuche je Kennung und Adressbereich und 20 Versuche je Adressbereich in 15 Minuten, gezählt vor der Prüfung. Sperren über dasselbe Skript.
- **Muss** Sitzungen: Microsoft-Anmeldung 8 Stunden ohne Aktivität, höchstens 12 Stunden; Notfallzugang 30 Minuten ohne Aktivität, höchstens 12 Stunden. Konto immer auswählen lassen (geteilte Geräte).
- **[OFFEN]** Handscanner **persönlich oder geteilt**? Bei geteilten Geräten: gemeinsam genutzte Geräte über Intune (Shared Device Mode), jede Person meldet sich selbst an. Anmeldung per Ausweis-Scan nur nach Abstimmung mit der Mitbestimmung.
- **[OFFEN]** Modell und Betriebssystem der Handscanner.

## 5. Navigation und Seitenaufbau

- **Muss** Bereichswahl oben; Menü, Leiste unten und Daten wechseln mit dem Bereich. Seit 0.51.0 nur bei zwei oder mehr Bereichen als Schalter (mit Rollen je Bereich, Wechsel behält die geöffnete Liste), bei einem Bereich nur als Anzeige (docs/design.md, Rahmen).
- **Muss** unter 1024 px Leiste unten (vier Einträge + „Mehr“, „Scannen“ hervorgehoben), ab 1024 px Seitenleiste.
- **Muss** Am Handy: Filter als Blatt von unten, Listen als Zeilen statt Tabelle, Fenster als Blatt von unten, Änderungsschein und Foto als Vollbild.
- **Muss** Scanmodus je Gerät: „Kamera“ oder „Handscanner“, auf dem Gerät gemerkt (Kap. 6.3).
- **Muss** Pfad auf allen Detailseiten, am Handy als „‹ Zurück zu …“.

## 6. Funktionen

### 6.1 Bestand und Suche (alle Bereiche)

- **Muss** Liste bzw. Galerie mit Suche (Kennung, Bezeichnung, Träger, Merkmale) und Filtern nach Projekt, Zusammenstellung, Schlagwort, Status, Art und bereichseigenen Merkmalen. Farbmerkmale als Farbfelder.
- **Umgesetzt (0.68.0): Suche.** Die ganze Eingabe als Kennung (Teil: Anfang, Träger: genau) oder jedes Wort (höchstens sechs, der Rest zählt als ein Ausdruck) irgendwo in Bezeichnung, Art, Schlagworten oder angebotenen Merkmalen; Zahlen und Maße nur genau. Abgeschaltete Schlagworte und Merkmale zählen nicht. Notiz und Ort werden nicht durchsucht (Gäste sehen den Ort nicht). Suche und Zählen brechen nach 8 Sekunden ab.
- **Umgesetzt (0.69.0): Projekte am Teil** (`item_project`, höchstens 20 je Teil). Wahl beim Erfassen und Ändern aus den offenen Projekten; beendete bleiben, wenn sie schon zugeordnet sind. Filter `projekt=` in Liste und Export, Suche nach Titel und genauem Kürzel, Kürzel in der Liste. Gäste sehen und finden die Zuordnung nicht (RLS).
- **Umgesetzt (0.71.0): Zusammenstellungen** (`/bereich/[slug]/zusammenstellungen`). Name je Bereich eindeutig (1–80 Zeichen), höchstens 50 Teile und 1000 je Bereich. Ein Teil gehört höchstens zu einer. Die Nummer „1/8“ folgt aus der Reihenfolge und der Zahl der nicht ausgesonderten Teile; sie steht in Liste und Detailseite, nicht auf dem Etikett, weil sie sich ändern kann. Hinzufügen über Kennungen (alles oder nichts), Reihenfolge mit ↑ ↓, Auflösen mit Rückfrage; die Teile bleiben. Gäste sehen nichts davon (RLS). Änderungen im Audit-Log (`group.*`).
- **Zurückgestellt:** Projekt und Verwendung an der Zusammenstellung (Projekte stehen seit 0.69.0 am Teil), Filter nach Zusammenstellung in der Liste.
- **Muss** Größenfilter richtet sich nach der Größenart der gewählten Art (Konfektion ± 1 Größe, Kopfumfang ± 1 cm).
- **Muss** 20 Einträge, dann „Weitere N anzeigen“ (Galerie: 24).
- **Umgesetzt (0.54.0): Detailseite Teil** nach dem Muster der Detailseiten (design.md Regel 17): Kopf mit Kennung, Titel, Status, Art und „zuletzt geändert“; Aktionen oben (Merken, Transport anfragen, Etikett). Links die Fotos (eines groß, Vorschauen zum Wechseln, „＋“ zum Hinzufügen), daneben – ab 44rem Breite der Hauptspalte – die Karten „Wo“ (Ort mit Links zu Träger und Fach), „Eigenschaften“ (Art, Größe, Merkmale, Schlagworte als Links `?tag=` mit Gruppe, Zustand, Prüfstatus) und „Weitere Angaben“ (Wert, Ursprungsland, Gewicht, Notiz), je mit „Ändern“ zum passenden Feld; rechts Änderungsscheine und Verlauf.
- **Muss** Detailseite: Angaben, Fotos und Dokumente, Kennung, Lagerort mit Pfad, Projekte, Zusammenstellung, Reservierungen, Verlauf, aktuelle Lieferung („Unterwegs bei … bis …“).
- **Muss** Schnellerfassung: Foto, Art, Größe, wenige Pflichtmerkmale, Kennung (Vorschlag oder vorhandenes Etikett scannen), Lagerort.
- **Muss** Excel-Export jeder Liste; Excel-Import mit Vorlage, Prüfvorschau und Übernahme.
- Umgesetzt in 2a:
  - **Kennungen:** Suchschlüssel im Bereich eindeutig über Träger, Fächer, Teile und Mengenartikel (Datenbank, Sperre je Bereich), damit ein Scan genau eines findet. Fortlaufende Vergabe überspringt belegte Nummern. Eigene Kennung (vorhandenes Etikett): nur A–Z, Ziffern, Leerzeichen, Punkt, Bindestrich (höchstens 20), nicht im Schema einer Art (z. B. „TL-0900“).
  - **Teile:** Liste mit Suche (Kennung, Bezeichnung, Träger) und Filtern (Art, Status, Schlagwort, Größe ± 1 bei Zahlen, ein Auswahl- oder Farbmerkmal), 20 Einträge, dann „Weitere“; Ausgesonderte nur auf Wunsch. Seit 0.49.0 nach dem Listen-Muster (design.md Regel 20): Suche beim Tippen; Status als Chips mit Zahl („Aktiv“ = ohne Ausgesonderte, „Im Bestand“, „Außer Haus“, „Ausgesondert“, „Alle“) und „Reparatur nötig“ (Zustand „muss repariert werden“ oder „defekt“, `zustand=reparatur`, auch im Export); Art und Schlagwort sichtbar, Größe und Merkmal im Blatt; Sortierung Kennung, Bezeichnung oder zuletzt geändert (`sort=`); Ort mit Fach und Träger als Links (am Handy als Text, die ganze Karte ist der Link), außerhalb mit Ort; „Reparatur nötig“ als eigene Gruppe „Zustand“; CSV-Export unter „⋯“, immer nach Kennung sortiert. Erfassen (seit 0.52.0 in Abschnitten nach design.md Regel 21: Etikett und Foto, „Was ist es?“, „Wo steht es?“, „Mehr“; Merkmale mit wenigen Werten als Chips, Schlagworte als Eingabe mit Vorschlägen und Verwendungszahl; „Scannen“ für Etikett und Ort; „Erfassen und nächstes“ behält Art, Ort und Schlagworte über die Adresse `art`, `ort`, `tag`, `erfasst` – geprüft: Art und Schlagworte nur aus dem Bereich, Ort bereinigt, Kennung nur als gültige Kennung) mit fortlaufender Kennung aus der Art (`bestand_next_number`) oder einem vorhandenen Etikett, Ort als Kennung des Trägers oder Fach für lose Teile (Fächer „lose Teile“ oder „gemischt“), Merkmale je Typ geprüft, Größe nach Größenart. Ändern schreibt Ortswechsel und Status in den Verlauf. Etikett je Teil.
  - **Fotos:** bis 8 je Teil (auch bei gleichzeitigen Uploads), je Person ein Upload gleichzeitig und 60 in 10 Minuten, JPEG, PNG oder WebP (am Inhalt geprüft), höchstens 15 MB; der Worker kodiert neu als WebP (1600 und 400 Pixel, Ausrichtung übernommen), entfernt alle Metadaten und löscht das Original. Auslieferung nur nach Anmeldung und Rechteprüfung. Entfernte Fotos löscht der Worker nach einem Tag.
  - **Fotos wählen (0.38.0):** überall derselbe Baustein (docs/design.md, Regel 13): „Foto aufnehmen“ (Kamera, nur bei Touchbedienung), „Foto wählen“ (Galerie bzw. Dateien), am PC Ziehen und Ablegen; Vorschau, „Anderes Foto“, „Entfernen“; Typ und Größe schon auf dem Gerät geprüft. Die Kamera wird nicht mehr erzwungen.
  - **Mengenartikel:** Liste seit 0.50.0 nach dem Listen-Muster: Suche beim Tippen (Kennung am Anfang oder Bezeichnung), Chips „Alle“ und „Unter Mindestbestand“ mit Zahl (`unter=1`, auch im Export), Bestand mit Balken und Strich beim Mindestbestand, Status-Pille und Ort (ein Fach mit Namen, sonst „an N Orten“), CSV-Export unter „⋯“. Kennung aus der Art, Einheit, Mindestbestand; Bestand je Fach (nur Fächer „Mengenartikel“ oder „gemischt“), Zu- und Abgang mit Verlauf, nie unter 0; Bestand und Buchung nur gemeinsam über die Funktion `bestand_book_stock`. Buchen auch Transport. Wert höchstens 20 Mio. Euro, Gewicht höchstens 100 t, Ursprungsland nach ISO 3166.
  - Galerie mit dem Profil Textil; Zusammenstellungen seit 0.71.0 in jedem Bereich.
- Umgesetzt in 2c (0.8.0):
  - **Leistung der Bereichstrennung (0.49.0):** Die Lese-Richtlinien der Bereichstabellen prüfen `area_id = ANY ((SELECT bestand_read_areas())::uuid[])`: die lesbaren Bereiche einmal je Abfrage statt `bestand_may_read(area_id)` je Zeile (bei 20 000 Teilen Liste 1,1 s → 0,15 s). Gleiche Regel (aktive Person, aktiver Bereich, eine Rolle); Richtlinien mit Zusatzbedingungen und alle Schreib-Richtlinien unverändert.
  - **Export:** Teile, Mengenartikel (eine Zeile je Fach) und Träger als CSV für Excel (UTF-8 mit BOM, Semikolon), mit den Filtern der Liste; alle Rollen des Bereichs; höchstens 50 000 Zeilen, darüber Hinweis zum Filtern; Teile als Stream in Blöcken zu 1000; je Person ein Export gleichzeitig und 30 in 10 Minuten, insgesamt höchstens 2 gleichzeitig, Abbruch nach 2 Minuten; jeder Export im Protokoll. Zellen, die mit `=`, `+`, `-`, `@` beginnen, bekommen ein führendes `'` (Schutz vor Formeln).
  - **Abweichung:** CSV statt .xlsx (kein weiteres Paket); Formatierung und mehrere Blätter fehlen.
  - **Zurückgestellt:** Excel-Import (Vorlage, Prüfvorschau, Übernahme) und Export der Projekte und der Lagerübersicht.

### 6.2 Lagerorte, Fächer und Träger

#### Lagerblöcke und Flächen

- **Muss** Lagerblock anlegen: Kennung, Ort, Anzahl Reihen, Ebenen und Plätze je Ebene, Fassung je Fach (Standard: 2 halbe Plätze), Art und zulässige Trägertypen als Vorgabe für alle Fächer; Vorschau; die Fächer entstehen automatisch.
- **Muss** Nummernschema aus **Bausteinen** je Lagerblock: Reihenfolge der Teile (z. B. Reihe, Ebene, Platz), je Teil Zahl oder Buchstabe, Zahl der Stellen (z. B. `04`), Startwert, Trennzeichen (Leerzeichen, Bindestrich, keins), optional feste Vorsilbe. Beispiele: `07 B 03`, `2B`, `01 B 02`, `A-2-03`. Bei Buchstaben für die Ebene gilt die unterste Ebene als „A“ (einstellbar).
- **Muss** Fläche anlegen: Kennung, Ort, Felder mit frei wählbarem Namen (z. B. „Feld 1“). Felder lassen sich jederzeit umbenennen, hinzufügen, zusammenlegen und teilen; der Verlauf bleibt erhalten, weil intern eine feste Kennung gilt. Ein umbenanntes Feld ist unter dem alten Namen noch 90 Tage auffindbar (Hinweis „heißt jetzt …“).
- **Muss** Jeder Platz ist einzeln erreichbar (keine Wagen hintereinander); die App plant keine Umsetzungen.

#### Fächer

- **Muss** Art je Fach: **Träger** (nur Wagen u. Ä.), **Teile** (lose Teile direkt im Fach), **gemischt** (Träger und lose Teile im selben Fach), **Mengenartikel**, **gesperrt**. Vorgabe je Lagerblock bzw. Fläche, je Fach änderbar (z. B. unterste Ebene „gemischt“).
- **Muss** Zulässige Trägertypen je Fach (z. B. ein Sondermaß nur auf einer bestimmten Fläche). Ein nicht zulässiger Träger wird beim Einlagern **abgelehnt** (passt physisch nicht), keine Rückfrage.
- **Muss** Fächer bearbeiten mit Mehrfachauswahl: Fassung, Art, zulässige Trägertypen, löschen nur wenn leer (mit Rückfrage), sonst sperren.
- **Muss** Keine Höchstlast je Fach oder Ebene; die Tragfähigkeit steht am Träger.

#### Träger

- **Muss** Trägertypen je Bereich: Name, Größe in halben Plätzen (ganz = 2, halb = 1), Außen- und Innenmaße, Tragfähigkeit.
- **Muss** Träger anlegen einzeln oder als Serie (von–bis) mit Typ; vorhandene Nummernschilder übernehmen.
- **Muss** Halbe Träger dürfen allein in einem Fach stehen; zwei halbe ergeben einen ganzen Platz.
- **Muss** Beim Auslagern wird der Ort aus dem Katalog „Orte außerhalb“ des Bereichs gewählt (oder „Ort offen“); nur aktive Orte des eigenen Bereichs. Frühere Freitext-Angaben bleiben lesbar.
- **Muss** Vorsilben von Trägern und Arten überschneiden sich nicht (Scan eindeutig); geprüft beim Anlegen beider Seiten.
- **Umgesetzt (0.44.0): Detailseiten von Fach, Träger und Mengenartikel** einheitlich gegliedert: Kopf mit Titel, Zustand als Pille und Kennzahlen, Aktionen oben rechts (Merken, Transport anfragen, Etikett drucken, Fach bearbeiten); ab 1024 px links die Arbeit in Karten mit Kopfzeile, rechts der Verlauf als Zeitleiste (fünf Einträge, dann „Alle N anzeigen“).
  - **Fach:** „Im Fach“ mit je Träger Typ, Zahl der Teile und Datum der Einlagerung, „Auslagern“ mit „Wohin“ in einer Zeile; lose Teile als Kennungen (höchstens 50, dann „und N weitere“), Zahl der Mengenartikel; „Einlagern“ als Scan-Feld; „Eigenschaften“ als Raster; „Fach bearbeiten“ und „Feld umbenennen“ unten zugeklappt.
  - **Träger:** „Wo“ (Fach mit Lagerort und Datum, Auslagern) bzw. außerhalb mit Einlagern und „bereit zum Einlagern“; „Darauf“ listet die Teile auf dem Träger (ohne Ausgesonderte, höchstens 200, darüber Hinweis) mit Status und Zustand.
  - **Mengenartikel:** Bestand groß mit Balken gegen den Mindestbestand und „N fehlen“, Bestand je Fach als Tabelle, „Buchen“ als eine Zeile mit Zugang/Abgang als Segmentgruppe.

#### Branding (0.46.0)

- **Umgesetzt:** Bildmarke „Fächer“ (vier Fächer, eins frei) in der Akzentfarbe im Kopf, als Favicon und App-Symbol (Startbildschirm, maskierbar).
- **Umgesetzt:** Akzentfarbe des Betreibers in der Verwaltung („Darstellung“, nur System-Admins): Farbfeld und Hex-Wert, gemessene Kontraste gegen Karte und Seite, bei weniger als 4,5 : 1 ein Vorschlag (abgedunkelt) zum Übernehmen; gespeichert werden nur Farben mit genug Kontrast. Die dunkle Variante, die Fläche für Pillen und deren Schrift leitet die App ab (jeweils 4,5 : 1). Der Server schreibt die Werte als kleines Stylesheet in die ausgelieferte HTML-Seite (nur geprüfte Hex-Werte; braucht `'unsafe-inline'` in `style-src`); ohne Angabe oder wenn die Datenbank nicht antwortet, gilt das neutrale Blau. Je Prozess eine Minute zwischengespeichert: bei mehreren Instanzen wirkt eine Änderung spätestens nach einer Minute. Protokolliert.
- **Umgesetzt:** Kennfarbe je Bereich (Einstellungen › Bezeichnungen › „Kennfarbe“, Bereichsverwaltung): Balken neben dem Bereich im Kopf und Kachel in der Bereichsauswahl (seit 0.51.0, vorher Punkt), Streifen unter dem Kopf; nur Kennzeichen, der Name steht immer daneben. Mindestens 3 : 1, sonst Vorschlag; dunkle Variante abgeleitet. Gespeichert in `area_document.color` (Prüfung in der Datenbank), protokolliert.
- **Umgesetzt (0.47.0):** eigenes Logo des Betreibers in der Verwaltung („Darstellung“, nur System-Admins): JPEG, PNG oder WebP bis 2 MB, Typ am Inhalt geprüft, kein SVG. Der Worker kodiert neu (WebP mit Transparenz, höchstens 640 × 160, mindestens 16 Pixel je Seite), entfernt alle Metadaten und legt nach SHA-256 ab (`marke/` im Dateiordner); bis dahin zeigt die Seite „Neues Logo wird aufbereitet“, und das bisherige Logo gilt weiter (auch wenn die Aufbereitung scheitert). Im Kopf steht das Logo statt der Bildmarke, der Name „Bestand“ bleibt daneben; im dunklen Modus auf heller Kachel. Ausgeliefert nur nach Anmeldung unter `/marke/[sha]`, nur das aktuelle Logo. „Logo entfernen“ mit Rückfrage; alte Dateien räumt der Worker auf. Hochladen und Entfernen protokolliert. Favicon und App-Symbole bleiben die Bildmarke.
- **Offen:** Logo auf Etiketten und im Notfall-Export.

#### Auslastung

- **Umgesetzt (0.45.0): in der Lager-Übersicht aufgegangen.** Kennzahlen, freie Plätze je Lagerort und die Belegung je Ebene (Regalansicht) zeigt das Lager selbst; „Träger nach Typ“ (gesamt, im Lager, außerhalb, bereit, Platz für weitere) steht als Tabelle unten in der Übersicht, der Warnhinweis unter 5 % freien Plätzen oben. Der Menüeintrag „Auslastung“ entfällt; `/bereich/[slug]/auslastung` leitet mit 308 auf `…/lager#typen-titel` weiter (Rechte und Profil wie bisher). Die folgenden Punkte beschreiben den früheren Stand.

- **Muss** Seite „Auslastung“ je Bereich, aufklappbar nach Lagerblock bzw. Fläche und Ebene:
  - Plätze gesamt, belegt, frei, gesperrt – gezählt in halben Plätzen, angezeigt als Plätze (z. B. „12,5 frei“).
  - Belegt nach Art: durch Träger, durch lose Teile, durch beides.
  - Träger je Typ: gesamt, im Lager leer, im Lager beladen, außerhalb des Lagers (unterwegs, im Einsatz), „bereit zum Einlagern“.
  - Freie Plätze je zulässigem Trägertyp (z. B. „Platz für 3 ganze, 1 halben Träger“).
- **Muss** Ein Fach mit losen Teilen ohne Träger gilt nicht als frei („Teile, kein Träger“) und wird beim Einlagern nicht als freier Platz vorgeschlagen.
- **Muss** Bis es Teile gibt (Etappe 2), zählen Fächer der Art „lose Teile“ bzw. „Mengenartikel“ immer als „für lose Teile“, gemischte Fächer nur nach ihren Trägern.
- **Muss** Kachel auf der Startseite des Bereichs: „X von Y Plätzen frei · Z Träger leer“, Link zum Lager (seit 0.45.0).
- **Muss** Lageransicht nach Ebenen (oberste zuerst), Belegung farbig **und** mit Text, gesperrte Fächer schraffiert, „Bereit zum Einlagern“, Träger außerhalb.
  - **Übersicht nach Entwurf (0.40.0):** Kennzahlen als eine Zeile unter dem Titel (am Handy drei kleine Kacheln), Suche oben; Lagerorte als Karten mit der Zahl der freien Plätze und einem Balken belegt/frei/gesperrt (mit Legende); Lagerorte ohne Träger-Plätze ohne Balken, dafür abgelegte Teile, Mengenartikel und „unter Mindestbestand“. „Bereit zum Einlagern“ hervorgehoben mit „Einlagern“ (führt zum Einlagern auf der Seite des Trägers). „Außerhalb des Lagers“ nach Ort gruppiert mit Anzahl; ein Klick zeigt die Trägerliste dieses Orts (`?ort=`), dazu „Alle als Liste“. Träger auf bestätigten, noch nicht erledigten Transporten stehen als Hinweis mit Link zu den Stapler-Aufträgen (sie zählen nicht als außerhalb).
  - **Regalansicht (0.41.0):** Kopf mit Kennzahlen (Reihen, Ebenen, Fächer, freie Plätze, gesperrt) und „Etiketten drucken“ bzw. „Fächer bearbeiten“ (öffnen ihre Abschnitte unten; „Fächer bearbeiten“ ist das bisherige „gemeinsam ändern“). Am PC alle Fächer als Raster: je Reihe eine Zeile, Ebenen (oberste zuerst) nebeneinander, je Platz ein Kästchen in der Farbe des Zustands (Träger, frei, teilweise belegt, lose, gesperrt schraffiert, überbelegt), rechts die freien Plätze der Reihe. Filter „Alle / Nur freie / Lose Teile / Gesperrt“ blendet nur ab; Feld „Fach oder Träger hervorheben“. Ein Klick wählt das Fach (`?fach=`); ab 1024 px in einer Leiste am unteren Fensterrand (seit 0.68.0, das Raster nutzt dafür die ganze Breite), sonst als Blatt von unten: Träger mit Typ, Zahl der Teile und seit wann eingelagert, lose Teile und Mengenartikel, „Auslagern“ bzw. „Einlagern“ (führt auf die Fachseite), „Fach öffnen“, die letzten drei Bewegungen. Bei Touch und unter 1024 px Reihen als Zeilen mit einem Strich je Fach in der Farbe seines Zustands, aufgeklappt die Ebenen mit Kästchen von mindestens 42 px. Am Handy (unter 700 px, seit 0.43.0) nur eine Kennzahlenzeile („82,5 frei · 576 Fächer · 2 gesperrt“), Filter „Alle / Nur freie / Gesperrt“, die Suche hinter einem Lupen-Knopf, die Farben aufklappbar unter der Liste, „Etiketten drucken“ und „Fächer bearbeiten“ nur unten; das Blatt mit Griff, Knöpfen nebeneinander und Schließen-Symbol, ohne letzte Bewegungen. Flächen: Felder als Liste mit Zustand, sonst gleich.
  - **Regalansicht, Inhalt (0.72.0):** Die Leiste bzw. das Blatt zum gewählten Fach listet je Träger und lose die ersten 30 Teile nach Kennung mit Link, darüber hinaus „und N weitere“ (öffnet Träger bzw. Fach); ohne Ausgesonderte. Unter der Spalte „frei“ steht die Summe der freien Plätze.
- **Vorschlag** Warnschwelle je Bereich (Standard: unter 5 % freie Plätze) als Hinweis in der Lager-Übersicht (seit 0.45.0), keine Benachrichtigung.

#### Etiketten und Eingabe

- **Muss** Platz-Etiketten mit QR-Code und Barcode **und** derselben Nummer groß lesbar (z. B. „07 B 03“); vorhandene Schilder mit Text bleiben gültig, es entsteht kein zweites Nummernsystem.
- **Muss** Etiketten-Sammeldruck je Lagerblock, Reihe, Fläche bzw. Träger-Serie; großes Format für Fächer in der Höhe.
  - Umgesetzt als PDF, eine Seite je Etikett: Format groß 150 × 100 mm oder klein 62 × 29 mm; Bezeichnung groß lesbar, QR-Code und Code 128 mit der Bezeichnung ohne Leerraum (z. B. „07B03“). Bezeichnungen mit Zeichen außerhalb von ASCII nur mit QR-Code.
  - Drucken dürfen Bearbeiten und Bereichsverwaltung; höchstens 2000 Etiketten je PDF. Serien von Trägern: alle, deren Kennung mit der Eingabe beginnt.
  - **[OFFEN]** Drucker und Material; Formate bei Bedarf anpassen.
- **Muss** Eingabe von Platznummern ohne Rücksicht auf Leerzeichen, Trennzeichen, führende Nullen und Groß-/Kleinschreibung (`7b3` findet `07 B 03`); bei mehreren Treffern Auswahl. Gilt für Tippen und Scannen, mit Längen- und Formatprüfung.
- **Muss** Fehlerprüfung: Doppelzuordnung oder Überbelegung nur nach Rückfrage, dann als „überbelegt“ markiert; nicht zulässiger Trägertyp wird abgelehnt.
- **Umgesetzt (0.50.0): Liste der Träger nach dem Listen-Muster** (design.md Regel 20). Typen als Karten mit Gesamtzahl und Balken im Lager / außerhalb / bereit; ein Klick filtert den Typ (`typ=`, erneuter Klick hebt auf). Suche nach Kennung beim Tippen, Typ als Auswahl. Zustand als Chips mit Zahl: „Alle“, „Im Lager“ (`wo=lager`), „Außerhalb“ (`wo=aussen`, ohne die bereitgemeldeten, wie in der Lager-Übersicht), „Bereit zum Einlagern“ (`wo=bereit`); die Zahlen folgen Suche und Typ. Ort außerhalb (`ort=`, `ohneort=1`) und Typ als gesetzte Filter. Tabelle: Kennung mit Typ, Ort (Fach als Kennungs-Link), Zahl der Teile (ohne ausgesonderte), Zustand als Pille, dazu die Nummer eines offenen Transports. CSV-Export (mit denselben Filtern) und Etiketten unter „⋯“. Seite und Export lesen die Filter aus derselben Funktion (`carrierFilterFromParams`). Typ und Serie anlegen bleiben unten.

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
- **Muss** Auf jeder Scan-Seite ein Knopf „Person wechseln“ (meldet ab), damit auf geteilten Geräten nicht unter fremdem Namen gebucht wird.
- **Muss** Rechte je Aufgabe: Einlagern und Auslagern auch mit „Transport“; Beladen, Alles in einem und Status setzen nur Bearbeiten und Bereichsverwaltung.
- **Umgesetzt (0.7.0):** Kamera (eingebaute Erkennung des Browsers, sonst mitgelieferte Erkennung), Handscanner-Modus, alle fünf Aufgaben, Rückfrage bei Überbelegung, Wake Lock. Status setzen kennt vorerst die Status der Teile (im Bestand, außer Haus, ausgesondert); weitere Ziele (Anprobe, gereinigt, ausgeben) kommen mit Lieferungen und Bereichsprofilen. Reservierte Fächer werden abgefangen, sobald es Reservierungen gibt (Kap. 6.6).

### 6.4 Transporte und Stapler-Aufträge

- **Muss** Transportanfrage: Träger und/oder Teile, von, nach, fester Termin oder Zeitraum, Bemerkung.
- **Muss** Antworten durch „Transport“: bestätigen, unter Vorbehalt, anderen Termin vorschlagen, erledigt; Anfragende können annehmen oder zurückziehen.
- **Muss** Kalender (Woche; unter 1024 px Tagesliste) und Liste, Woche blätterbar.
- **Umgesetzt (0.10.0, Etappe 3a):**
  - **Anfrage** (Bearbeiten, Bereichsverwaltung): Kennungen von Trägern und Teilen (eintippen oder scannen, höchstens 50), Ziel „an einen Ort“ (Katalog „Orte außerhalb“) oder „ins Lager“, fester Termin oder Zeitraum (höchstens 31 Tage, nicht in der Vergangenheit, keine Uhrzeit aus der Lücke der Zeitumstellung), offenes Projekt und Bemerkung optional. Je Person höchstens 30 Anfragen bzw. Antworten in 15 Minuten. „Von“ ergibt sich aus dem aktuellen Ort und wird bei der Anfrage festgehalten; die Detailseite zeigt zusätzlich den Ort jetzt. Fortlaufende Nummer je Bereich („Transport 12“). Ausgesonderte Teile und ausgemusterte Träger werden abgelehnt. „Transport anfragen“ auch auf der Seite eines Trägers bzw. Teils.
  - **Antworten** nur Rolle „Transport“: bestätigen, unter Vorbehalt, anderen Termin vorschlagen (mit Termin), erledigt; Notiz optional. Auf einen Vorschlag wartet die anfragende Person (dann nur noch neuer Vorschlag oder erledigt).
  - **Anfragende Person:** Vorschlag annehmen (Termin wird übernommen), zurückziehen mit Rückfrage; zurückziehen auch die Bereichsverwaltung. Abgeschlossene Transporte (erledigt, zurückgezogen) ändern sich nicht mehr. Die Übergänge prüft zusätzlich ein Trigger in der Datenbank (wer und von welchem Status in welchen); Nummer und Verlauf schreibt die Datenbank selbst, Zeilen nur beim Anlegen.
  - **Liste** (offen, abgeschlossen, alle; nur meine) und **Woche** (blätterbar, ab 1024 px sieben Spalten, darunter Tage untereinander; Zeiträume an jedem Tag, Vorschläge am vorgeschlagenen Tag).
  - **Namen:** die anfragende und antwortende Person sehen nur Rollen, die mit Transporten arbeiten (Bearbeiten, Transport, Bereichsverwaltung); „Nur lesen“ sieht keine Namen.
- **Umgesetzt (0.71.0): Hinweis auf unvollständige Zusammenstellungen.** Steht beim Anfragen nur ein Teil einer Zusammenstellung in der Liste, erscheint ein Hinweis mit „n von m dabei“, den fehlenden Kennungen und „Fehlende hinzufügen“. Ein Teil zählt auch, wenn sein Träger in der Liste steht. Hinweis statt Sperre.
- **Umgesetzt (0.48.0): Transporte überarbeitet**
  - **Liste:** oben „Wartet auf dich“ (für die Rolle „Transport“ neue Anfragen, für die anfragende Person Vorschläge zu eigenen Anfragen, höchstens sechs); Ansicht „Liste | Woche“ und Filter „Offen“, „Wartet auf Antwort“ (angefragt oder Vorschlag offen), „Bestätigt“ (auch unter Vorbehalt), „Abgeschlossen“ mit Zahl sowie „nur meine Anfragen“ als Links (wirken sofort, stehen in der Adresse, kein „Anzeigen“). Transporte nach Tagen gruppiert: Überfällig (offen, Ende vor heute), Heute, Morgen, die nächsten Tage, Später (ab einer Woche). Je Zeile Uhrzeit, Nummer mit anfragender Person, Herkunft → Ziel, die ersten drei Kennungen als Links (+N), Status mit nächstem Schritt („Antwort nötig“, „Vorschlag: …“).
  - **Woche:** ab 1024 px sieben Spalten mit Blöcken (Farbe nach Status, Vorschläge gestrichelt, Abgeschlossene grau); darunter Tagstreifen mit Punkten je Transport und nur der gewählte Tag (`?tag=`; heute, sonst Montag). Blättern als Links.
  - **Anfragen** in vier Schritten (Was, Wohin, Wann, Mehr) mit Zusammenfassung (ab 1024 px rechts, darunter als Leiste unten). Kennungen per Scan oder Tippen mit Enter (mehrere auf einmal einfügen geht), sofort geprüft über `transporte/kennung?k=` (nur Bearbeiten und Bereichsverwaltung, RLS, höchstens 40 Zeichen, 300 Prüfungen je Person in 10 Minuten): Art, Ort jetzt, ausgemustert bzw. ausgesondert, weitere offene Transporte; der Server prüft beim Anfragen unverändert. Ziel als Wahlkacheln, zuletzt gewählte Orte (höchstens drei) als Knöpfe; „Fester Termin | Zeitraum“, Schnellwahl Heute, Morgen, Übermorgen und 08:00, 10:00, 14:00. Ohne JavaScript bleibt das Textfeld mit einer Kennung je Zeile.
  - **Detail:** Kopf mit Status als Pille und Ziel, „Anfrage zurückziehen“ oben rechts; Hinweis bei offenem Vorschlag (mit „Vorschlag annehmen“) bzw. neuer Anfrage; Ablauf als Stufen (Angefragt, Vorschlag, Bestätigt bzw. Unter Vorbehalt, Erledigt; zurückgezogen); Posten als Kennungen; Antworten als Wahlkacheln; rechts Angaben und Verlauf.
- **Muss** Stapler-Aufträge aus bestätigten Transporten, die einen Träger ins Regal bringen oder holen: große Karten („WG-… aus Fach … → Ziel“), Start führt in den passenden Scan-Ablauf, falscher Träger wird abgewiesen, sind alle Träger gescannt, ist der Transport erledigt und die anfragende Person wird benachrichtigt.
- **Umgesetzt (0.12.0, Etappe 3c): Stapler-Aufträge** (nur Rolle „Transport“, Menüpunkt „Stapler“; unter 1024 px in der unteren Leiste mit Start, Teile, Scannen, die Übersicht unter „Mehr“).
  - Ein Auftrag ist eine Zeile eines bestätigten oder unter Vorbehalt bestätigten Transports mit einem Träger: **holen**, wenn der Träger in einem Fach steht, **einlagern**, wenn das Ziel „ins Lager“ ist. Träger, die schon außerhalb stehen und an einen Ort sollen, sind kein Stapler-Auftrag.
  - Große Karten in drei Gruppen (heute und überfällig, nächste 7 Tage, später) mit Kennung, von, nach, Termin und Link zum Transport. „Start“ führt in den Scan-Ablauf: erst den Träger scannen (ein anderer Träger wird abgewiesen), dann beim Einlagern das Fach scannen (Überbelegung mit Rückfrage wie beim Einlagern), beim Holen „Ausgelagert → Ziel“.
  - Die Zeile gilt damit als erledigt; sind alle Zeilen erledigt, wird der Transport „erledigt“ und die anfragende Person benachrichtigt. Transporte mit losen Teilen schließt die Rolle „Transport“ weiter von Hand.
  - **Hinweis statt Sperre:** Steht derselbe Träger bzw. dasselbe Teil in einem weiteren offenen Transport, zeigen Karte und Detailseite „steht auch in Transport N (Termin)“. Gesperrt wird nicht.

### 6.5 Projekte

- **Muss** Projekte kommen aus der Terminplan-Schnittstelle; Schreibweise ist damit vorgegeben, keine Pflege gelieferter Projekte in der App.
  - Übernommen werden nur Projekt (Kennung, Titel, Untertitel, Kategorie) und Termine (Kennung, Beginn, Ende, Ort, Art); **keine Personennamen** (Leitung, Besetzung).
  - Abruf durch den Worker alle 5 Minuten oder auf Anforderung; keine Projekte, weniger als die Hälfte der aktiven gelieferten Projekte oder weniger als die Hälfte der Termine des letzten guten Abrufs → alter Stand bleibt (mit Grund in der Verwaltung). Nicht mehr gelieferte Projekte bleiben als **beendet** (mit ihren Terminen); tauchen sie wieder auf, sind sie wieder aktiv. Termine gelieferter Projekte werden durch den neuen Stand ersetzt; fehlt bei einem Projekt die Terminliste, bleiben seine Termine unverändert.
  - Termine mit ungültigem Datum (kein Kalendertag, Jahr außerhalb 2000–2100) werden übersprungen und gezählt. Antwort höchstens 10 MB.
  - **Projekte von Hand:** für Vorhaben, die noch nicht im Terminplan stehen; anlegen und ändern darf die Bereichsverwaltung (eines beliebigen Bereichs). Steht das Projekt später im Terminplan, wird es mit dem gelieferten **zusammengeführt** (Rückfrage, nicht umkehrbar): es verschwindet aus den Listen und verweist auf das gelieferte; Zuordnungen von Teilen (ab Etappe 2) gehen mit über. Seit 0.68.0 nur angeboten, wenn es gelieferte Projekte gibt.
  - **Umgesetzt (0.69.0): Kürzel und Datum.** Eigene Angaben der App (`project_label`), auch an gelieferten Projekten; ein Abruf überschreibt sie nicht. Kürzel: 1 bis 8 Buchstaben oder Ziffern, eindeutig, in Großbuchstaben gespeichert; es steht in Listen und auf Etiketten, **nicht in der Kennung** (die Suche nach Kennungen ignoriert Trennzeichen und führende Nullen, ein Kürzel mit Ziffer am Ende wäre mehrdeutig). Wie das Datum heißt, legt der System-Admin beim Begriff fest (Vorgabe „Beginn“). Beim Zusammenführen gehen beide über, wenn das gelieferte Projekt keine hat.
  - **Umgesetzt (0.69.0): Teile eines Projekts.** Die Projektseite nennt je Bereich, den die Person sieht, die Zahl der Teile (ohne ausgesonderte) mit Link zur gefilterten Liste.
  - Projekte gelten für alle Bereiche; lesen darf jede Person mit einer Rolle in einem Bereich.
  - **Feldzuordnung** als Einstellung der IT (Verwaltung › Terminplan): welches Feld der Antwort Kennung, Titel, Termine usw. ist. Die Feldnamen der echten Schnittstelle stehen nicht im Repository. Adresse und Zugang nur in der Konfiguration des Servers (`TERMINPLAN_URL`, `TERMINPLAN_TOKEN`), nur https, keine Weiterleitungen, höchstens 20 MB und 30 s.
- **Muss** Projektseite: Träger, Teile nach Zusammenstellung, Mengenartikel, Gesamtzahl.
- **Muss** Belege als PDF: Lieferschein, **Zoll-Warenliste** (für ein Carnet: Wert, Gewicht, Ursprungsland je Position; das Carnet selbst stellt die Kammer aus).
- **Umgesetzt (0.17.0, Etappe 4c): Belege aus einer Merkliste** (Bearbeiten, Bereichsverwaltung; für Listen, die sie sehen).
  - Auf der Seite der Merkliste „Beleg erstellen (PDF)“: Art (Lieferschein oder Zoll-Warenliste), Empfänger (bis 6 Zeilen), Zweck, Datum. Absender im Kopf pflegt die Bereichsverwaltung unter „Einstellungen › Belege“ (bis 6 Zeilen); er steht nur in der Datenbank.
  - **Lieferschein:** Positionen wie in der Liste; Träger mit Anzahl der Teile und danach ihre Teile; Mengenartikel mit leerer Menge (von Hand eintragen); Spalte „zurück“, Felder für Übergabe und Übernahme.
  - **Zoll-Warenliste:** nur Teile – Träger nicht selbst, sondern ihre Ladung; ausgesonderte Teile stehen auf keinem Beleg; laufende Nummer, Kennung, Bezeichnung (mit Größe), Stück, Gewicht in kg, Wert in EUR, Ursprungsland; Summen; Zeile für die Carnet-Nummer und Unterschrift. Fehlende Angaben stehen als „fehlt“ im Beleg und werden vorher angezeigt; Mengenartikel stehen nicht auf der Warenliste (keine Menge und keine Zollangaben in der Liste).
  - Höchstens 1000 Positionen je Beleg (Hinweis vorab, sonst Abbruch mit Meldung). Das PDF entsteht in der Anfrage (POST, damit Empfänger und Zweck nicht in Adressen und Logs stehen) und wird nicht gespeichert; je Person ein Beleg gleichzeitig und 30 in 10 Minuten, zusammen 2 gleichzeitig; jeder Beleg im Protokoll (Art, Anzahl, fehlende Angaben, ohne Texte).
  - **Offen:** Abnahme der Muster durch die Fachleute; Mengen und Zollangaben für Mengenartikel.
- **Umgesetzt (0.50.0): Liste nach dem Listen-Muster.** Suche nach Titel oder Untertitel beim Tippen; Chips „Laufende“ und „Mit beendeten“ (`beendet=1`) mit Zahl. Zeile: Titel, Untertitel und Kategorie, rechts „beendet“, „von Hand“ und der nächste Termin bzw. „kein Termin geplant“. Behoben: Der nächste Termin fehlte in der Liste immer (Unterabfrage verglich mit der falschen Spalte).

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
- **Muss** Versand per Mail an die Empfänger, die beim Anlegen gewählt werden; Liste und Vorauswahl je Bereich einstellbar (seit 0.70.0, vorher ein Postfach).
- **Muss** Werkzeugleiste unter dem Foto; am Handy Vollbild; erste Fassung ohne Zoom beim Zeichnen.
- **Umgesetzt (0.18.0, Etappe 4d):**
  - Anlegen auf der Seite eines Teils (Bearbeiten, Bereichsverwaltung): Beschreibung (3–2000 Zeichen), Dringlichkeit (normal, eilig, sofort), optional ein Foto (JPEG, PNG, WebP bis 15 MB) mit Markierungen – Nummer per Tippen, Kreis, Pfeil, Stift, Rot/Gelb, Rückgängig, Vollbild – und einem Text je Nummer. Fortlaufende Nummer je Bereich.
  - Markierungen werden als Daten gespeichert (höchstens 200 mit zusammen 2000 Punkten, Koordinaten relativ zum Bild); die markierte Fassung zeichnet der Worker aus dem neu kodierten Original (nicht das Gerät). Beides wird wie andere Fotos ohne Metadaten abgelegt und nur nach Anmeldung mit Leserecht ausgeliefert.
  - Wer nicht zeichnen kann, beschreibt alles im Text; das Foto ist eine Ergänzung (Barrierefreiheit).
  - Status offen, in Arbeit, erledigt: setzen Bearbeiten, Bereichsverwaltung und die neue Rolle **Werkstatt**. Verlauf mit Person und Zeit schreibt die Datenbank; je Person höchstens 30 Statuswechsel in 15 Minuten, gleicher Status ändert nichts. Beschreibung, Foto und Markierungen ändern sich nach dem Anlegen nicht.
  - Hinweis in der App an alle mit Rolle Werkstatt im Bereich; bis 0.69 Mail an ein Postfach der Werkstatt, seit 0.70.0 an die gewählten Empfänger – beides nur „Neuigkeiten zu Änderungsschein N“ mit Link. Statusänderungen: Hinweis an die anlegende Person.
  - Liste „Änderungsscheine“ im Bereich (offene zuerst, nach Dringlichkeit) und je Teil. Seit 0.50.0 Status als Chips mit Zahl: „Nicht erledigt“ (offen und in Arbeit, Standard), „Offen“, „In Arbeit“, „Erledigt“, „Alle“ (`status=`), dazu „nur meine“ (`meine=1`, selbst angelegt). Zeile: Nummer mit dem Anfang der Beschreibung (80 Zeichen), Teil als Kennungs-Link, Status und Dringlichkeit als Pillen, Datum, Foto, „von dir“. Leer: was fehlt, und „Alle ansehen“.
  - **Aufbau nach Entwurf (0.39.0):** zuerst „1 · Foto“ (Baustein Dateiwahl ohne eigenes Vorschaubild), das Foto in einem festen 4:3-Rahmen auf dunklem Grund (auf schmalen Bildschirmen 3:4, weil Handyfotos meist hochkant sind; nicht lesbares Bild: Hinweis statt Werkzeugen), darunter Werkzeug als Segmentgruppe (Nummer, Kreis, Pfeil, Stift) mit Hilfetext je Werkzeug, Farben als runde Punkte (Rot, Gelb für dunkle Teile), „Rückgängig“, „Alles entfernen“ (Rückfrage) und „Vollbild“ (modaler Dialog über allem, „Fertig“ oder Esc, Fokus wird zurückgegeben); Texte je Nummer mit farbiger Marke und Platzhalter. Dann „2 · Beschreibung“ mit Dringlichkeit als Segmentgruppe und dem Hinweis, dass die Werkstatt benachrichtigt wird. Drei Dringlichkeiten und eigene Seite statt Dialog bleiben bewusst.
  - **Umgesetzt (0.70.0): Empfänger, Datum, Druck.**
    - Empfänger je Bereich (`repair_recipient`, höchstens 30): aktive Personen mit Rolle im Bereich (ohne Gäste) oder Bezeichnung mit Adresse einer erlaubten Domain (Postfach, Verteiler). Pflege und Vorauswahl nur durch die Bereichsverwaltung (Einstellungen › Absender und Empfänger). Beim Anlegen höchstens 10 aus dieser Liste, keine freien Adressen; Adressen sieht dort niemand. Wer keine Rolle im Bereich mehr hat, steht nicht mehr zur Wahl.
    - Gewählte Empfänger bekommen die Mail mit Link, Personen zusätzlich den Hinweis in der App; die Rolle Werkstatt bekommt den Hinweis immer. Ist für jemanden keine Mail möglich (nicht eingerichtet, fremde Domain), steht das in der Liste und bei der Wahl. Höchstens 60 Mails je Person in 10 Minuten. Der Schein nennt die Empfänger. Wer aus der Liste genommen wird, verschwindet auch dort.
    - „Fertig bis“ (`due_on`, freiwillig, heute bis zwei Jahre voraus); überfällig, wenn der Tag vorbei und der Schein nicht erledigt ist. Es ändert sich nach dem Anlegen nicht. Legende: Sofort heute, Eilig innerhalb einer Woche, Normal ohne Frist.
    - Drucken über den Browser, wahlweise mit Foto, ohne Verlauf. Merklisten mit `fotos=1` zeigen und drucken das erste Foto je Teil. Die PDF-Belege (Lieferschein, Zoll-Warenliste) bleiben ohne Fotos.
  - **Zurückgestellt:** Zoom beim Zeichnen, Frist „bis zur nächsten Serie“ aus dem Terminplan, Bearbeiten nach dem Anlegen, Status „In Änderung“ am Teil (kommt mit Lieferungen).

### 6.9 Merk- und Anprobe-Listen

- **Muss** Teile merken, Liste teilen (Link für Angemeldete), drucken bzw. mailen, alles reservieren, Transport anfragen.
- **Umgesetzt (0.16.0, Etappe 4b): Merklisten** (jede Rolle des Bereichs, auch „Nur lesen“).
  - „Merken“ auf der Seite eines Teils, Trägers oder Mengenartikels; Auswahl der eigenen Liste, ohne Liste entsteht „Merkliste“. Doppelte Einträge werden übergangen.
  - Eigene Listen je Bereich (höchstens 50, je Liste höchstens 500 Einträge): umbenennen, Einträge entfernen, löschen (Rückfrage). Teilen: dann sehen alle mit einer Rolle im Bereich die Liste mit dem Namen der Besitzerin, solange sie selbst eine Rolle im Bereich hat; ändern darf nur sie. Die Datenbank prüft das (RLS). Anlegen und Merken höchstens 120-mal in 10 Minuten je Person; Namen höchstens 60 Zeichen. Nur Ansehen verlängert die Löschfrist nicht.
  - Drucken über die Druckansicht des Browsers; „Transport anfragen“ übernimmt Träger und Teile der Liste (höchstens 50) in die Anfrage.
  - Listen ohne Änderung seit 12 Monaten löscht der Worker.
  - **Übersicht (0.50.0):** „Meine Listen“ und „Mit dem Bereich geteilt“ mit Zahl, je Liste Einträge und letzte Änderung; leer mit dem Weg zum Anlegen bzw. Teilen. Keine Chips: zwei Gruppen mit wenigen Listen brauchen keinen Filter.
  - **Zurückgestellt:** „Alles reservieren“ (mit den Reservierungen, Etappe 5), Liste mailen (der Link reicht für Angemeldete), Anprobe-Listen (Profil Textil).

### 6.10 Bereichsprofile

Ein Bereich schaltet die Funktionen ein, die er braucht. Drei Profile sind vorgesehen:

- **Umgesetzt (0.19.0):** Profil „Träger“ schaltet Träger, Auslastung, Transporte (mit Woche), Stapler-Aufträge, Zoll-Warenliste und die Scan-Aufgaben Einlagern, Auslagern, Beladen und „Alles in einem“ ein. Jeder Bereich hat Teile, Mengenartikel, Lager und Fächer, Scan „Status setzen“, Merklisten, Lieferschein, Änderungsscheine, Etiketten und Export. Ohne „Träger“ ist der Ort eines Teils nur ein Fach. Seiten ohne die Funktion antworten mit 404 (auch Formular-Aktionen und Endpunkte); geprüft in `areaFor` anhand der Route, die der Hook festhält. Abschalten blendet aus, die Daten bleiben. Bei der Umstellung bekamen vorhandene Bereiche ohne Profil „Träger“; neue Bereiche ohne Profil haben nur die Grundfunktionen. Textil und Pflege schalten noch nichts zusätzlich ein (Etappe 5 und 6).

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

### 6.11 Bezeichnungen je Bereich

- **Umgesetzt (0.22.0):** Die Bereichsverwaltung benennt unter „Einstellungen › Begriffe“ Teil, Träger, Änderungsschein und (seit 0.71.0) Zusammenstellung ihres Bereichs (Einzahl, Mehrzahl, Artikel der/die/das). Der System-Admin benennt unter „Verwaltung › Begriffe“ Projekt für alle Bereiche, weil Projekte bereichsübergreifend sind.
- Die Wörter gelten überall im Bereich: Navigation, Überschriften, Knöpfe, Hinweise, Meldungen des Servers, Benachrichtigungen, Spaltenköpfe der Exporte und des Notfall-Exports, Positionen der Belege. Ohne Eintrag gelten die Standardwörter.
- Ein Wort hat 2–30 Zeichen (Buchstaben, Ziffern, Leerzeichen, Bindestrich), keine doppelten Leerzeichen. Texte kommen ohne Genitiv aus; der Artikel bestimmt die Endungen in Nominativ, Akkusativ und Dativ.
- Gespeichert in `area_document.terms` (RLS: ändern nur Bereichsverwaltung) bzw. `app_setting` (`begriffe.projekt`, Besitzer-Verbindung); beides im Audit-Log (`area.terms`, `settings.project_term`).
- Nicht umbenannt: Namen der Profile in der Verwaltung („Träger“ ist dort der Name der Funktion), Adressen der Seiten und Spec-Texte.

## 7. Benachrichtigungen

| Anlass | Empfänger | Weg (Standard) |
|---|---|---|
| Transport beantwortet / Gegenvorschlag / erledigt | anfragende Person | App + Push |
| neue Transportanfrage | Rolle „Transport“ | App |
| Mindestbestand unterschritten | Bereichsverwaltung | App + Mail (umgesetzt 0.15.0) |
| Lieferung überfällig | verantwortliche Person | App + Mail |
| Überschneidung bei Reservierung | beide Reservierenden | App |
| Änderungsschein | gewählte Empfänger (Mail), Rolle Werkstatt und gewählte Personen (App) | Mail, App |

Benachrichtigungen enthalten keine fachlichen Inhalte und keine Namen anderer, nur „Es gibt Neuigkeiten zu T-0032“ mit Link.

- **Umgesetzt (0.15.0, Etappe 4a): Mail und Mindestbestand.**
  - Mails legt der Server ab, der Worker sendet sie über Microsoft Graph aus dem Funktionspostfach (Client Credentials mit dem Zertifikat der App, Senderecht in Exchange auf dieses Postfach beschränkt). Nur Text, nur an Adressen der Domains aus `MAIL_ALLOWED_DOMAINS` (beim Senden erneut geprüft), feste Adresse von Graph, keine Weiterleitungen. Bis zu 8 Versuche mit wachsender Wartezeit (1 Minute bis 2 Stunden); Fehler wie fehlende Rechte werden nicht wiederholt. Jede gesendete bzw. endgültig gescheiterte Mail im Protokoll (nur Domain bzw. Fehlercode); gelöscht nach 30 Tagen, auch nie versandte. Fehlerhafte Mail-Einstellungen schalten nur den Versand ab (Meldung im Log), nicht den Worker.
  - Mindestbestand: Der Worker prüft jede Minute die Summe über alle Fächer. Fällt sie unter den Mindestbestand, bekommen alle aktiven Personen mit Bereichsverwaltung einen Hinweis in der App und eine Mail („Neuigkeiten zu MA-0001“ mit Link; bei mehreren Artikeln eines Bereichs in einem Lauf eine Sammelmail „Neuigkeiten zu N Mengenartikeln“ mit Link auf die gefilterte Liste), einmal je Unterschreiten und höchstens einmal in 24 Stunden; fällt der Bestand innerhalb der 24 Stunden erneut darunter, wird die Meldung danach nachgeholt. Inaktive Bereiche und Artikel werden nicht gemeldet. Liste und Export: Filter „nur unter Mindestbestand“.
- **Umgesetzt (0.10.0):** Benachrichtigungen in der App für Transporte: neue Anfrage an alle mit Rolle „Transport“ im Bereich; Antwort an die anfragende Person; angenommener Vorschlag und Zurückziehen an „Transport“. Die auslösende Person selbst bekommt nichts. Je Person und Seite gibt es höchstens einen ungelesenen Hinweis; ein neuer frischt ihn auf. Glocke mit Zahl ungelesener im Kopf, Seite „Benachrichtigungen“: Öffnen markiert als gelesen und führt zur Seite; „Alle als gelesen markieren“. Gelesene werden nach 90 Tagen gelöscht, alle nach 365 Tagen.
- **Umgesetzt (0.11.0, Etappe 3b): Web-Push.**
  - Einschalten je Gerät auf der Seite „Benachrichtigungen“, mit Wahl: „nur bis zum Abmelden“ (Standard, geteilte Geräte; die Anmeldung hängt an der Sitzung und verschwindet mit ihr, auch bei „Person wechseln“) oder „bleibt eingeschaltet“ (eigenes Gerät). Meldet sich am selben Gerät eine andere Person an und schaltet Push ein, gehört das Gerät danach ihr (nur mit demselben Browser-Abo, nicht mit der Adresse allein). Abgelaufene Sitzungen beenden „nur bis zum Abmelden“ vor jedem Versand. Gesperrte Personen bekommen keinen Push. Ausschalten für dieses Gerät oder alle eigenen Geräte; Testhinweis. Höchstens 10 Geräte je Person.
  - Push zeigt denselben Text wie in der App („Neuigkeiten zu …“), ohne Inhalte und Namen; Klick öffnet die Seite (nur Links auf die eigene App). Deklaratives Format (`web_push: 8030`); Browser ohne dieses Format zeigt der Service Worker an.
  - Versand im Worker (alle 5 Sekunden) für ungelesene Hinweise; je Auffrischung einmal; nach 24 Stunden nicht mehr. Ende-zu-Ende verschlüsselt (RFC 8291), VAPID-Schlüssel erzeugt die App selbst und speichert ihn verschlüsselt. Geräte, die Push abgemeldet haben (404/410) oder fünfmal mit einer Antwort des Dienstes scheitern, werden entfernt; eigene Fehler (Netz, DNS) zählen nicht, der Hinweis bleibt ausstehend. Geräte ohne Erfolg seit 180 Tagen und Geräte gesperrter Personen entfernt das tägliche Aufräumen. `ORIGIN` muss https sein.
  - Nur bekannte Push-Dienste (Google, Mozilla, Apple, Microsoft) über https, nur Adressen in Normalform, keine Weiterleitungen (Schutz vor SSRF).
  - iPhone und iPad: Push nur, wenn Bestand als App installiert ist.

## 8. Verwaltung

- **Muss** Bereiche, Arten (mit Größenart), Merkmale, Kataloge (Schlagworte, Prüfstatus, Orte außerhalb), Kennungsaufbau je Art.
  - System-Admin: Bereiche anlegen, Name, Profile und aktiv ändern. Der Kurzname bleibt (Adressen, Etiketten). Inaktive Bereiche sieht niemand.
  - Bereichsverwaltung (Seite „Einstellungen“): Arten, Merkmale, Kataloge. Nichts wird gelöscht, nur ausgeblendet.
  - Seit 0.55.0 Übersicht mit Stand der Einrichtung (Arten, Merkmale, Schlagworte, Prüfstatus, Orte außerhalb, Absender, Werkstatt, Kennfarbe) und Kacheln, je Thema eine Unterseite: `einstellungen/arten`, `/merkmale`, `/schlagworte`, `/pruefstatus`, `/orte`, `/belege` (Absender, Werkstatt), `/bezeichnungen` (Begriffe, Kennfarbe); design.md Regel 22. Listen mit Verwendung (nicht ausgesonderte Teile je Art, je Merkmal mit Wert, je Prüfstatus; Träger je Ort außerhalb). Merkmalswerte einzeln mit Reihenfolge und Vorschau.
  - Art: Name, Größenart (keine, Konfektion, Kopfumfang, Schuh), Kennung aus Vorsilbe (1–4 Großbuchstaben, eindeutig im Bereich), Trennzeichen (Bindestrich oder keins) und 3–6 Stellen, fortlaufend, z. B. „AB-0001“. Die Vorsilbe ist danach nicht änderbar; Trennzeichen und Stellen in der Oberfläche vorerst auch nicht (kommt mit der Kennungsvergabe in Etappe 2, nur solange keine Kennung vergeben ist). Der Typ eines Merkmals bleibt ebenfalls fest.
  - Merkmal: Name, Typ (Auswahl, Zahl, Text, Farbe, Maß, Ja/Nein), Auswahlwerte (einer je Zeile, bei Farbe optional mit `#rrggbb`), Pflicht. Reihenfolge mit ↑ ↓ (seit 0.68.0), neue am Ende.
  - Kataloge: Einträge einer je Zeile, höchstens 100 auf einmal, Groß-/Kleinschreibung zählt nicht als Unterschied.
  - Schlagworte (seit 0.53.0, eigene Seite „Einstellungen › Schlagworte“): Gruppen (Name 1–40 Zeichen, höchstens 30 je Bereich, Reihenfolge ↑↓, umbenennen, löschen – die Schlagworte bleiben, dann ohne Gruppe). Je Schlagwort Name, Gruppe, „zur Auswahl anbieten“ und die Zahl der Teile (Link in die gefilterte Liste). „Zusammenführen“: alle Teile mit dem einen bekommen das andere (ohne Doppelte), das eine wird ausgeblendet; mit Rückfrage, im Audit-Log.
  - Vorschläge: „Bearbeiten“ legt beim Erfassen und Ändern ein fehlendes Schlagwort als Vorschlag an (gilt sofort, ohne Gruppe, höchstens 20 je Person und Stunde, Datenbank erlaubt nur eigene Vorschläge ohne Gruppe). Gibt es ein gleiches (ohne Groß-/Kleinschreibung, Akzente, Leer- und Bindestriche), wird dieses genommen. Die Bereichsverwaltung sieht Vorschläge oben auf der Seite und in den Einstellungen mit Zahl; „Übernehmen“ ordnet zu, „Zusammenführen“ ersetzt. Die Bereichsverwaltung legt neue Schlagworte direkt an.
  - Liste: ohne Gruppen ein Filter „Schlagwort“; mit Gruppen je Gruppe ein Filter, Schlagworte ohne Gruppe unter „Weitere Schlagworte“. Mehrere gewählte müssen alle zutreffen (`tag` mehrfach, höchstens 5, auch im Export).
- **Muss** Adressbuch externer Empfänger (Name, Ansprechperson, Funktionsadresse), nur Bereichsverwaltung.
- **Muss** Empfänger je Bereich für Änderungsscheine (seit 0.70.0 als Liste mit Vorauswahl).
- **Muss** „Ansicht als …“ nach Baukasten.
- **Muss** Terminplan (System-Admin): Stand (Projekte, Termine), letzte Abrufe mit Ergebnis und Grund, „Jetzt abrufen“, Feldzuordnung (Kap. 6.5).
- **Muss** Verwaltung für System-Admins (seit 0.63.0 neu geordnet, design.md Regel 22 wie die Bereichseinstellungen):
  - Seitenmenü ab 1024 px, Gruppen „Zugang“ (Personen, Protokoll, Umstieg von Gruppen solange offen), „Inhalte“ (Bereiche, Projekte und Terminplan), „Aussehen und Betrieb“ (Darstellung, Rückmeldungen, seit 0.65.0 Betrieb). Darunter ist die Übersicht das Menü.
  - Übersicht: je Seite eine Kachel mit Stand (Personen: Zahl, ohne Rolle, Gäste, Rollen mit Ablauf in 30 Tagen; Protokoll: Einträge und fehlgeschlagene Anmeldungen heute; Bereiche: aktive, ohne Bereichsverwaltung; Terminplan: Zahl, letzter Abruf; Darstellung; Rückmeldungen: offene, älteste). Nur Zahlen und Bereichsnamen, keine Personennamen.
  - „Zu tun“ oben, nur wenn etwas ansteht: aktiver Bereich ohne gültige Bereichsverwaltung, mindestens drei fehlgeschlagene Terminplan-Abrufe in Folge, offene Rückmeldungen.
  - Bereiche als Tabelle (Profil, Zahl der Personen, Namen der Bereichsverwaltung, Status); Anlegen und Bearbeiten auf eigenen Seiten. Nach dem Anlegen geht es zum neuen Bereich.
  - „Projekte und Terminplan“ (Titel mit dem Begriff für Projekte): Begriff „Projekt“ (vorher eigene Seite „Begriffe“, alte Adresse leitet weiter), Stand, Abrufe, Feldzuordnung eingeklappt, solange es eine gibt. „Probeabruf“: die Oberfläche legt die Zuordnung als Anfrage ab (Protokoll `schedule.probe_requested`), der Worker holt beim nächsten Durchlauf (höchstens 1 Minute) mit Adresse und Zugang aus seiner Konfiguration, übernimmt nichts und legt nur ab: Zahlen, das erste Projekt (Kennung, Titel, Untertitel, Kategorie, Zahl der Termine, erster Termin mit Ort und Art) und welche freiwilligen Felder in der ganzen Antwort leer blieben. Keine Rohdaten. Der Web-Container bekommt keinen Zugang zum Terminplan.
  - Darstellung mit Reitern (Name, Farbe, Logo, Anmeldeseite; `?reiter=`), Anmeldeseite mit Vorschau beim Tippen.
  - Protokoll (seit 0.64.0) in Klartext statt Ereigniscodes, nach Tag gruppiert, je Seite 50 Einträge, „Ältere anzeigen“. Filter (in der Adresse, ungültige Werte fallen auf die Vorgabe zurück): Art (Anmeldung, Fehlversuch, Rechte, Gäste, Bestand, Einstellungen, Export; mit Zahl), Zeitraum (heute, 7 Tage als Vorgabe, 30 Tage, alles), Bereich, Suche (bis 80 Zeichen; Name oder Mail der handelnden oder betroffenen Person, eingegebene Mail bei Fehlversuchen, Ereigniscode; Platzhalter wörtlich). Aufgeklappt: Ereigniscode, Person (Link), betroffene Person, gekürzte Adresse, Angaben. Kein Export.
  - Terminplan ohne Einrichtung (seit 0.66.3): Ohne Feldzuordnung ruft der Worker nichts ab (nur den Probeabruf) und meldet keinen Fehlschlag; die Seite zeigt „Noch keine Feldzuordnung“, bei leerem `TERMINPLAN_URL` beim Worker „nicht eingerichtet“ (aus dem Start des Workers), ohne „Jetzt abrufen“. Fehlschläge zählen für Meldung und „Zu tun“ nur, wenn der Terminplan eingerichtet ist; die rote Meldung nennt Adresse und Token nur bei Verbindungs- oder Anmeldefehlern.
  - Betrieb (seit 0.65.0, nur lesen): Der Worker meldet beim Start Version und eingerichtete Aufgaben, jede Minute einen Herzschlag und je Aufgabe den Lauf (Zeit, gelungen, Fehler in Folge, letzter Erfolg, Hinweis nur als kurzer Code wie `http_503`; häufige Aufgaben höchstens einmal je Minute). Gespeichert in `app_setting` (`betrieb.*`). Aufgaben: Aufräumen und Notfall-Export (täglich, spätestens nach 26 Stunden), Terminplan, Mails und Mindestbestand, Bilder, Push (spätestens nach 10 Minuten). Zustände: läuft, einzelner Fehler (Terminplan, Mails, Bilder, Push erst ab 3 Fehlern in Folge oder wenn in einer Stunde mindestens die Hälfte von mindestens 4 Läufen scheitert gestört), Fehler (bleibt auch über einen Neustart; Terminplan ohne Feldzuordnung „wartet“ statt Fehler, seit 0.66.3), kein Lauf, wartet (kurz nach dem Start, nur ohne gescheiterten Lauf), nicht eingerichtet (Aufräumen, Mails, Bilder gelten immer als eingerichtet). Worker ohne Herzschlag (eigener Takt, jede Minute) seit 5 Minuten gilt als ausgefallen, 5 Starts in 24 Stunden als Neustart-Schleife. Zeiten in der Zukunft oder nicht im ISO-Format gelten als fehlend. Fehlt der Notfall-Export, steht das unter „Zu tun“, die Überwachung bleibt grün. Dazu Version der App und des Workers, Notfallzugang (eingerichtet, zuletzt genutzt, letzter Fehlversuch – nur Zeiten), ob die Überwachung eingerichtet ist. Störungen erscheinen unter „Zu tun“.
  - `/health/betrieb` für die Überwachung: `BETRIEB_TOKEN` (mindestens 32 Zeichen, mindestens 10 verschiedene) nur im App-Container, Vergleich in konstanter Zeit, Schema `Bearer` ohne Rücksicht auf Groß- und Kleinschreibung, 401 mit `WWW-Authenticate: Bearer`; 200 `{"status":"ok",…}` oder 503, mit dem Zustand je Aufgabe und des Workers – keine Zeiten, Hinweise, Version oder Namen. Kein CSV.

## 9. Datenmodell

Neutrale Namen; fachliche Namen kommen aus der Konfiguration.

| Tabelle | Wichtige Felder |
|---|---|
| `person` | Entra-Objekt-ID, Mail, Anzeigename, Herkunft (Entra/lokal), Status, System-Admin, letzte Anmeldung, gesperrt seit, in Entra nicht mehr gefunden seit |
| `local_credential` | Notfallzugang: Kennung, Passwort-Hash (Argon2id), TOTP-Schlüssel verschlüsselt, Fehlversuche |
| `session` | Hash des Tokens, Person, Art, Aktivität, Ablauf, gekürzte IP |
| `area_role_mapping` | Entra-Gruppe → Rolle in einem Bereich (seit 0.61.0 nur noch bis zum Umstieg) |
| `person_area_role` | Rollen je Person und Bereich mit Herkunftsgruppe (Grundlage der RLS) |
| `audit_log` | Protokoll sicherheitsrelevanter Ereignisse |
| `area` | Kurzname, Name, Profil(e), Einstellungen, aktiv |
| `item_type` | Bereich, Name, Größenart, Kennungsaufbau (Vorsilbe, Trennzeichen, Stellen, nächste Nummer), aktiv |
| `attribute_def` | Bereich, Name, Typ, Auswahlwerte (JSONB), Pflicht, Reihenfolge, aktiv |
| `catalog_entry` | Bereich, Katalog (Tags, Prüfstatus, Orte außerhalb), Bezeichnung, Reihenfolge, aktiv |
| `item` | Bereich, Art, Kennung (Suchschlüssel eindeutig im Bereich), Bezeichnung, Merkmale (JSONB, gegen `attribute_def` geprüft), Größe, Zustand, Status, Wert (Cent), Ursprungsland, Gewicht (g), Tags, Prüfstatus, Träger **oder** Fach, Notiz; später Pflegezähler, Hygiene |
| `item_event` | Verlauf der Teile (nur anfügen): erfasst, umgelagert, Status, geändert, Foto; von, nach, Person, Zeit |
| `item_photo` | Fotos eines Teils (Reihenfolge) |
| `stock_item` | Mengenartikel: Art, Kennung, Bezeichnung, Einheit, Mindestbestand |
| `stock_level` | Bestand je Mengenartikel und Fach (nie unter 0) |
| `stock_event` | Zu- und Abgänge (nur anfügen): Fach, Menge, Notiz, Person, Zeit |
| `item_group`, `item_group_member` | Zusammenstellung: Bereich, Name (je Bereich eindeutig); je Teil höchstens eine, mit Position |
| `location` | Ortsbaum: Ort, Lagerblock (Reihen, Ebenen, Plätze, Nummernschema als Bausteine), Fläche, Fach bzw. Feld (Bezeichnung, Suchschlüssel ohne Trennzeichen, Fassung, Art, zulässige Trägertypen, aktiv) |
| `location_alias` | frühere Bezeichnungen umbenannter Felder (90 Tage) |
| `carrier_type` | Trägertyp je Bereich: Name, Größe in halben Plätzen, Maße, Tragfähigkeit |
| `carrier` | Träger: Kennung, Trägertyp, Fach oder Ort außerhalb (Katalogeintrag; ältere Freitext-Angabe nur noch zur Anzeige), bereit |
| `carrier_movement` | Verlauf der Träger: von, nach (Fach oder Ort außerhalb), Hinweis, Person, Zeit (nur anfügen) |
| `slot_carrier_type` | zulässige Trägertypen je Fach (kein Eintrag = alle) |
| `movement` | Verlauf: was, wer, wann, von, nach |
| `project` | Herkunft (Terminplan oder von Hand), Kennung im Terminplan, Titel, Untertitel, Kategorie, beendet, zusammengeführt mit, zuletzt geliefert |
| `repair_recipient`, `repair_order_recipient` | mögliche Empfänger von Änderungsscheinen je Bereich; gewählte je Schein (seit 0.70.0) |
| `project_label` | Kürzel und Datum eines Projekts (seit 0.69.0, in der App gepflegt) |
| `item_project` | Projekte eines Teils je Bereich (seit 0.69.0) |
| `schedule_event` | Termine aus dem Terminplan: Projekt, Kennung, Beginn, Ende, Ort, Art (nur lesen) |
| `app_setting` | Einstellungen der Anwendung (z. B. Feldzuordnung des Terminplans), nur Besitzer-Verbindung |
| `import_run` | Abrufe des Terminplans: Zeit, Ergebnis, Anzahlen, Grund |
| `reservation` | Projekt, Verwendung, Zeitraum, Teile |
| `transport` | Von, nach, Termin/Zeitraum, Status, Antwort, Vorschlag, Träger, Teile, erledigte Träger |
| `delivery` | Art, Empfänger, Zweck, Daten, Status, vorgeschlagene, gepackte, zurückgekommene Teile, Zustand je Teil, Unterschrift |
| `recipient` | Adressbuch extern |
| `change_request` | Teil, Beschreibung, Dringlichkeit, Fotos (Original + markiert), Markierungen, Status |
| `care_doc` | Pflege-Dokumentation: Teil, Projekt, Fotos, Notiz |
| `file` | Bereich, Status (wartet, fertig, nicht lesbar), SHA-256 der neu kodierten Datei, Typ, Größe, Maße; Ablage auf dem Volume (auf dem Host verschlüsselt) |

## 10. Schnittstellen

| System | Zweck | Art |
|---|---|---|
| Entra ID / Graph | Anmeldung, Gruppen | lesen |
| Terminplan-Schnittstelle | Projekte und Termine | lesen durch den Worker (Muster aus einem bestehenden Projekt); Feldzuordnung als Einstellung |
| Graph Mail | Lieferlisten, Änderungsscheine, Erinnerungen | senden aus einem Funktionspostfach |
| Etikettendrucker | Etiketten | PDF (eine Seite je Etikett); **[OFFEN]** ob ein Drucker eine eigene Druckersprache braucht |

## 11. Datenschutz und Löschfristen

| Daten | Zweck | Frist (Standard) |
|---|---|---|
| Wer hat was gebucht, gepackt, beantwortet | Nachvollziehbarkeit | Personenbezug im Verlauf nach 2 Geschäftsjahren entfernen – **umgesetzt (0.14.0):** wenn nach dem Geschäftsjahr des Eintrags zwei weitere volle Geschäftsjahre vorbei sind; Beginn per `GESCHAEFTSJAHR_BEGINN`; Transporte und Änderungsscheine zählen ab der letzten Änderung, seit 0.67.0 auch offene |
| Unterschrift der Übergabe (Name + Bild) | Nachweis gegenüber Externen | mit Abschluss der Lieferung + 1 Jahr |
| Adressbuch extern (Ansprechperson, Mail) | Versand | bis Widerruf bzw. 2 Jahre ohne Nutzung |
| Konten (Name, Mail) | Anmeldung, Rechte | Gäste 30 Tage nach Ende des Zugangs; gesperrte und in Entra nicht mehr vorhandene Personen nach 6 Monaten – **umgesetzt (0.67.0)**, siehe „Rollen in der App“ |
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
  - **Umgesetzt (0.8.0):** Der Worker schreibt täglich um 02:47 Uhr (und beim Start, wenn er für heute fehlt) je aktivem Bereich eine CSV und ein PDF (A4 quer, Fußzeile mit Stand und Seite) in `NOTFALL_DIR/JJJJ-MM-TT/` (zuletzt die Marke `.fertig`; fehlt sie, holt der Worker den Lauf beim Start nach): Ort › Fach › Träger › Teil, lose Teile, Mengenartikel je Fach, Träger außerhalb mit Ort, Teile ohne Ort. Ohne Namen von Personen. Tage älter als 14 Tage werden nach Datum gelöscht; Ordner mit Datum in der Zukunft bleiben und werden gemeldet. Nur der Worker hat Zugriff, nicht die App. CSV statt Excel (siehe Kap. 6.1); „reserviert“ folgt mit Reservierungen.
- **Muss** `docs/inbetriebnahme.md` beschreibt die Einrichtung der Handscanner (Tastaturmodus mit Enter) und des Etikettendrucks.

## 14. Etappen und Abnahme

| Etappe | Inhalt | Abnahmekriterien | Status |
|---|---|---|---|
| 0 | Mengen erheben, Etikett und Drucker testen, Handscanner und Scanner mit Reichweite am echten Regal testen, klickbarer Entwurf abstimmen | Etikett hält, Scanner gewählt, Entwurf abgestimmt | Entwurf liegt vor |
| 1 | 1a Grundgerüst, Anmeldung, Rollen je Bereich, Protokoll, CI · 1b Bereiche mit Profilen und Merkmalen, Lagerorte und Träger · 1c Terminplan-Anbindung | Bereich mit Merkmalen anlegen, Rechte greifen, Projekte kommen an | 1a umgesetzt (Bereiche nur mit Name und Kurzname); 1b-1 Lager umgesetzt (ohne Etikettendruck); 1b-2 Profile, Arten, Merkmale, Kataloge umgesetzt (Profile schalten Funktionen seit 0.19.0); 1b-3 Etikettendruck umgesetzt; 1c Terminplan umgesetzt (Projekte von Hand, Feldzuordnung als Einstellung) |
| 2 | Profil Träger: Teile, Mengenartikel, Scannen (alle Aufgaben), Fehlerprüfung, Verlauf, Etiketten, Notfall-Export, Import | ein echtes Regal vollständig erfasst | 2a Teile, Fotos, Mengenartikel, 2b Scannen, 2c Export (CSV) und Notfall-Export umgesetzt; Import zurückgestellt |
| 3 | Transporte, Kalender, Stapler-Aufträge | echter Transport bis „erledigt“ | 3a Transporte, Woche, Benachrichtigungen in der App, 3b Web-Push und 3c Stapler-Aufträge umgesetzt |
| 4 | Änderungsscheine mit Foto, Belege (Lieferschein, Zoll-Warenliste), Merklisten, Mindestbestand | Belege von den Fachleuten abgenommen | 4a Mail und Mindestbestand, 4b Merklisten, 4c Belege, 4d Änderungsscheine umgesetzt; Abnahme der Belege durch die Fachleute offen |
| 5 | Profil Textil: Galerie, Größenarten, Schnellerfassung, Zusammenstellungen, Reservierungen, Lieferungen inkl. Reinigung | erste echte Leihe und Reinigung abgewickelt | offen |
| 6 | Profil Pflege: Warnmerkmal, Formträger, Vorbereitungsliste, Pflegezähler, Hygiene, Pflege-Dokumentation | nach Gespräch mit dem Fachbereich festgelegt | offen |

## 15. Offene Entscheidungen

| Nr. | Frage | Bereich |
|---|---|---|
| 1 | Vorhandenes Nummernschema der **Träger** (Plätze: geklärt, Schilder mit Text, Schema wird übernommen) | Träger |
| 2 | Handscanner persönlich oder geteilt; Modell und Betriebssystem | alle |
| 3 | Scanner mit Reichweite für Fächer in der Höhe oder Etiketten am Regalfuß (neue Code-Etiketten für alle Plätze nötig) | Träger |
| 4 | Mengen und vorhandene Listen je Bereich | alle |
| 5 | Heutige Arbeitsweise, Nutzerkreis, Verleih an Externe | Textil |
| 6 | Vorlage der Lieferliste, typische externe Empfänger, Unterschrift nötig, Werte auf der Liste | Textil |
| 7 | Vorbereitungsliste gebraucht? Heutige Dokumentation maßgefertigter Teile | Pflege |
| 8 | Etikettendrucker und Etikettenmaterial (Traverse, Textil, Formträger) | alle |
| 9 | Lesezugriff zwischen Bereichen | alle |

## Rückmeldung mit Bild und technischen Angaben (seit 0.57.0)

- „Rückmeldung geben“ im Menü öffnet einen Dialog über der aktuellen Seite; die Seite `/rueckmeldung` bleibt für Links und ohne JavaScript (dort Bild per Dateiwahl, ohne technische Angaben).
- **Bild:** am PC in Browsern mit Bildschirmaufnahme „Diesen Tab aufnehmen“ (nur der aktuelle Tab, kein Fenster, kein Bildschirm; der Browser fragt nach), überall „Bild einfügen oder wählen“ (Strg+V oder Datei). Vor dem Senden lassen sich Felder eines Rasters (8 × 6) schwärzen, per Antippen, ohne Ziehen. Gesendet wird nur das geschwärzte Bild. Der Worker kodiert es neu (WebP, höchstens 2560 px, ohne Metadaten); bis dahin zeigt die Verwaltung „Bild wird aufbereitet“.
- **Technische Angaben** (vorausgewählt, abwählbar, vor dem Senden unter „Was genau?“ sichtbar): Browser, System, Fenster- und Bildschirmgröße, Zoom, hell/dunkel, Sprache, Zeitzone, installiert, online, Stand der App-Aktualisierung, Handscanner-Modus, die letzte Fehlernummer und die letzten 10 Fehler im Browser (Zeit, Art, gekürzter Text; Anfragen nur Methode und Pfad ohne Parameter). Keine Eingaben, kein Seiteninhalt, keine Cookies. Der Server übernimmt nur diese Felder mit festen Längen.
- **Fehlernummer:** Unerwartete Fehler auf dem Server erhalten eine Nummer `F-XXXXXX`, die auf der Fehlerseite steht, im Server-Log mit Pfad und Stapel landet und in den technischen Angaben mitgeht.
- **Verwaltung:** Vorschaubild (öffnet groß), „Technische Angaben“ aufklappbar, „Angaben kopieren“ (ohne Namen) für ein Ticket.

## Name der Anwendung (seit 0.58.0)

- „Verwaltung › Darstellung“: **Name** (höchstens 30 Zeichen) und optional **Kurzname** unter dem App-Symbol (höchstens 12; ohne Angabe der Name, nach 12 Zeichen gekürzt). Leer = „Bestand“. Gespeichert in `app_setting` (`branding.name`), Audit `settings.app_name`.
- Gilt für: Kopf (lange Namen mit Auslassung), Anmeldeseite, Browser-Tab („Seite · Name“), Führung, Handbuch-Überblick, Betreff von Mails, Titel von Push-Benachrichtigungen, Manifest (`name`, `short_name`).
- Nicht: Menüpunkt „Bestand“ (Funktion, nicht der Name), PDF-Metadaten (Programmname), Offline-Seite (neutraler Text, damit der Service Worker keinen Namen speichern muss).
- Installierte Apps übernehmen einen neuen Namen erst, wenn der Browser das Manifest neu prüft; das kann Tage dauern oder eine neue Installation brauchen.

## Handbuch kompakt (seit 0.59.0)

- Startseite `/handbuch`: Suche, „Alle Kapitel zeigen“, „Für dich wichtig“ (bis zu fünf Kapitel nach Rollen, System-Admins zuerst) und je Gruppe die Kapiteltitel; bei einer Suche mit Einleitung.
- Jedes Kapitel auf eigener Seite `/handbuch/<kennung>` mit Pfad, „Siehe auch“ und Blättern zum vorigen und nächsten Kapitel der eigenen Rollen. Info-Symbole führen direkt dorthin.
- 18 statt 23 Kapitel, rund 40 % weniger Text. Zusammengelegt: „Das Handbuch benutzen“ → Überblick; Typen von Trägern → Lager einrichten; Belege → Merklisten; Benachrichtigungen, Darstellung und Rückmeldung → ein Kapitel. Frühere Kennungen und Sprungmarken (`/handbuch#…`) führen weiter.
- Grenzen im Test: höchstens 6 Schritte, 4 „Gut zu wissen“, 5 Begriffe, 220 Zeichen je Text, 20 Kapitel und 16 000 Zeichen insgesamt.

## Suche nach der Nummer von Trägern (seit 0.59.1)

- Lager („Fach, … finden“): Besteht die Eingabe nur aus Ziffern, findet sie Träger, deren Kennung aus einer Vorsilbe ohne Ziffern und genau dieser Nummer besteht (führende Nullen egal). Ein Treffer öffnet direkt, mehrere stehen als Liste.
- Liste der Träger: nur Ziffern suchen den Anfang der Nummer hinter der Vorsilbe; sonst wie bisher der Anfang der Kennung.
- Grenze: Kennungen mit Ziffern in der Vorsilbe (z. B. „A2-0412“) findet die Nummer allein nicht; dafür die ganze Kennung eingeben.

## Rollen in der App (seit 0.60.0)

- **Zwei Quellen:** Rollen aus Entra-Gruppen (wie bisher, bei jeder Anmeldung neu, laufen mit dem Umstieg aus) und in der App vergebene (`person_area_role.group_id = 'app'`, mit `granted_by`, `granted_at`, optional `valid_until`). Gültig ist beides zusammen; die Anmeldung behält in der App vergebene Rollen, Zugang auch ohne Gruppe.
- **Vergeben:** System-Admins in jedem Bereich („Verwaltung › Personen“), die Bereichsverwaltung im eigenen Bereich („Einstellungen › Personen und Rollen“), jeweils alle Rollen einschließlich „Bereichsverwaltung“. System-Admin bleibt über die Admin-Gruppe in Entra.
- **Hinzufügen:** Suche nach Name oder Mail ab 3 Zeichen (höchstens 10 Treffer, nur Name und Mail): bekannte Personen der App und das Verzeichnis in Entra (Anwendungsrecht `User.ReadBasic.All`). Eine neue Person wird mit Entra-ID angelegt („noch nicht angemeldet“) und bei ihrer ersten Anmeldung erkannt. Name und Mail kommen dabei noch einmal aus dem Verzeichnis, nicht aus dem Formular. Die Suche selbst wird nicht protokolliert; Bremse 30 Suchen je Minute und Person.
- **Gültig bis:** optional, Ende des Tages in Berlin, höchstens 5 Jahre. Danach gilt die Rolle sofort nicht mehr (Anmeldung, Rechte, RLS-Funktionen); der Worker löscht sie täglich und protokolliert `role.expired`.
- **Sicherungen:** die eigene Bereichsverwaltung und die letzte aktive eines Bereichs lassen sich nicht entziehen. Wer nicht System-Admin ist, ändert keine eigenen Rollen, gibt Rollen nur Personen mit Microsoft-Anmeldung und vergibt „Bereichsverwaltung“ mit befristeter eigener Rolle höchstens bis zu deren Ablauf. Wer „Bereichsverwaltung“ bekommt, meldet die App allen System-Admins (Hinweis ohne Namen). Rollen aus Gruppen lassen sich in der App nicht entziehen.
- **System-Admins zusätzlich:** Person sperren und entsperren (sperren beendet alle Sitzungen; nicht sich selbst, keine System-Admins und nicht den Notfallzugang), alle Sitzungen beenden.
- **Konten löschen (seit 0.67.0):** Der Worker löscht täglich gesperrte Personen 6 Monate nach dem Sperren, Personen, die es in Entra nicht mehr gibt, 6 Monate nachdem das auffiel, und Gäste 30 Tage nach dem Ende ihres Zugangs (gesperrte Gäste erst 6 Monate nach dem Sperren, sonst könnte sie jede Bereichsverwaltung gleich wieder einladen). System-Admins löschen gesperrte Personen und Gäste mit beendetem Zugang auf der Seite der Person früher (Rückfrage, nicht umkehrbar); nicht sich selbst, nicht den Notfallzugang und keine Personen mit laufendem Zugang. Mit dem Konto verschwinden Rollen, Sitzungen, Push, Benachrichtigungen, Merklisten (auch geteilte) und wartende Mails. Verlauf, Protokoll und Rückmeldungen bleiben und zeigen für alle denselben Platzhalter „Gelöschte Person“ ohne Nummer. Mit dem Konto fällt auch die Sperre weg: Solange es Zuordnungen von Entra-Gruppen gibt, bleibt ein gesperrtes Konto stehen. Fehlt es in Entra, geht das Löschen von Hand nach 31 Tagen (so lange lässt es sich dort wiederherstellen) und automatisch nach 6 Monaten. Die Seite der Person nennt den Stand.
- **Abgleich mit Entra (seit 0.67.0):** Der Worker fragt täglich je Konto, ob es die Objekt-ID noch gibt (vorhandenes Recht `User.ReadBasic.All`, nur die Kennung). Nur die eindeutige Antwort „nicht gefunden“ zählt; bei Fehlern oder wenn Entra kein einziges Konto kennt, ändert sich nichts und es wird niemand deswegen gelöscht. In Entra nur deaktivierte Konten erkennt der Abgleich nicht, sie werden in der App gesperrt.
- **Protokoll:** `person.added`, `role.granted`, `role.revoked`, `role.expired`, `person.disabled`, `person.enabled`, `person.entra_missing`, `person.deleted` (nur Grund, ohne Angabe wer), `sessions.ended`; die Seite einer Person zeigt die letzten 20 davon als „Verlauf der Rechte“.
- **Bewusst nicht:** letzte Anmeldung, Aktivität je Person, Export der Personenliste.

#### Gäste (seit 0.62.0)

- **Wer:** Personen ohne Konto bei Microsoft (`person.auth_source = gast`), eingeladen von der Bereichsverwaltung unter „Einstellungen › Personen und Rollen › Gast einladen“ mit Name, Mail und „Zugang bis“ (Pflicht, höchstens 183 Tage ab heute, mit befristeter eigener Bereichsverwaltung höchstens bis zu deren Ablauf). Ein Gastkonto hat nur die Rolle „Gast“; „Gast“ gibt es nicht über „Rolle geben“, und Gästen lassen sich keine anderen Rollen geben. Eine Mail, zu der es ein Microsoft- oder Notfallkonto gibt, und Adressen der eigenen Organisation (Domains aus `MAIL_ALLOWED_DOMAINS` und Domains vorhandener Microsoft- und Notfallkonten) lassen sich nicht als Gast einladen.
- **Rolle „Gast“ (seit 0.66.0):** sieht nur Einzelteile mit Status, Angaben, Merkmalen, Schlagworten und Fotos – ohne Wert und Änderungsdatum (seit 0.66.2, auch keine Sortierung danach), keinen Ort (Lager, Fach, Träger), keinen Verlauf, keine Mengenartikel, Transporte, Änderungsscheine und Projekte (Tätigkeit `einsehen`, in der Datenbank über `bestand_see_areas()` für Träger, Orte, Verlauf, Mengenartikel, Transporte, Änderungsscheine, Projekte und Termine; Migration 0034). Das Menü zeigt nur „Bestand“. Freitexte (Notiz, Beschreibung) sieht der Gast, wie sie erfasst sind. Bis 0.65: liest wie „Nur lesen“, aber ohne Namen anderer Personen (Verlauf, Bewegungen, Transporte zeigen „–“), ohne Exporte (Tätigkeit `exportieren`), Merklisten und Belege (Tätigkeit `merken`, zusätzlich RLS auf `watchlist` und `watchlist_entry`). Gäste können nichts ändern.
- **Einladung:** einmal gültiger Link `/anmelden/gast/einrichten/<token>`, 72 Stunden, in der Datenbank nur der SHA-256. Die App zeigt ihn der Bereichsverwaltung einmal; sie gibt ihn selbst weiter (keine Mail an Externe). Eine neue Einladung macht ältere ungültig. Ein Gast in einem weiteren Bereich bekommt nur die Rolle. „Zugang neu einrichten“ (und ein Link für einen noch nicht eingerichteten Gast) gibt einen neuen Link, löscht Passwort und Authenticator und beendet die Sitzungen – aber nur, wenn die einladende Person alle Bereiche verwaltet, in denen der Gast eine gültige Rolle hat, oder System-Admin ist; sonst eine neutrale Meldung, nichts ändert sich.
- **Einrichten:** Passwort (12–200 Zeichen, zweimal, nicht die Mailadresse, nicht leicht zu erraten: Wiederholungen, nur Ziffern, häufige Bausteine) und Authenticator-App (TOTP, QR-Code mit bwip-js, Schlüssel zum Abtippen, `otpauth`-Link). Der Schlüssel entsteht beim ersten Öffnen des Links und bleibt beim Neuladen gleich. Ein Code bestätigt die Verbindung. Danach gilt der Link nicht mehr. Ungültige Links sehen alle gleich aus. Bremse 30 Aufrufe je Adressbereich in 15 Minuten.
- **Anmelden:** `/anmelden/gast` mit Mail, Passwort und Code in einem Schritt; höchstens 5 Versuche je Mail und Adressbereich und 20 je Adressbereich in 15 Minuten, gezählt vor der Prüfung; eine Meldung für alle Fehler. Nur aktive Gastkonten mit Zugang und mindestens einer gültigen Rolle. Sitzung 2 Stunden ohne Aktivität, höchstens 12 Stunden, endet sofort mit dem Zugang.
- **Passwort ändern:** `/zugang` nur für Gast-Sitzungen (sonst 404), mit altem Passwort und Code; danach enden die anderen Sitzungen.
- **Ende:** Mit „Zugang bis“ enden Rolle und Zugang; der Worker beendet Sitzungen solcher Gäste täglich und löscht Einladungen 30 Tage nach Ablauf oder Nutzung und seit 0.67.0 das Gastkonto 30 Tage nach dem Ende des Zugangs. System-Admins können Gäste sperren.
- **Protokoll:** `person.added` (`quelle: gast`), `role.granted`, `guest.invited`, `guest.reset`, `guest.setup`, `guest.setup.failed`, `guest.setup.throttled`, `guest.setup.invalid`, `guest.password.changed`, `guest.password.failed`, `login.guest.success`, `login.guest.failed` und `login.guest.throttled` (Mail nur, wenn sie gültig aussieht). Die Einrichtungsseite sendet `Referrer-Policy: no-referrer`; Fehler-Logs kürzen den Link.

#### Umstieg von Gruppen (seit 0.61.0)

- **Verwaltung › Umstieg von Gruppen** (nur System-Admins, Kachel nur solange es Zuordnungen oder Gruppenrollen gibt): Vorschau je Bereich und Rolle (Personen, davon schon in der App), Liste der Zuordnungen (nur noch entfernen, nicht anlegen).
- **„Rollen übernehmen“** (nach Rückfrage, nicht umkehrbar; ist nichts offen, 409): in einer Transaktion samt Protokoll bekommt jede **aktive** Person jede Rolle aus einer Gruppe, **zu der es die Zuordnung noch gibt**, als Rolle in der App (unbefristet, vergeben von der handelnden Person). Gültige App-Rollen bleiben unverändert, auch mit Ablauf; abgelaufene ersetzt die Gruppenrolle. Rollen gesperrter Personen und aus Gruppen ohne Zuordnung fallen weg (Vorschau nennt die Zahl). Danach werden alle Gruppenrollen und alle Zuordnungen gelöscht. Protokoll: je Rolle `role.granted` mit `quelle: gruppe` und den Gruppen, je Zuordnung `role_mapping.deleted`, dazu `roles.migrated` mit Anzahlen. Der Verlauf der Person zeigt „aus Gruppe übernommen“.
- **Hinweis auf der Seite:** Nach dem Umstieg wirkt das Herausnehmen aus einer Gruppe in Entra nicht mehr; Rollen werden in der App entzogen.
- **Anmeldung und Umstieg** laufen nicht gleichzeitig (geteilte bzw. exklusive Datenbanksperre); die Anmeldung behält nur Gruppenrollen, deren Zuordnung es noch gibt.
- **Grundlage** ist der Stand der letzten Anmeldung jeder Person. Wer in einer Gruppe ist und sich nie angemeldet hat, bekommt nichts und wird über „Person hinzufügen“ ergänzt.
- **Danach** liest die Anmeldung keine Bereichsrollen mehr aus Gruppen (es gibt keine Zuordnungen mehr). Die Admin-Gruppe für System-Admins bleibt; dafür liest die Anmeldung weiter die Gruppen der Person (`GroupMember.Read.All`).

