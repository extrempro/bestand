# Inbetriebnahme

Stand: Version 0.1.0 · 14.12.2026 (Etappe 1a).

## Server

1. Server mit Docker; die App läuft hinter dem VPN-Reverse-Proxy (TLS dort). Verwaltung über Arcane möglich.
2. `docker-compose.yml` und `.env.example` auf den Server kopieren, `.env.example` als `.env` ausfüllen:
   - `POSTGRES_PASSWORD`, `APP_DATABASE_PASSWORD`: je ein eigenes Passwort (`openssl rand -hex 24`).
   - `ENCRYPTION_KEY`: `openssl rand -base64 32`. Sicher aufbewahren; ohne ihn ist der Notfallzugang nicht mehr nutzbar.
   - `ORIGIN`: die Adresse, unter der die App über den Proxy erreichbar ist.
   - `APP_BIND`: interne Adresse des Servers, auf der der Proxy die App erreicht (Standard `127.0.0.1`).
   - `ADDRESS_HEADER`, `XFF_DEPTH`: wie der Proxy die echte Client-Adresse weitergibt (für Protokoll und Fehlversuche).
3. Zertifikat für Entra ablegen (siehe unten) unter dem Pfad aus `ENTRA_CERT_FILE`, Besitzer `1000:1000`, Rechte `0400`. Ohne Microsoft-Anmeldung eine leere Datei anlegen.
4. `docker compose up -d`. Die App spielt beim Start die Migrationen ein und setzt das Passwort der App-Rolle; der Worker startet danach.
5. Notfallzugang für die IT einrichten (die Adresse `https://<host>/anmelden/notfall` als Lesezeichen und im Passwortmanager ablegen: der Link auf der Anmeldeseite erscheint seit 0.58.0 nur, wenn Microsoft nicht eingerichtet ist oder die Anmeldung dort fehlschlug):

   ```
   docker compose exec app node scripts/notfall-admin.ts einrichten <kennung> <e-mail> [Anzeigename]
   ```

   Passwort und TOTP-Schlüssel erscheinen einmal; sofort im Passwortmanager bzw. in der Authenticator-App speichern. Derselbe Befehl setzt den Zugang neu (alte Sitzungen enden). Sperren: `… notfall-admin.ts sperren <kennung>`.

6. Anmelden (Notfallzugang oder Microsoft als Mitglied der Admin-Gruppe), unter **Verwaltung → Bereiche** die Bereiche anlegen, unter **Verwaltung → Personen** die Personen hinzufügen und ihnen Rollen geben (seit 0.61.0; ältere Installationen übernehmen Rollen aus Gruppen einmalig unter **Verwaltung → Umstieg von Gruppen**).

## Entra ID

1. App-Registrierung (Single Tenant), Plattform „Web“, Umleitungs-URI `ORIGIN` + `/anmelden/entra/callback`.
2. Zertifikat statt Client-Secret: Schlüssel und selbst signiertes Zertifikat erzeugen, nur das Zertifikat (`.crt`/`.cer`) in der App-Registrierung hochladen. Die Datei für den Server enthält Schlüssel **und** Zertifikat:

   ```
   openssl req -x509 -newkey rsa:3072 -nodes -days 730 -subj "/CN=bestand" -keyout key.pem -out cert.pem
   cat key.pem cert.pem > entra-cert.pem
   ```

   Ablaufdatum im Kalender vormerken; ein abgelaufenes Zertifikat lehnt die App ab.
3. API-Berechtigungen (delegiert): `openid`, `profile`, `email`, `User.Read`, `GroupMember.Read.All` mit Administratorzustimmung. Seit 0.60.0 zusätzlich eine Anwendungsberechtigung: `User.ReadBasic.All` mit Administratorzustimmung, für die Suche beim Hinzufügen von Personen und seit 0.67.0 für den täglichen Abgleich, ob Konten noch bestehen (liest nur Name, Mail und Foto aller Konten; die App fragt nur Name und Mail ab). Ohne diese Berechtigung findet die Suche nur Personen, die die App schon kennt.
4. Gruppen: eine Admin-Gruppe (`ENTRA_ADMIN_GROUP_ID`) für System-Admins. Gruppen je Bereich und Rolle braucht es seit 0.61.0 nicht mehr; nach dem Umstieg können sie in Entra gelöscht werden.
5. `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_ADMIN_GROUP_ID`, `ENTRA_CLIENT_CERT_PATH` in `.env` setzen.

## Terminplan-Schnittstelle

- In `.env` `TERMINPLAN_URL` setzen (nur https) und, falls nötig, `TERMINPLAN_TOKEN` (wird als `Authorization: Bearer …` gesendet). Beides bekommt nur der Worker. Leer = kein Abruf.
- Danach in der App unter **Verwaltung › Terminplan** die Feldzuordnung eintragen: Weg zur Liste der Projekte (z. B. `data.items`, leer = ganze Antwort), Felder für Kennung, Titel, Untertitel, Kategorie, Weg zur Liste der Termine im Projekt und deren Felder, Format von Beginn und Ende. Personennamen nie zuordnen.
- Nach dem Speichern holt der Worker innerhalb einer Minute; die Seite zeigt das Ergebnis mit Grund („Liste der Projekte nicht gefunden“, „weniger als die Hälfte“ …).
- Die Feldzuordnung gehört nicht ins Repository (öffentlich). Sie liegt in der Datenbank und ist mit der Sicherung gesichert.

## Notfall-Export

- Verzeichnis auf dem Host anlegen und dem Benutzer 1000 (node im Container) geben, z. B. `install -d -o 1000 -g 1000 -m 0750 /srv/bestand-notfall`; in `.env` `NOTFALL_HOST_DIR=/srv/bestand-notfall`.
- Das Verzeichnis liegt **nicht** im Ziel der Sicherung und nicht auf dem Datenbank-Volume, ist aber selbst gesichert bzw. auf einem zweiten Speicher gespiegelt, damit es bei einem Ausfall des Servers lesbar bleibt.
- Leserechte nur für die IT und die Bereichsverwaltungen (Gruppe auf dem Host bzw. Freigabe); die Dateien enthalten den ganzen Bestand aller Bereiche, aber keine Namen von Personen.
- Nur der Worker bindet das Verzeichnis ein, die App nicht.
- Inhalt: je Tag ein Ordner `JJJJ-MM-TT` mit `<kurzname>.csv` und `<kurzname>.pdf` je Bereich und zuletzt der Marke `.fertig` (fehlt sie, ist der Lauf nicht vollständig); gelöscht wird nach 14 Tagen. Der Worker schreibt täglich um 02:47 Uhr und beim Start, wenn der Ordner des Tages fehlt; das Protokoll des Workers zeigt „Notfall-Export: …“.
- Im Notfall: PDF ausdrucken oder CSV in Excel öffnen (Daten › Aus Text/CSV, falls Umlaute falsch erscheinen).

## Mail (Microsoft Graph)

Seit 0.15.0 sendet der Worker Mails (zuerst: Mindestbestand) aus einem Funktionspostfach. Ohne `MAIL_SENDER`, `MAIL_ALLOWED_DOMAINS` und die Entra-Angaben gibt es nur Hinweise in der App.

1. Funktionspostfach anlegen (z. B. `bestand@example.com`), in `.env` als `MAIL_SENDER`.
2. `MAIL_ALLOWED_DOMAINS` auf die eigenen Mail-Domains setzen (Komma-getrennt). Andere Empfänger werden nie angeschrieben.
3. **Senderecht nur für dieses Postfach** über RBAC für Anwendungen in Exchange Online, **nicht** als Anwendungsberechtigung `Mail.Send` in Entra (die gälte für alle Postfächer):
   ```powershell
   New-ServicePrincipal -AppId <Anwendungs-ID> -ObjectId <Objekt-ID der Unternehmensanwendung> -DisplayName "Bestand"
   New-ManagementScope -Name "Bestand Postfach" -RecipientRestrictionFilter "PrimarySmtpAddress -eq 'bestand@example.com'"
   New-ManagementRoleAssignment -App <Anwendungs-ID> -Role "Application Mail.Send" -CustomResourceScope "Bestand Postfach"
   Test-ServicePrincipalAuthorization -Identity <Anwendungs-ID> -Resource bestand@example.com
   ```
   Die Objekt-ID stammt aus „Unternehmensanwendungen“, nicht aus „App-Registrierungen“. Änderungen wirken nach bis zu zwei Stunden.
4. Der Worker braucht dasselbe Zertifikat wie die App (Secret `entra-cert`) und ausgehend https zu `login.microsoftonline.com` und `graph.microsoft.com`.
5. Beim Start meldet der Worker „Mail: aktiv …“ bzw. „nicht eingerichtet“. Jede gesendete oder endgültig gescheiterte Mail steht im Protokoll (ohne Adresse, nur Domain bzw. Fehlercode).

## Löschfrist im Verlauf

- In `.env` `GESCHAEFTSJAHR_BEGINN` auf den Beginn des Geschäftsjahres setzen (MM-TT, z. B. `01-01`; der 29.02. ist nicht erlaubt). Ein falscher Wert lässt den Worker beim Start abbrechen.
- Der Worker entfernt beim täglichen Aufräumen (03:17 Uhr) die Namen aus dem Verlauf, wenn nach dem Geschäftsjahr des Eintrags zwei volle Geschäftsjahre vorbei sind (Transporte und Änderungsscheine: ab der letzten Änderung, auch offene); Zahl und Stichtag stehen im Log (`history`, `stichtag`), beim Start nennt der Worker den Beginn des Geschäftsjahres – fehlt `GESCHAEFTSJAHR_BEGINN`, gilt der 1. Januar.
- Sicherungen enthalten die Namen weiter, bis sie nach ihrer eigenen Frist gelöscht werden.

## Konten löschen

- Der Worker löscht beim täglichen Aufräumen Gäste 30 Tage nach dem Ende ihres Zugangs sowie gesperrte und in Entra nicht mehr vorhandene Personen nach 6 Monaten; die Zahl steht im Log (`konten`). Das lässt sich nicht rückgängig machen.
- Vorher fragt er Entra, welche Konten es noch gibt. Dafür braucht es die Anwendungsberechtigung `User.ReadBasic.All` und `ENTRA_*` im Worker. Schlägt der Abgleich fehl, meldet „Betrieb“ das Aufräumen als gestört, und niemand wird wegen eines fehlenden Kontos gelöscht.
- In Entra nur deaktivierte Personen erkennt die App nicht: in der App unter „Verwaltung › Personen“ zusätzlich sperren.
- Solange es noch Zuordnungen von Entra-Gruppen gibt, bleiben gesperrte Konten stehen (siehe „Umstieg von Gruppen“).
- Nach dem Zurückspielen einer Sicherung sind gelöschte Konten wieder da, bis der Worker sie erneut löscht; von Hand gelöschte noch einmal löschen.

## Web-Push

- Der Worker braucht ausgehend https (443) zu den Push-Diensten: `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `web.push.apple.com`, `*.notify.windows.com`. Sonst bleibt es bei Hinweisen in der App.
- `ORIGIN` muss auch für den Worker gesetzt sein (Compose übernimmt es aus `.env`) und mit `https://` beginnen; daraus entstehen Links und der VAPID-Absender. Ohne https sendet der Worker keinen Push.
- Braucht der Worker für ausgehende Verbindungen einen Proxy: `web-push` nutzt keine Umgebungsvariable `HTTPS_PROXY`; dann die Ziele in der Firewall direkt freigeben.
- Den VAPID-Schlüssel erzeugt die App beim ersten Aufruf der Seite „Benachrichtigungen“ und speichert ihn mit `ENCRYPTION_KEY` verschlüsselt. Wird `ENCRYPTION_KEY` getauscht, Eintrag `push.vapid` in `app_setting` löschen; alle schalten Push dann neu ein.
- Geteilte Handscanner: beim Einschalten „nur bis zum Abmelden“ wählen. iPhone/iPad: Bestand erst als App installieren.

## Updates

`BESTAND_VERSION` in `.env` anheben, `docker compose pull && docker compose up -d`. Migrationen laufen beim Start.

## Überwachung (seit 0.65.0)

`BETRIEB_TOKEN` in `.env` setzen: zufällig erzeugen mit `openssl rand -hex 32` (mindestens 32 Zeichen und 10 verschiedene, sonst gilt der Zugang als nicht eingerichtet). In der Überwachung (z. B. Zabbix, Element „HTTP-Agent“) `https://bestand.example.com/health/betrieb` abfragen, Header `Authorization: Bearer <BETRIEB_TOKEN>`, Statuscodes `200,503` zulassen. Trigger: Status 503 oder `status` ≠ `ok`; die Antwort nennt je Aufgabe den Zustand (`ok`, `warnung`, `fehler`, `veraltet`, `wartet`, `aus`) und den Worker (`ok`, `veraltet`, `fehlt`, `neustarts`). Alle 5 Minuten reicht. Ohne `BETRIEB_TOKEN` antwortet der Endpunkt 404. Den Stand zum Lesen gibt es unter „Verwaltung › Betrieb“.

## Sicherung

**Fotos:** Das Volume `files` (Dateiablage) gehört mit in die Sicherung, zusammen mit `db-data` (die Datenbank verweist auf die Dateien). Das Volume liegt auf einem verschlüsselten Datenträger des Hosts (z. B. LUKS); die App verschlüsselt die Dateien nicht selbst.

[OFFEN, Etappe 2] Funktionspostfach für den Mailversand (Senderecht nur für dieses Postfach) folgt mit Etappe 4. Tägliche Sicherung der Datenbank mit Wiederherstellungstest; Notfall-Export getrennt von der Sicherung. Bis dahin das Volume `db-data` mit den Mitteln des Servers sichern.

## GitHub-Einstellungen

Gesetzt (Stand 14.12.2026):

- Ruleset für `main`: Löschen und Force-Push blockiert, Änderungen nur per Pull Request (0 Freigaben), keine Ausnahmenliste. Pflichtprüfungen nach dem ersten Lauf der Workflows eintragen: `check`, `docker`, `docs`, `e2e`, `sicherheitskritisch`, `Semgrep`, `Betterleaks`, `Trivy`, `CodeQL`.
- Actions: Workflow-Rechte nur lesend, Actions dürfen keine Pull Requests anlegen oder freigeben.
- Private Vulnerability Reporting an, Dependabot-Meldungen und -Sicherheitsupdates an.
- Secret Scanning mit Push Protection an.
- CodeQL: kein „Default setup“ (der Workflow `codeql.yml` ist das „Advanced setup“).
- Head-Branches nach dem Merge automatisch löschen; Wiki aus.
- GitHub-App für Claude nur für ausgewählte Repositorys.

## Geräte

### Handscanner

- Scanner-Software so einstellen, dass Codes **als Tastatureingabe mit Enter am Ende** gesendet werden.
- Auf einer Scan-Seite den Modus „Handscanner“ wählen; das Gerät merkt sich die Wahl. Das Eingabefeld behält dann den Fokus, die Bildschirmtastatur bleibt zu.
- Geteilte Geräte: Jede Person meldet sich zu Schichtbeginn selbst an und am Ende mit „Person wechseln“ ab. Die Sitzung läuft sonst bis zu 12 Stunden weiter.
- [OFFEN] Modell und Betriebssystem.

### Mindestversionen der Browser (seit 0.35.0)

- Chrome, Edge und Android-WebView ab 123, Safari ab 17.5, Firefox ab 120. Ältere Browser kennen `light-dark()` nicht und zeigen die Seite ohne Farben.
- Handscanner: Chrome bzw. WebView über den Play Store aktuell halten (bei verwalteten Geräten in der Geräteverwaltung freigeben).

### Kamera (Handy, Tablet)

- Der Browser fragt beim ersten Scan nach der Kamera; „Erlauben“ wählen. Abgelehnt: in den Website-Einstellungen des Browsers wieder freigeben.
- Die Kamera braucht https (über den Reverse-Proxy gegeben).
- Wo der Browser keine eingebaute Erkennung hat (iOS, Firefox), lädt die App einmalig eine Erkennung von etwa 1 MB vom eigenen Server.

### App installieren (PWA)

- Handy und Tablet: Seite im Browser öffnen, „Zum Startbildschirm hinzufügen“ bzw. „App installieren“. Handscanner (Android): in Chrome „App installieren“.
- Verwaltete Geräte: die Adresse der App per Intune als Web-App bzw. Verknüpfung verteilen.
- Die App braucht https (über den Reverse-Proxy) und eine Verbindung; ohne Verbindung erscheint „Keine Verbindung“.
- Nach einem Update zeigt die App „Eine neue Version von Bestand ist da“ mit „Neu laden“; beim nächsten Seitenwechsel lädt sie ohnehin neu.

### Etikettendruck

- Die App erzeugt ein PDF mit einer Seite je Etikett (Format groß 150 × 100 mm oder klein 62 × 29 mm), erreichbar über „Etiketten drucken“ auf den Seiten eines Lagerblocks, einer Fläche, eines Fachs, eines Trägers und in der Trägerliste (nach Suche).
- Beim Drucken **„Tatsächliche Größe“ bzw. 100 %** wählen, nicht „An Seite anpassen“; im Druckertreiber das Etikettenformat einstellen.
- Probedruck: Etikett mit dem Handscanner lesen – die Suche muss das Fach bzw. den Träger finden (QR-Code und Barcode enthalten die Bezeichnung ohne Leerzeichen).
- Das PDF entsteht in einem eigenen Thread der App; bei 2000 Etiketten dauert es einige Sekunden. Laufen schon mehrere Druckaufträge, kommt „Bitte gleich noch einmal“.
- [OFFEN] Drucker und Material: große Etiketten, waschfeste Textiletiketten, Etiketten für Träger; ob ein Drucker eine eigene Druckersprache braucht.
