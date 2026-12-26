# Sicherheit – Nachweis OWASP ASVS 5.0 Level 2

Stand: 15.12.2026 · Version 0.19.0 (Etappe 1 bis 4, Profile schalten Funktionen; Gesamtprüfung siehe unten). Grundlage: OWASP ASVS 5.0.0, Level 2.

Schutzbedarf: **normal** (nur intern, keine Schreibrechte in anderen Systemen). Anforderungen: [`spec.md`](spec.md), Kapitel 12. Sicherheitskritische Pfade: [`.github/sicherheitskritisch.txt`](../.github/sicherheitskritisch.txt).

## Prüfung Etappe 1a (14.12.2026)

Erstprüfung des Grundgerüsts. Geprüft wurde ein Produktions-Build mit eigener PostgreSQL-Datenbank (Besitzer ohne Superuser, App-Rolle mit RLS), Testdaten mit zwei Bereichen und drei Personen (nur lesen in A; bearbeiten in A und Bereichsverwaltung in B; System-Admin ohne Bereichsrolle) sowie einem Notfallzugang. Vorgehen: eigene Prüfung mit echten Anfragen (curl, Playwright), danach ein unabhängiger Prüfer, der nur Adresse, Testzugänge und Code bekam. Alle Funde wurden selbst nachgestellt, behoben und der Angriff wiederholt.

### Funde und Korrekturen (eigene Prüfung)

| # | Fund | Schwere | Stand |
|---|---|---|---|
| E1 | Notfallzugang nur je Konto begrenzt, nicht je Absender | niedrig | behoben: Begrenzung je Adressbereich (`rate-limit.ts`), siehe auch P2 |

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| P1 | Wartezeit nach Fehlversuchen mit parallelen Anfragen umgehbar (Zähler erst nach der Passwortprüfung erhöht) | mittel | behoben: Versuch wird vor der Prüfung synchron gezählt; 40 parallele Anfragen → genau 5 geprüft, 35 × 429 (Test `rate-limit.test.ts`, live wiederholt) |
| P2 | Keine Begrenzung je Adressbereich; unbekannte Kennungen erzeugen unbegrenzt Argon2-Last | mittel | behoben: 20 Versuche je Adressbereich in 15 Minuten, vor jeder Prüfung (auch für unbekannte Kennungen) |
| P3 | Dritte können den Notfallzugang dauerhaft aussperren (Wartezeit nur am Konto) | mittel | behoben: Begrenzung je Kennung **und** Adressbereich; fremde Absender sperren nur sich selbst. Gegen verteiltes Raten schützen das zufällige Passwort (≈ 140 Bit) und TOTP |
| P4 | Kennungen über 429-Meldung und Antwortzeit erratbar | niedrig | behoben: Begrenzung gilt für jede eingegebene Kennung gleich, auch für unbekannte |
| P5 | `ziel=/.//fremd.example` ergab nach dem Auflösen `//fremd.example`; nur SvelteKit verhinderte die Weiterleitung (500) | niedrig | behoben: Ergebnis wird nach dem Auflösen erneut geprüft; Tests in `ziel.test.ts` |
| P6 | Anwendung arbeitete als PostgreSQL-Superuser (Compose) | mittel | behoben: eigene Besitzer-Rolle ohne Superuser und BYPASSRLS (Init-Skript in `docker-compose.yml`), Superuser nur zur Verwaltung; CONNECT für PUBLIC entzogen, App-Rolle ausdrücklich berechtigt; Prüfung im Container-Rauchtest |
| P7 | Protokoll ohne Anmeldung flutbar; Ansicht nur letzte 200 Einträge | niedrig | behoben: Einträge ohne Anmeldung je Adressbereich begrenzt (30 in 15 Minuten, danach ein Eintrag „audit.suppressed“); Protokoll seitenweise |
| P8 | Pflichtprüfung „sicherheitskritisch“ lief mit dem Skript aus dem Pull Request; Lücken in der Pfadliste | niedrig | behoben: Skript aus dem Basis-Commit; Bereichsseiten, Fehlerseite und `net.ts` ergänzt. Rest akzeptiert: Wer Workflows ändern und selbst mergen darf, kann die Prüfung abschalten (eine Person pflegt das Repo; die Prüfung ist Erinnerung, keine Zugriffskontrolle) |
| P9 | `.dockerignore` schloss `secrets/` nicht aus (Entra-Schlüssel im Build-Kontext beim Selbstbauen) | niedrig | behoben: `secrets`, `.ci-secrets`, `*.pem`, `*.key` ausgeschlossen |
| P10 | Sicherheits-Header fehlen bei statischen Dateien, CSRF-Ablehnung und Weiterleitung aus `handle` | Info | akzeptiert: statische Dateien liefert der Adapter vor `handle` aus (nur eigene Dateien, keine Nutzerinhalte). Der Reverse-Proxy setzt die Header zusätzlich (offener Punkt Betrieb) |
| P11 | Rechte aus Entra gelten bis zum Ende der Sitzung (höchstens 7 Tage); Adresswechsel auf die eines anderen Kontos führte zu Fehler 500 | Info/niedrig | Adresskonflikt behoben (Ablehnung „conflict“, Test). Sitzungsdauer: Höchstdauer auf 12 Stunden gesenkt (Entscheidung 14.12.2026); Sperren und Gruppen aus Entra wirken spätestens dann |
| P12 | Basis-Images nicht per Digest festgelegt, `BODY_SIZE_LIMIT` 16 MB auch ohne Uploads | Info | `BODY_SIZE_LIMIT` auf 1 MB bis zu den Uploads (Etappe 2). Digests: offen |
| P13 | Falscher `ENCRYPTION_KEY` zählte als Fehlversuch, ohne Hinweis | Info | behoben: Prüfung beim Start mit Meldung im Log; eigener Grund `key_unreadable` im Protokoll (Test) |

Hinweis zur Prüfung: Die Testinstanz lief beim Prüfer versehentlich mit einem anderen `ENCRYPTION_KEY` als beim Einrichten des Notfallzugangs. Erfolgreiche Anmeldung und Wiederverwendung eines Codes wurden danach in den Browser-Tests und DB-Tests nachgeholt.

### Ohne Fund geprüft

- Zugriffsmatrix aller Seiten, `__data.json` und Formular-Aktionen je Rolle: fremder Bereich → 404, Verwaltung ohne System-Admin → 403, System-Admin ohne Bereichsrolle sieht keine Bereichsdaten, ohne Anmeldung → Weiterleitung bzw. 401.
- Pfadtricks (`/_app/%2e%2e/…`, `%2f`, `/health/../…`) umgehen die Anmeldung nicht.
- RLS: App-Rolle ohne Person sieht nichts, mit Person nur eigene Bereiche; kein Zugriff auf Konten, Sitzungen, Rollen, Protokoll; kann nichts anlegen; `SECURITY DEFINER` mit festem `search_path`.
- CSRF (fremde und fehlende Origin, `text/plain` → 403), keine CORS-Header, TRACE abgelehnt.
- Gespeichertes XSS über Bereichsname und Kennung im Protokoll: korrekt kodiert, kein `{@html}`.
- Injection: nur parametrisierte Abfragen; Slug und GUID geprüft; `ALTER ROLE` sicher maskiert.
- Weitere Rücksprungziele (`//`, `/\`, `%5C`, `%09`, CRLF, absolute Adressen).
- Größen: Formular über dem Limit → 413, lange Adresse → 431; Host-Header ignoriert.
- Abmelden löscht die Sitzung; Cookie `__Host-`, HttpOnly, Secure, SameSite=Lax; Token 256 Bit, gespeichert nur als SHA-256.
- Header auf App-Seiten (CSP mit Nonce, `frame-ancestors 'none'`, `form-action 'self'`, HSTS, nosniff, Referrer-/Permissions-Policy, COOP/CORP, `Cache-Control: private, no-store`); Fehlerseiten ohne Interna.
- OIDC im Code: PKCE S256, state und nonce (Cookie wird beim Rücksprung gelöscht), private_key_jwt mit Zertifikat, Aussteller per Discovery, Prüfung von `tid` und `oid`, Abgleich mit Graph `me.id`, keine Verknüpfung über die Mail-Adresse, Weiterleitung nur zu `login.microsoftonline.com`, Graph nur unter fester Basisadresse ohne Weiterleitungen.
- Workflows mit `permissions: contents: read`, Actions per Commit-SHA, Trivy und Betterleaks mit fester Version bzw. Prüfsumme.
- Image: nicht root, schreibgeschützt, `cap_drop: ALL`, `no-new-privileges`, ohne npm, Port nur auf `APP_BIND`.

### Nicht geprüft

- Entra live (in der Testumgebung nicht eingerichtet); Ablauf nur im Code und mit Tests gegen eine nachgebildete Graph-Antwort.
- Docker-Build und Container lokal (in der Arbeitsumgebung kein Docker); das übernimmt der CI-Job `docker` (Rauchtest, Trivy).
- Lokal lief PostgreSQL 16 statt 18; CI testet mit 18.
- Inaktivitäts-Abläufe live (nur DB-Tests).

### Nachprüfung CodeQL zu PR #1 (14.12.2026)

| # | Fund | Schwere | Stand |
|---|---|---|---|
| C1 | `entra.ts`: SHA-1 für den Fingerabdruck des Zertifikats (x5t) | niedrig | behoben: SHA-256-Fingerabdruck (`x5t#S256`) und Signatur mit PS256 (RSA-PSS), wie Microsoft es für x5t#S256 vorsieht. Nicht gegen echtes Entra geprüft |
| C2 | `scripts/notfall-admin.ts`: Passwort im Klartext ausgegeben | Info | akzeptiert: gewollt – das zufällige Passwort erscheint genau einmal in der Konsole des Servers (nur wer `docker compose exec` darf), nicht im Log der Anwendung oder im Protokoll. Meldung in GitHub als „Won't fix“ mit diesem Grund schließen |

## Nachprüfung Etappe 1b-1 – Lager (14.12.2026)

Neu: Lager einrichten, Fächer ändern, Trägertypen und Serien, Ein- und Auslagern, Suche, Auslastung (`src/lib/server/lager.ts`, `src/lib/server/bereich.ts`, `src/lib/lager.ts`, `src/routes/(app)/bereich/**`, `drizzle/0002_lager.sql`, `drizzle/0003_lager_rls.sql`). Geprüft mit Produktions-Build, zwei Bereichen und fünf Personen (Nur lesen, Bearbeiten, Transport, Bereichsverwaltung, System-Admin ohne Bereichsrolle). Eigene Prüfung und unabhängiger Prüfer (nur Adresse, Testzugänge, Code); alle Funde nachgestellt, behoben und erneut angegriffen.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| L1 | RLS für Träger erlaubte jede Spalte (auch Bereich, Kennung, Typ); Bewegungen konnten auf Fächer anderer Bereiche zeigen; ungenutzte DELETE-Rechte; Rollen galten in der Datenbank auch in abgeschalteten Bereichen | mittel | behoben: Spaltenrechte (Träger nur Fach, Ort außerhalb, bereit; Fächer nur Bezeichnung, Art, Fassung, Sperre), kein DELETE außer zulässigen Typen, Fremdschlüssel der Bewegungen mit Bereich, `bestand_area_roles` prüft `area.active`; DB-Tests und live wiederholt |
| L2 | Ein Lagerblock konnte Fächer mit gleichem Suchschlüssel bekommen (z. B. „K0111“ und „K111“) | niedrig | behoben: Prüfung im Schema und eindeutiger Index je Bereich für Fächer |
| L3 | Gleichzeitige Anfragen umgingen die Prüfung auf doppelte Namen; Serien gaben dann 500 | niedrig | behoben: eindeutiger Index, Fehler abgefangen mit verständlicher Meldung (Test mit parallelen Anfragen) |
| L4 | Fassung ließ sich unter die Belegung senken, zulässige Typen konnten eingelagerte Träger ausschließen; Formular ohne Typauswahl setzte still „alle Typen“ | niedrig | behoben: beides abgelehnt mit Hinweis; ohne Auswahl Fehlermeldung |
| L5 | Bezeichnungen mit Richtungs- und Null-Breite-Zeichen; Suchschlüssel verlor Buchstaben außerhalb A–Z und rechnete lange Zahlen ungenau; Feldname konnte einem gültigen früheren Namen entsprechen | niedrig | behoben: `cleanLabel` (NFKC, unsichtbare und Steuerzeichen entfernt), Suchschlüssel mit allen Buchstaben und führenden Nullen als Text; frühere Namen zählen bei der Prüfung mit (außer die eigenen) |
| L6 | Aktionen auf fremde Träger antworteten mit 400 statt 404 | Info | behoben: 404 vor jeder Aktion |
| L7 | „Bereit zum Einlagern“ ohne Protokoll; Namen im Verlauf auch für „Nur lesen“ | Info | Protokoll ergänzt; Namen im Verlauf laut Spec gewollt, in `docs/datenschutz.md` vermerkt |

### Ohne Fund geprüft

- Alle neuen Seiten und 13 Formular-Aktionen je Rolle: Nur lesen 403 bei jeder Aktion, Transport und Bearbeiten 403 beim Einrichten, System-Admin ohne Rolle und fremde Bereiche 404.
- Bereichstrennung im Code: Fächer, Träger und Typen anderer Bereiche über Adressen, Formularfelder und Mehrfachauswahl.
- Ein- und Auslagern: gesperrt, nur Teile, nicht zulässig (auch mit Bestätigung), Rückfrage; 7 parallele Buchungen in ein Fach: eine erfolgreich, die anderen mit Rückfrage (Sperre je Fach).
- Gespeichertes XSS über Bezeichnungen, Feldnamen, Ort, Typname, Maße und Hinweise; Injection; CSRF; Weiterleitung bei einem Suchtreffer nur innerhalb der App; Header; Fehlerseiten.
- Ressourcen: 2000 Fächer anlegen 0,27 s, Ansicht 0,17 s, gemeinsames Ändern 0,54 s (nur Bereichsverwaltung, Obergrenzen im Code).

### Nicht geprüft

- Etikettendruck (noch nicht gebaut), lose Teile (ab Etappe 2).

## Nachprüfung Etappe 1b-2 – Bereichseinstellungen (14.12.2026)

Neu: Seite „Einstellungen“ (Arten, Merkmale, Kataloge), Bereiche bearbeiten (Name, Profile, aktiv), Ort beim Auslagern aus dem Katalog (`src/lib/server/einstellungen.ts`, `src/lib/bereich.ts`, `src/lib/server/verwaltung.ts`, `src/lib/server/lager.ts`, `src/routes/(app)/bereich/**`, `src/routes/(app)/verwaltung/bereiche/*`, `drizzle/0004_*`–`0006_*`). Geprüft mit Produktions-Build, zwei Bereichen und fünf Personen. Unabhängiger Prüfer nur mit Adresse, Testzugängen und Code (ohne diese Datei); alle Funde nachgestellt, behoben und erneut angegriffen.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| S1 | Gleichzeitig angelegte Art und Trägerserie konnten dieselbe Vorsilbe bekommen (Prüfen, dann Einfügen ohne Sperre) | niedrig (ab Etappe 2 mittel: Scan nicht mehr eindeutig) | behoben: Sperre je Bereich (`lockPrefixes`, Advisory-Sperre) in beiden Abläufen; DB-Test mit parallelen Anfragen, live mit vier parallelen Paaren wiederholt |
| S2 | Unsichtbare Zeichen außerhalb der bisher entfernten Kategorien (z. B. Füllzeichen, leeres Braille, CGJ, kombinierende Zeichen ohne Grundzeichen) umgingen die Eindeutigkeit von Tags, Orten, Arten und Werten | niedrig | behoben: `cleanLabel` entfernt zusätzlich `Default_Ignorable_Code_Point`, Hangul-Füllzeichen, U+2800 und führende kombinierende Zeichen; Unit- und DB-Tests. Verwechselbare Buchstaben anderer Schriften (z. B. kyrillisch) bleiben möglich, siehe offene Punkte |
| S3 | Bereichsname nicht bereinigt (Richtungszeichen, Null-Breite); NUL-Byte führte zu 500 | niedrig | behoben: `cleanLabel` beim Anlegen und Ändern; live wiederholt (200, Zeichen entfernt) |
| S4 | Keine Gesamtgrenze für Katalogeinträge, Merkmale und Arten; Einstellungsseite wuchs unbegrenzt | niedrig | behoben: höchstens 500 Einträge je Katalog, 100 Merkmale, 100 Arten je Bereich; Auswahlwerte in der DB auf 200 und 32 KB begrenzt |
| S5 | Datenbank prüfte beim Ort außerhalb nur den Bereich, nicht Katalog und Aktivität | Info | behoben: Trigger `bestand_check_place` an Träger und Bewegungen (nur Katalog „Orte außerhalb“, beim Setzen nur aktive) |
| S6 | Spaltenrechte weiter als nötig (Kennungsaufbau änderbar, `next_number` beim Anlegen frei wählbar); keine Längenprüfung in der DB | Info | behoben: UPDATE nur auf benötigte Spalten, Richtlinie verlangt `next_number = 1` beim Anlegen, Prüfregeln für Längen und Auswahlwerte (`drizzle/0006`) |
| S7 | Protokoll ohne Inhalt der Änderung; abgewiesene Zugriffe nicht protokolliert | Info | teilweise behoben: neue Aktionen protokollieren die geänderten Felder (Name, aktiv, Ort); „0 hinzugefügt“ wird nicht mehr protokolliert. Protokoll abgewiesener Zugriffe offen |

### Ohne Fund geprüft

- Seite und alle sechs Aktionen der Einstellungen je Rolle: Nur lesen, Bearbeiten, Transport 403; System-Admin ohne Rolle und fremde Bereiche 404; Datenendpunkt ohne Daten.
- IDs aus fremden Bereichen in `id` und `ort`, Tag oder ausgeblendeter Eintrag als Ort; Bereichstrennung, Spaltenrechte und DELETE direkt als App-Rolle.
- Zusätzliche Formularfelder (z. B. Vorsilbe, `next_number`, `area_id`) werden ignoriert; ungültige Auswahlwerte 400; Anfragen über 1 MB 413.
- Abschalten eines Bereichs wirkt sofort (Seiten, Aktionen und Datenbank).
- Gespeichertes XSS über Namen, Werte, Farbcodes und Katalogeinträge; SQL-Injection über die Vorsilbe; CSRF; Fehlerseiten ohne Interna.

### Nicht geprüft

- Darstellung und Barrierefreiheit hat der Prüfer nicht geprüft (dafür laufen die E2E-Tests mit axe in allen Geräteprofilen); Service Worker und PWA folgen mit Etappe 2.

## Nachprüfung Etappe 1b-3 – Etikettendruck (14.12.2026)

Neu: PDF-Etiketten für Fächer und Träger (`src/routes/(app)/bereich/[slug]/etiketten/+server.ts`, `src/lib/server/pdf/*`, `src/lib/etiketten.ts`), neue Abhängigkeiten `bwip-js` 4.11.4 und `pdfkit` 0.21.0 (feste Versionen). Unabhängiger Prüfer nur mit Adresse, Testzugängen und Code (ohne diese Datei); Funde nachgestellt, behoben und live erneut angegriffen.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| D1 | Eine Person konnte mit abgebrochenen Anfragen die Warteschlange füllen und den Druck für alle Bereiche blockieren; abgebrochene Aufträge liefen weiter | niedrig | behoben: je Person höchstens ein Auftrag, in der App höchstens drei; Abbruch der Verbindung entfernt den Auftrag bzw. beendet den Thread; Zeitgrenze 30 s. Test und live wiederholt |
| D2 | `format=__proto__`/`toString` passierte die Prüfung, 500 und Thread-Start | niedrig | behoben: nur eigene Schlüssel (`Object.hasOwn`), 400 |
| D3 | HEAD erzeugte das ganze PDF und einen Protokolleintrag | Info | behoben: 405 vor dem Erzeugen |
| D4 | Fremde Seiten konnten per Navigation einen Druck auslösen (Cookie `SameSite=Lax`) | Info | behoben: `Sec-Fetch-Site` muss `same-origin` oder `none` sein, sonst 403 |
| D5 | Protokoll ohne Angabe, was gedruckt wurde | Info | behoben: Ort bzw. Träger, Reihe oder Suchanfang, Anzahl, Format |
| D6 | `src/lib/etiketten.ts` (Formatprüfung) fehlt in `.github/sicherheitskritisch.txt` | Info | behoben: auf Auftrag aufgenommen |
| D7 | Schwachstellen-Datenbanken für die neuen Abhängigkeiten nicht abgefragt (Prüfer ohne Netz) | Info | eigene Prüfung: `npm audit --omit=dev` ohne Fund; CI (Trivy) prüft bei jedem PR |

### Ohne Fund geprüft

- Rechte: Nur lesen und Transport 403, System-Admin ohne Rolle und fremde Bereiche 404, Orte und Träger anderer Bereiche 404 (RLS und `area_id`).
- Parameter: mehrfache Werte, Pfadzeichen, NUL, lange Werte, Steuer- und Richtungszeichen, LIKE-Platzhalter; Reihe nur bei Lagerblöcken.
- Injection in den PDF-Inhalt: Text wird hex-kodiert geschrieben, keine zusätzlichen Objekte oder Skripte; nur Standardschriften, kein fremdes SVG oder Bild.
- Header: `application/pdf`, fester Dateiname, `no-store`, `nosniff`, `X-Frame-Options: DENY`, CORP same-origin; POST 405.
- Last: 2000 Etiketten in etwa 8 s im eigenen Thread; die App antwortet währenddessen in 0,1 s; Speicher stabil, kein Leck.

### Nicht geprüft

- Echte Drucker, Handscanner und PDF-Anzeigen in Browsern; Zeitüberschreitung und Speichergrenze des Threads nur im Code.

## Nachprüfung Etappe 1c – Terminplan und Projekte (14.12.2026)

Neu: Abruf der Terminplan-Schnittstelle durch den Worker mit Feldzuordnung als Einstellung, Projekte für alle Bereiche, Projekte von Hand und Zusammenführen (`src/lib/terminplan.ts`, `src/lib/server/terminplan/*`, `src/routes/(app)/projekte/*`, `src/routes/(app)/verwaltung/terminplan/*`, `src/lib/server/auth/access.ts`, `worker/index.ts`, `drizzle/0007_*`–`0009_*`). Unabhängiger Prüfer nur mit Adresse, Testzugängen und Code (ohne diese Datei), mit eigenem Testserver für die Schnittstelle; der erste Versuch brach vor dem ersten Befehl ab (Freigabe), der zweite lief vollständig. Funde nachgestellt, behoben und live erneut angegriffen.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| T1 | Ein Termin mit Jahr 0000 oder über 9999 brach jede Übernahme ab; der Lauf blieb ohne Ergebnis stehen, der Terminplan hielt dauerhaft an | mittel | behoben: nur gültige Kalendertage und Jahre 2000–2100 (sonst übersprungen und gezählt); Übernahmefehler werden mit Grund vermerkt, ohne Daten im Log. Test und live mit dem Worker wiederholt |
| T2 | Plausibilität zählte nur Termine: ein Projekt mit genug Terminen beendete alle anderen; fehlende Terminliste löschte alle Termine eines Projekts | mittel | behoben: auch weniger als die Hälfte der aktiven gelieferten Projekte wird abgewiesen; fehlt die Terminliste, bleiben die Termine. Live wiederholt (1 statt 3 Projekte: nicht übernommen) |
| T3 | Datumswerte wurden still umgedeutet (30. Februar, 24:00, zweistellige Jahre) | niedrig | behoben mit T1 |
| T5 | Tief verschachteltes JSON innerhalb der Größengrenze braucht viel Speicher | niedrig | gemindert: Grenze 10 MB statt 20 MB, Worker mit Speichergrenze (`mem_limit` 768 MB, Heap 512 MB); Quelle ist fest konfiguriert |
| T6 | App-Rolle konnte Projekte von Hand mit beliebigen Werten in `ended`, `last_seen_at` anlegen | niedrig/Info | behoben: Richtlinie verlangt Ausgangswerte |
| T7 | Titel nach UTF-16 statt nach Zeichen gezählt/gekürzt (halbe Emoji); „Jetzt abrufen“ nicht im Protokoll; Zusammenführen auch mit beendeten Projekten; HTML-Entitäten bleiben wörtlich | Info | behoben: Zählen und Kürzen nach Zeichen (`cleanLabel`, Umwandlung), Protokoll `schedule.run_requested`. Zusammenführen mit beendeten Projekten ist gewollt (Vorhaben nach dem Ende nachgetragen). Entitäten: kosmetisch, offen |

### Ohne Fund geprüft

- Rechte über HTTP und direkt in der Datenbank: lesen jede Rolle, ohne Rolle 403 bzw. keine Zeilen; Anlegen, Ändern, Zusammenführen nur Bereichsverwaltung; gelieferte Projekte nie änderbar; Terminplan-Verwaltung nur System-Admin; `app_setting` und `import_run` ohne Rechte der App-Rolle; kein DELETE.
- Zusammenführen: doppelt, sich selbst, Ziel von Hand, Ketten und Zyklen unmöglich; 10 gleichzeitige Anfragen → genau ein Erfolg.
- CSRF, Ausgabekodierung (auch Daten aus der Schnittstelle), LIKE-Platzhalter, Steuer- und Richtungszeichen.
- Feldzuordnung: Prototyp-Wege, Tiefe, Länge, Sonderzeichen abgelehnt; Lesen nur eigener Eigenschaften.
- Abruf: Weiterleitungen (auch auf 169.254.169.254), große Antworten mit und ohne Content-Length, gzip-Bombe, späte Kopfzeilen, kein JSON, Statusfehler, fremde Protokolle und Zugangsdaten in der Adresse; mehr als 5000 Projekte ohne Schreibzugriff.
- Token nur als Kopfzeile; nicht in Datenbank, Protokoll, Warteschlange oder Log.

### Nicht geprüft

- Last mit vielen tausend Projekten und Terminen in der Datenbank; mehrere Worker gleichzeitig (Warteschlange als Singleton); die echte Schnittstelle mit der echten Feldzuordnung.

## Nachprüfung Etappe 2a – Teile, Fotos, Mengenartikel (14.12.2026)

Neu: Teile mit Kennung, Merkmalen, Ort und Verlauf, Fotos (Upload, Neukodierung im Worker, Auslieferung), Mengenartikel (`src/lib/teile.ts`, `src/lib/server/teile.ts`, `src/lib/server/mengen.ts`, `worker/bilder.ts`, `src/routes/(app)/bereich/[slug]/teile/*`, `…/mengen/*`, `src/routes/(app)/dateien/*`, `drizzle/0010_*`–`0012_*`, Dockerfile, docker-compose.yml); neue Abhängigkeit `sharp` 0.35.6. Unabhängiger Prüfer nur mit Adresse, Testzugängen und Code (ohne diese Datei); Funde nachgestellt, behoben und live erneut angegriffen.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| F1 | Eine eigene Kennung im Schema einer Art (z. B. „TL-0900“) blockierte die fortlaufende Vergabe dauerhaft | mittel | behoben: solche Kennungen werden abgelehnt; die Vergabe überspringt belegte Nummern; Meldung im automatischen Fall nicht mehr „Kennung gibt es schon“ |
| F2 | Kennungen nicht im ganzen Bereich eindeutig (Teil wie Fach, Teil wie Mengenartikel, Doppelgänger in anderer Schrift, Pfadzeichen) | niedrig bis mittel | behoben: Trigger prüft Träger, Fächer, Teile und Mengenartikel unter einer Sperre je Bereich; eigene Kennungen nur ASCII |
| F3 | Fehler 500 bei sehr großem Wert oder Gewicht | niedrig | behoben: Grenzen 20 Mio. Euro und 100 t als Feldfehler |
| F4 | Höchstzahl von 8 Fotos mit gleichzeitigen Uploads überschreitbar | niedrig | behoben: Trigger mit Sperre je Teil, Zeile beim Hochladen gesperrt |
| F5 | Richtlinien weiter als die App: Transport konnte Teile-Verlauf schreiben und Bestand direkt setzen | niedrig | behoben: Verlauf nur Bearbeiten und Bereichsverwaltung; Bestand nur über `bestand_book_stock` (Bestand und Buchung zusammen), keine direkten Rechte mehr |
| F6 | Uploads ohne Mengenbegrenzung, App ohne Speichergrenze | niedrig | behoben: je Person ein Upload gleichzeitig, 60 in 10 Minuten; App mit `mem_limit` 1 GB. Kontingent je Bereich offen |
| F7 | Falscher Content-Type an Form-Actions ergab 500 | Info | behoben: `readForm` antwortet mit 400, in allen Aktionen |
| F8 | Suche nur aus Sonderzeichen fand alles | Info | behoben |
| F9 | Ursprungsland nur auf das Format geprüft | Info | behoben: Liste ISO 3166 |
| F10 | Cache-Header der Fotos weichen vom Code ab (Hook setzt `no-store`) | Info | angeglichen: `private, no-store` |
| F11 | Verweigerte Zugriffe nicht im Protokoll; Bestandsbuchungen nur im eigenen Verlauf | Info | offen (bekannt seit 1b-2) bzw. gewollt |
| F12 | Bildverarbeitung wartete bis zu 10 Minuten, wenn die älteste Datei keinen Eingang hatte | Info | behoben: solche Dateien werden in der Runde übersprungen |
| F13 | Möglicher Überlauf der Summe in der Mengenliste | Info | behoben: Summe als bigint |

### Ohne Fund geprüft

- Rechte je Rolle und Bereich für alle neuen Seiten, Aktionen und Fotos; IDs aus fremden Bereichen in Art, Ort, Tags, Prüfstatus, Datei und Teil.
- RLS, Spaltenrechte und Trigger direkt als App-Rolle; `bestand_next_number` nur mit Recht; 20 gleichzeitige Erfassungen ohne doppelte Kennung.
- Uploads: SVG (auch als .jpg), GIF, TIFF, HEIC abgelehnt; kaputte und Polyglot-Dateien neu kodiert oder als nicht lesbar markiert, nie ausgeliefert; 15 MB + 1 Byte abgelehnt, größere Anfragen 413; Bildbombe (30 000 × 30 000) abgelehnt.
- Metadaten (EXIF mit GPS, XMP, Kommentare, ICC mit Text, PNG-Texte) in allen Ergebnissen entfernt; Ablage mit Rechten 0700/0600, Namen nur aus UUID bzw. SHA-256.
- Auslieferung: fremde, erfundene, wartende und entfernte Dateien 404; Größe nur „gross“/„klein“; Header mit nosniff, CSP `sandbox`, CORP.
- Merkmale, Tags, Filter, SQL-Versuche, XSS über alle Texte; Mengen: 20 gleichzeitige Abgänge nie unter 0.

### Nicht geprüft

- Echte Fotos von Handys (HEIC, nahe 15 MB), Speichergrenzen unter Docker, das Aufräumen nach 24 Stunden.

## Nachprüfung Etappe 2b – Scannen (14.12.2026)

Neu: Scan-Seiten mit den Aufgaben Einlagern, Auslagern, Beladen, Alles in einem und Status setzen, Kamera und Handscanner-Modus (`src/lib/server/scan/*`, `src/routes/(app)/bereich/[slug]/scannen/*`, `src/lib/components/Kamera.svelte`, `ScanFeld.svelte`, `src/lib/scan-feedback.ts`); CSP `script-src` um `'wasm-unsafe-eval'` erweitert (`vite.config.ts`); neue Abhängigkeiten `barcode-detector` 3.2.5 und `zxing-wasm` 3.1.8 (nur im Browser, WASM vom eigenen Server). Unabhängiger Prüfer nur mit Adresse, Testzugängen und Code (ohne diese Datei); Funde nachgestellt.

### Funde der eigenen Prüfung

| # | Fund | Schwere | Stand |
|---|---|---|---|
| E2b-1 | Übersicht `/scannen` für „Nur lesen“ mit 200 erreichbar (ohne Daten, ohne Aufgaben) | Info | behoben: Seite verlangt das Lager-Recht (403), Test ergänzt |

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| G1 | Statische Dateien (JS, WASM) ohne `nosniff`, CSP und CORP, weil sie am Hook vorbei ausgeliefert werden | niedrig | bekannt als P10: setzt der Reverse-Proxy; Content-Type stimmt (`application/wasm`) |
| G2 | Beladen schreibt nur den Verlauf des Teils, kein Protokoll | Info | gewollt: Teilbewegungen stehen im Verlauf mit Name und Zeit; das Protokoll bleibt für Sicherheitsereignisse |
| G3 | Status setzen erlaubt auch „ausgesondert → im Bestand“ mit Bearbeiten | Info | gewollt: gleiches Recht wie im Formular des Teils; jeder Wechsel steht im Verlauf und im Protokoll |
| G4 | `style-src 'unsafe-inline'` | Info | bekannt (Svelte-Übergänge); `script-src` mit Nonce |

### Ohne Fund geprüft

- Rechte je Rolle und Aufgabe (nur lesen 403, Admin ohne Rolle 404, Transport nur Ein- und Auslagern); Aktion einer Aufgabe über die Adresse einer anderen 404.
- Bereichstrennung in beide Richtungen mit Fach-, Träger- und Teil-IDs und Codes, auch mit Rollen in beiden Bereichen; RLS für Beladen und Status als Transport (Datenbanktest).
- Scan-Eingaben: SQL, Pfade, Nullbyte, Zeilenumbrüche, Richtungszeichen, Vollbreite (wird bewusst normalisiert), Überlänge (höchstens 40 Zeichen).
- XSS über angezeigte Bezeichnungen; CSRF (fremder oder fehlender Origin 403).
- Geschäftslogik: ausgesonderte Teile nicht beladbar, Überbelegung nur mit Bestätigung und unter Sperre je Fach, unzulässige Typen und gesperrte Fächer abgelehnt.
- Header der Scan-Seiten (CSP mit Nonce, `Permissions-Policy camera=(self)`, `no-store`); Fehlerseiten ohne Interna; kein Service Worker registriert.
- Kamerabild verlässt den Browser nicht; nur der erkannte Code wird gesendet.

### Nicht geprüft

- Kamera-Erkennung mit echtem Gerät und Etikett, echter Handscanner, Wake Lock am Tablet; Last und Zeitverhalten der Sperren.

## Nachprüfung Etappe 2c – Export und Notfall-Export (14.12.2026)

Neu: Export der Listen als CSV (`src/routes/(app)/bereich/[slug]/export/*`, `src/lib/server/export/listen.ts`, `src/lib/csv.ts`), täglicher Notfall-Export im Worker (`src/lib/server/export/notfall.ts`, `worker/index.ts`, `docker-compose.yml`, `Dockerfile`, `scripts/ci-container.sh`); Text-Merkmale bereinigt (`src/lib/teile.ts`), Größenfilter (`src/lib/server/teile.ts`). Keine neue Abhängigkeit. Unabhängiger Prüfer nur mit Adresse, Testzugängen und Code (ohne diese Datei); Funde nachgestellt, behoben und erneut geprüft.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| X1 | Notfall-Verzeichnis war am falschen Dienst eingebunden: Der Worker hätte nie schreiben können, die App hätte Zugriff gehabt | hoch | behoben: nur der Worker bindet es ein; CI-Rauchtest prüft Abschlussmarke im Worker und dass die App das Verzeichnis nicht sieht |
| X2 | Speicher: große Exporte (50 000 Teile) hielten alle Zeilen und die ganze Datei im Speicher; vier gleichzeitig über 1 GB | mittel | behoben: Teile als Stream in Blöcken über die IDs, nur nötige Merkmal-Schlüssel; insgesamt höchstens 2 Exporte gleichzeitig, Abbruch nach 2 Minuten. Nachgemessen: zwei gleichzeitige Exporte mit je 50 000 Teilen in 4,3 s, Spitze 285 MB |
| X3 | Notfall-Export folgte Symlinks (feste Temp-Datei, Tagesordner) | niedrig | behoben: Temp-Datei mit zufälligem Namen und `O_EXCL`, Tagesordner muss echtes Verzeichnis sein (`lstat`), Rechte 0750 gesetzt; Test |
| X4 | Aufbewahrung zählte Ordner statt nach Datum | niedrig | behoben: gelöscht wird nach Datum (älter als 14 Tage), ungültige Namen bleiben, Ordner in der Zukunft werden gemeldet |
| X5 | Abgebrochener Lauf wurde beim Neustart nicht nachgeholt; übersprungene Bereiche ohne Hinweis | Info | behoben: Abschlussmarke `.fertig`, Worker holt nach; Meldung im Protokoll des Workers |
| X6 | Text-Merkmale ohne Bereinigung (Vollbreite, unsichtbare Füllzeichen) | Info | behoben: wie Bezeichnungen (`cleanLabel`) |
| X7 | Fehlender `Sec-Fetch-Site` wird zugelassen | Info | bewusst: wie Etiketten; ältere Browser könnten Downloads auslösen, aber keine Daten abziehen; begrenzt durch Rate-Limit |
| X8 | Größenfilter verließ sich auf die Reihenfolge von `AND` | Info | behoben: `CASE` |
| X9 | Notfall-PDF kürzte lange Kennungen; Zeichen außerhalb der Standardschrift werden „?“ | Info | Kennungen passen jetzt ungekürzt; Zeichen bleiben eine Grenze (CSV enthält alles) |
| X10 | Abgelehnte Exporte nicht im Protokoll | Info | offen, gehört zu S7 (abgewiesene Zugriffe) |
| X11 | CI setzte ersatzweise `0777` auf das Notfall-Verzeichnis | Info | behoben: ohne `sudo` bricht der Rauchtest ab |

### Ohne Fund geprüft

- Rechte je Rolle und Bereich (fremder Bereich, Admin ohne Rolle, unbekannte Liste, Pfadtricks 404); Bereichstrennung über Filter-IDs (Art, Tag, Merkmal) aus dem anderen Bereich.
- Formel-Injektion über alle Wege in Zellen (Bezeichnung, Notiz, Tags, Prüfstatus, Art, Merkmale und Merkmalsnamen, Orte, Trägertyp, Mengenartikel), mit Leerraum, Zeilenumbruch, Varianten, Steuer- und Richtungszeichen; Notfall-CSV.
- Dateiname ohne Header-Injektion; `nosniff`, `no-store`; HEAD, POST, OPTIONS 405; fremde Seite 403; Grenzen 50 000 Zeilen und 30 in 10 Minuten; Fehler ohne Interna.
- Keine Namen von Personen in Exporten; Dateirechte 0640 bzw. 0750; Löschen folgt keinen Symlinks; PDF mit präparierten Texten (100 000 Zeilen).

### Nicht geprüft

- Öffnen in echtem Excel bzw. LibreOffice; Worker im Container mit Bind-Mount (prüft die CI); Wiederholungsverhalten von pg-boss.

## Nachprüfung PWA (14.12.2026)

Neu: Manifest, Icons, Service Worker (`src/service-worker/*`), Offline-Seite (`static/offline.*`), Hinweis auf neue Version (`src/lib/components/NeueVersion.svelte`), Fehlerbehandlung im Browser (`src/hooks.client.ts`, `src/routes/+error.svelte`), öffentliche Dateien (`src/lib/server/public-paths.ts`). Unabhängiger Prüfer nur mit Adresse, Testzugängen und Code (ohne diese Datei); Funde nachgestellt, behoben und erneut geprüft.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| W1 | Statische Dateien (auch Offline-Seite, Service Worker) ohne Sicherheits-Header | niedrig | bekannt als P10 (setzt der Reverse-Proxy); die Offline-Seite aus dem Cache liefert der Service Worker jetzt mit eigener CSP (`script-src 'none'`, `frame-ancestors 'none'`), `nosniff`, `no-store` |
| W2 | `/_app/` war ganz von der Anmeldung ausgenommen (Remote Functions wären ohne Sitzung erreichbar) | niedrig | behoben: nur `/_app/immutable/`, `/_app/version.json`, `/_app/env.js`; Unit- und E2E-Test |
| W3 | Seitenwechsel ohne Verbindung zeigte „Internal Error“ | niedrig | behoben: deutsche Meldung „Keine Verbindung“ mit „Erneut versuchen“ (`handleError` im Browser), Test |
| W4 | Nach fehlgeschlagener Installation blieb ein leerer Cache | Info | behoben: Cache wird gelöscht, alter Service Worker bleibt aktiv |
| W5 | Vorab-Cache prüfte weder Weiterleitung noch Inhaltstyp | Info | behoben: jede Datei einzeln ohne Weiterleitung, nur 200 und passender Inhaltstyp, sonst keine Installation |

### Ohne Fund geprüft

- Cache enthält nur Build-Dateien und die Offline-Seite, auch nach Seiten, Suchen, Detailseiten, Seitenwechseln, Export und `version.json`; Formulare, fremde Herkunft und Suchparameter gehen am Service Worker vorbei.
- Abmelden und Anmelden einer anderen Person im selben Browser: keine fremden Daten aus Cache oder Verlauf; im Gerätespeicher nur der Scanmodus.
- Pfadtricks gegen die öffentlichen Ausnahmen (Kodierung, Groß/Klein, doppelte Schrägstriche, `..`); Weiterleitung nach der Anmeldung; Offline-Seite ohne Skript und ohne Parameter.
- Scope und Registrierung, Manifest (`start_url`, `scope`), Update: neuer Service Worker aktiv, alter Cache gelöscht, Hinweis „Neu laden“.

### Nicht geprüft

- Header und Weiterleitungen des echten Reverse-Proxys; Safari/iOS und Firefox; ein echtes Ausrollen mit offenem altem Tab; Fotos über den Service Worker (keine Testdaten mit Foto, laut Code nicht abgefangen).

## Nachprüfung Etappe 3a – Transporte und Benachrichtigungen (14.12.2026)

Neu: Transporte (`src/lib/server/transporte.ts`, `src/lib/transporte.ts`, `src/routes/(app)/bereich/[slug]/transporte/*`), Benachrichtigungen (`src/lib/server/benachrichtigungen.ts`, `src/routes/(app)/benachrichtigungen/*`, Glocke im Layout), Migrationen `drizzle/0013_*`–`0015_*` (RLS, Trigger für Übergänge, Nummer, Verlauf und Zeilen), Aufräumen im Worker. Unabhängiger Prüfer nur mit Adresse, Testzugängen, Datenbankzugang und Code (ohne diese Datei); Funde nachgestellt, behoben und als Angriffstests in `transporte.db.test.ts` ergänzt.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| T3a-1 | Trigger prüfte nur, wer ändert, nicht welcher Übergang (direkt in der Datenbank z. B. Zurücksetzen auf „angefragt“, Annehmen umgehen, Vorschlag ohne Termin) | mittel | behoben: erlaubte Paare alt → neu im Trigger, Vorschlag nur mit Termin, Felder des Vorschlags nur beim Vorschlagen |
| T3a-4 | Fluten mit Benachrichtigungen ohne Grenze (verdrängt echte Hinweise, Tabelle wächst) | mittel | behoben: je Person und Seite ein ungelesener Hinweis (eindeutiger Teilindex, Auffrischen), 30 Anfragen bzw. Antworten je Person in 15 Minuten |
| T3a-2 | Beim Zurückziehen bzw. Annehmen ließen sich Antwortfelder in der Datenbank fälschen | niedrig | behoben: Antwort bleibt unverändert, Annehmen leert den Vorschlag |
| T3a-3 | Verlauf und Zeilen in der Datenbank änderbar (eigene Verlaufseinträge, „erledigt“ bei abgeschlossenen, Zeilen nachträglich) | niedrig | behoben: Verlauf schreibt nur ein Trigger (keine Einfügerechte der App-Rolle), Zeilen nur in der Transaktion des Anlegens, „erledigt“ nur einmal bei bestätigtem Transport |
| T3a-5 | Nummer und Zeitstempel beim Anlegen frei wählbar (Sperre des Bereichs über Höchstwert) | niedrig | behoben: Nummer und Zeitstempel setzt ein Trigger |
| T3a-6 | Beendetes Projekt und Termine in der Vergangenheit angenommen | Info | behoben |
| T3a-7 | Uhrzeit in der Lücke der Zeitumstellung still verschoben | Info | behoben: Meldung „Diese Uhrzeit gibt es am Tag der Zeitumstellung nicht“ |
| T3a-8 | Annehmen und Zurückziehen nicht im Protokoll; Woche zeigte Vorschläge zurückgezogener Transporte; dasselbe Teil in mehreren offenen Transporten | Info | Protokoll und Woche behoben; mehrfache Transporte fachlich offen |

### Ohne Fund geprüft

- Rechte je Rolle und Aktion (anlegen, antworten, annehmen, zurückziehen), Admin ohne Rolle 404, Bereichstrennung in App und Datenbank (auch ohne `app.person_id`).
- Statuswechsel in der App, Wettläufe (eine Änderung gewinnt, Zeilensperre), 40 gleichzeitige Anfragen mit fortlaufenden Nummern.
- Benachrichtigungen: fremde öffnen bzw. markieren, ungültige IDs, Texte ohne Namen und Inhalte, Link nur auf eigene Pfade (keine offene Weiterleitung).
- Datenschutz: „Nur lesen“ sieht in Liste, Woche, Detail, Verlauf und `__data.json` keine Namen und keine Personen-IDs.
- Eingaben (XSS, Steuer- und Richtungszeichen, ungültige Daten, UUIDs, SQL-Zeichen, Grenzen, große Anfragen), CSRF, ohne Sitzung, Header.

### Nicht geprüft

- Mehrdeutige Uhrzeit bei der Umstellung im Oktober (gilt die erste); Aufräumen im Worker nur im Code; Notfallzugang.

## Nachprüfung Etappe 3b – Web-Push (15.12.2026)

Neu: `src/lib/server/push.ts` (Anmeldung, Prüfung der Adresse, VAPID, Versand), Aktionen auf `/benachrichtigungen`, Ereignisse `push` und `notificationclick` im Service Worker, Versand im Worker, `drizzle/0016_push.sql`; Abhängigkeit `web-push` 4.0.0 (MPL-2.0). Unabhängiger Prüfer nur mit Adresse, Testzugängen, Datenbankzugang und Code (ohne diese Datei), ohne echte Push-Dienste; Funde nachgestellt, behoben und als Tests in `push.db.test.ts` ergänzt.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| P3b-1 | „Nur bis zum Abmelden“ endete nicht beim Ablauf der Sitzung (nur beim Abmelden bzw. nächtlichen Aufräumen); auf geteilten Geräten Hinweise der vorigen Person | mittel | behoben: vor jedem Versand werden abgelaufene Sitzungen gelöscht (gleiche Regeln wie bei der Anmeldung), gebundene Anmeldungen fallen weg |
| P3b-2 | Gesperrte Personen bekamen weiter Push | niedrig | behoben: nur aktive Personen; Aufräumen entfernt ihre Geräte |
| P3b-3 | Fremde Geräte ließen sich mit der Adresse allein übernehmen | niedrig | behoben: Übernahme nur mit denselben Schlüsseln (dasselbe Browser-Abo); Übernahme steht im Protokoll |
| P3b-4 | Adresse nicht normalisiert (Groß/Klein, Vollbreite, Port, `..`): Eindeutigkeit umgehbar, Doppelversand | niedrig | behoben: nur ASCII in Normalform |
| P3b-5 | Eigene Fehler (Netz, Proxy, http-`ORIGIN`) zählten als Gerätefehler und löschten nach und nach alle Geräte | niedrig | behoben: nur Antworten des Dienstes zählen; sonst bleibt der Hinweis ausstehend; Worker sendet nur mit https-`ORIGIN` |
| P3b-6 | Im selben Stapel wurde an schon gelöschte Geräte weitergesendet | Info | behoben |
| P3b-7 | Hinweise gingen bei Fehler des Schlüssels still verloren | Info | behoben: Schlüssel vor dem Markieren laden |
| P3b-8 | Platzhalter für Apple und Microsoft erlaubten beliebige Subdomains | Info | eingeengt: Apple nur `web.push.apple.com`, Microsoft eine Ebene ohne Punycode |
| P3b-9 | Klick auf den Hinweis bei nicht gesteuertem Fenster ohne Wirkung; Kürzen mitten im Zeichen; Länge des Links | Info | behoben |
| P3b-10 | Ausschalten nicht im Protokoll | Info | behoben |
| P3b-11 | Geräte ohne Erfolg blieben unbegrenzt | Info | behoben: 180 Tage |
| P3b-12 | Häufige Änderungen lösen häufige Pushes aus (je Seite ersetzt) | Info | hingenommen: je Seite ein Hinweis, Grenze beim Anfragen und Antworten |
| P3b-13 | Falscher `ENCRYPTION_KEY` legte die ganze Seite lahm; Schlüssel je Prozess zwischengespeichert | Info | Seite zeigt dann nur „Push nicht verfügbar“; Zwischenspeicher bis Neustart (dokumentiert) |

### Ohne Fund geprüft

- CSRF; fremde Geräte auslesen bzw. abmelden; App-Rolle ohne Zugriff auf Anmeldungen und Einstellungen; SSRF über Schemata, Ports, IPs, `localhost`, Zugangsdaten, `@`/`#`/`\`, Kodierungen, fremden Punycode; `web-push` nutzt dieselbe URL-Auswertung, folgt keinen Weiterleitungen, Zeitgrenze 10 s.
- Grenzen (10 Anmeldungen bzw. Testhinweise in 15 Minuten, höchstens 10 Geräte); Abmelden löscht gebundene Anmeldungen; VAPID-Wettlauf ergibt einen Schlüssel, privat verschlüsselt, nicht im Protokoll.
- Inhalt ohne Namen, Titel fest, Links nur auf `ORIGIN`; Service Worker mit fremden, `javascript:`- und `data:`-Links, ungültigen Daten und sehr langen Texten.

### Nicht geprüft

- Echte Browser und Push-Dienste (Zustellung, deklaratives Web-Push in Safari, `tag`), Netz und Proxy des Workers, Rate-Limit über mehrere App-Instanzen.

## Nachprüfung Etappe 3c – Stapler-Aufträge (15.12.2026)

Neu: `src/lib/server/stapler.ts` (Aufträge, Abschluss einer Zeile, automatisch „erledigt“), Seiten und Aktionen unter `/bereich/[slug]/stapler`, Hinweis „steht auch in Transport N“ in `transporte.ts`, `drizzle/0017_stapler_zeilen.sql`; Empfängerprüfung in `benachrichtigungen.ts`. Unabhängiger Prüfer nur mit Adresse, Testzugängen, Datenbankzugang und Code (ohne diese Datei); Funde nachgestellt, behoben und als Tests in `stapler.db.test.ts` und `e2e/tests/stapler.spec.ts` ergänzt.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| P3c-1 | Parallele Abschlüsse derselben Zeile führten teils zu 500 (Trigger-Fehler), Daten blieben richtig | niedrig | behoben: erst Transport, dann Zeile sperren; Ändern nur, solange `done_at` leer ist; sonst Meldung „schon erledigt“ |
| P3c-2 | Bewegen und Abschließen in zwei Transaktionen; Einlagern eines Trägers, der schon im Fach steht, nur durch Umlagern möglich | Info | Einlagern: derselbe Fach-Scan schließt ohne Bewegung ab. Scheitert der Abschluss nach dem Holen (z. B. Transport gleichzeitig zurückgezogen), bleibt die Bewegung bestehen und der Transport wird von Hand erledigt (hingenommen: die Bewegung hat tatsächlich stattgefunden) |
| P3c-3 | Hinweis „erledigt“ ging auch an Personen ohne Rolle im Bereich (betraf auch Antworten auf Transporte) | Info | behoben: Hinweise nur an aktive Personen, zu einem Bereich nur mit Rolle dort |
| P3c-4 | Trigger erlaubte „erledigt“ auch für Zeilen mit losen Teilen (über die App nicht erreichbar) | Info | behoben: nur Träger-Zeilen |
| P3c-5 | Doppelte Kennung in der Erfolgsmeldung; Kennungen in voller Breite werden abgelehnt; kein eigener Protokolleintrag je Zeile | Info | Meldung behoben; volle Breite unverändert (gilt für alle Scans); Protokoll: Bewegung und `transport.done` reichen |

### Ohne Fund geprüft

- Rollen und Bereiche auf Liste, Auftrag und allen Aktionen (nur „Transport“; fremder Bereich, fremde, lose, nicht bestätigte oder abgeschlossene Zeilen → 404); falscher Träger bei allen Aktionen; Fach aus anderem Bereich, Teil, Träger, leer; Überbelegung nur mit Bestätigung; Längen und Injection in Scan-Eingaben.
- Wettläufe auf die letzte Zeile und auf verschiedene Zeilen: genau einmal „erledigt“, ein Protokolleintrag, ein Hinweis; Transporte mit losen Teilen bleiben offen.
- CSRF, XSS über Ortsnamen, Notizen und Scan-Codes; Hinweis „steht auch in“ nur mit Nummer und Termin, unter RLS, nicht bereichsübergreifend; Benachrichtigung ohne Namen; Fehlerseiten ohne Interna.

### Nicht geprüft

- Bedienung mit echtem Handscanner; ausgemusterte Träger bzw. abgeschaltete Zielorte bei offenen Aufträgen (Bewegen scheitert, Auftrag bleibt offen, Transport von Hand erledigen).

## Verlassen-Schutz (0.13.0, 15.12.2026)

Keine Nachprüfung nötig: kein sicherheitskritischer Code. Berührt nur die Versionsnummer in `package.json` und `package-lock.json`; keine Abhängigkeit geändert. Der Baustein `VerlassenSchutz.svelte` hält den Ausgangsstand der Formulare nur im Speicher der geöffneten Seite (kein Browser-Speicher, keine Übertragung) und leitet nach „Verlassen“ nur auf das Ziel der abgebrochenen Navigation innerhalb der App weiter.

## Meldung bei Feldfehlern (0.13.1, 15.12.2026)

Keine Nachprüfung nötig: kein sicherheitskritischer Code; berührt nur die Versionsnummer in `package.json` und `package-lock.json`. Der Baustein `FeldFehler.svelte` zeigt einen festen Text, keine Inhalte aus der Antwort des Servers.

## Updates der GitHub Actions (15.12.2026)

Übernahme von Dependabot #5: `actions/setup-node` 7.1.0 → 7.2.0, `github/codeql-action` 4.39.3 → 4.39.5, `actions/attest` 4.2.1 → 4.2.2. Weiter auf Commit gepinnt; die Commits wurden mit den Tags der offiziellen Repos abgeglichen (`git ls-remote`), Abklingzeit von 7 Tagen über Dependabot. Keine Änderung an Rechten oder Abläufen der Workflows.

## Liste der sicherheitskritischen Pfade ergänzt (15.12.2026)

Auf Auftrag aufgenommen: `src/lib/server/aenderungen.ts` (Änderungsscheine mit Fotos und Markierungen) und `src/lib/server/belege.ts` (Belege als PDF). Beide waren schon in den Nachprüfungen der Etappen 4c und 4d enthalten; künftige Änderungen daran brauchen ebenfalls eine Nachprüfung. Keine Änderung am Code.

## Nachprüfung schnellere CI (26.12.2026)

Berührt (auf Auftrag): `.github/workflows/ci.yml`, `codeql.yml`, `security.yml`, `scripts/ci-container.sh`, neu `scripts/ci-umfang.sh` und `scripts/images-holen.sh`. Browser-Tests laufen je Geräteprofil in einem eigenen Job mit eigener Datenbank; ändert ein Pull Request nur `docs/`, entfallen sie (auf `main` und täglich laufen sie immer). Neue Commits brechen veraltete Läufe desselben Pull Requests ab. Fremde Images werden mit Wiederholung geholt. Kein Test entfällt, keine neuen Rechte, Secrets oder Actions. Unabhängiger Prüfer mit Diff und Repository, Angriffe mit nachgebauten Git-Verläufen.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| C1 | Umfang gegen einen veralteten Stand von `main` verglichen: Ein Zurücksetzen von Code hätte als reine Doku gelten können | mittel | behoben: Vergleich mit dem ersten Elternteil des Merge-Commits |
| C2 | Pull Request gegen einen anderen Branch als `main` konnte als reine Doku gelten | niedrig | behoben: Überspringen nur bei Ziel `main` |
| C3 | Umfangsskript kam aus dem Pull Request selbst | niedrig | behoben: Skript aus dem Ziel-Branch, fehlt es dort, laufen alle Tests |
| C4 | Eine geänderte Workflow-Datei könnte Läufe über ihre Gruppe abbrechen | Info | hingenommen: Abbruch ist sichtbar und nie grün; Release ohne Gruppe |
| C5 | Submodule mit `ignore` blieben beim Vergleich unsichtbar | Info | behoben: `--ignore-submodules=none` |

**Ohne Fund geprüft:** Umbenennen nach und aus `docs/`, ähnliche Pfade, Sonderzeichen und Zeilenumbruch im Dateinamen, Symlinks; Fehler, Abbruch und Überspringen im Sammeljob `e2e` (grün nur bei bestandenen Tests aller Profile oder reiner Doku); keine Ausdrücke in Shell-Befehlen; `main`, Zeitplan und andere Pull Requests werden nicht abgebrochen.

## Nachprüfung Kommentare und Sprachregel (25.12.2026)

Nur Kommentare und Doku, keine neue Version: `CLAUDE.md`, `docker-compose.yml`, `src/hooks.server.ts`, `src/lib/server/db/schema.ts`, `src/lib/server/lager.ts`, `worker/index.ts`. Unabhängiger Prüfer mit Diff und Code: keine Sicherheitsfunde. Die TypeScript-Dateien ergeben ohne Kommentare dieselbe Ausgabe wie vorher. Keine neuen Angriffstests, weil sich kein Verhalten ändert.

| # | Fund (unabhängiger Prüfer) | Schwere | Stand |
|---|---|---|---|
| Z1 | README: Notfallzugang vor dem ersten Seitenaufruf angelegt schlägt fehl (Migrationen fehlen noch); Hinweis auf denselben `ENCRYPTION_KEY` im zweiten Terminal fehlte | niedrig (Doku) | behoben |
| Z2 | `worker/index.ts`: Abgleich der Konten mit Entra im Überblick nicht genannt | Info | behoben |

## Nachprüfung Inhalt in der Regalansicht (0.72.0, 23.12.2026)

Neu: Liste der Teile zum gewählten Fach (`src/lib/server/lager.ts`, `src/routes/(app)/bereich/**`), Summe der freien Plätze, feste Spalte bei den Merkmalen. Unabhängiger Prüfer nur mit laufender Instanz, Testpersonen und Code: keine Sicherheitsfunde.

| # | Fund (unabhängiger Prüfer) | Schwere | Stand |
|---|---|---|---|
| Y1 | Am Handy lagen „Auslagern“ und „Fach öffnen“ bei langen Listen weit unten | Info (Bedienung) | behoben: Knöpfe bleiben im Blatt sichtbar |

Ohne Fund: Rechte je Rolle, Gäste, fremde Bereiche, Lagerorte und Fächer, HTML in Bezeichnungen, Ausgesonderte, Zahlen über 30 Teile, Dauer mit 5000 Teilen auf einem Träger, Bereich ohne Träger.

## Nachprüfung Zusammenstellungen (0.71.0, 23.12.2026)

Neu: Zusammenstellungen (`src/lib/server/zusammenstellungen.ts`, `src/routes/(app)/bereich/**`), Nummer in Liste und Detailseite (`src/lib/server/teile.ts`), Hinweis beim Transport (`src/lib/server/transporte.ts`), Tabellen `item_group` und `item_group_member` (`src/lib/server/db/**`, Migrationen 0042 und 0043). Unabhängiger Prüfer nur mit laufender Instanz, Testpersonen und Code.

| # | Fund (unabhängiger Prüfer) | Schwere | Stand |
|---|---|---|---|
| X1 | Dieselben Teile gleichzeitig in zwei Zusammenstellungen: selten Fehler 500 durch gegenseitiges Sperren (gespeichert wurde nichts) | niedrig | behoben: eine Sperre je Bereich (DB-Test) |
| X2 | Höchstzahl 50 über die Schreibweise der ID und gleichzeitige Anfragen umgehbar (nur Bearbeiten im eigenen Bereich) | niedrig | behoben: eine Sperre je Bereich (DB-Test) |
| X3 | Bei einem Träger mit sehr vielen Zusammenstellungen fehlten Hinweise beim Transport | niedrig | behoben: nur ganze Zusammenstellungen, bis 200 (DB-Test) |
| X4 | Verschieben, Entfernen und Auflösen ohne Begrenzung | niedrig | behoben: zusammen 200 Änderungen je Person in 10 Minuten (DB-Test) |
| X5 | Hinweis beim Transport auch bei einem ausgesonderten Teil | niedrig | behoben (DB-Test) |
| X6 | Protokoll nannte weder Name noch Kennungen | niedrig | behoben: Name sowie hinzugefügte, entfernte und verschobene Kennungen |
| X7 | Irreführende Meldungen nach gleichzeitigem Auflösen und beim Verschieben am Rand | Info | behoben |

Ohne Fund: Rechte je Rolle und zwischen Bereichen, Gäste (Liste, Detailseite, Daten der Seiten), App-Rolle direkt in der Datenbank (fremde Zeilen, Umhängen, Teil und Zusammenstellung aus verschiedenen Bereichen), HTML in Namen, Injection, CSRF, Eingabegrenzen, gleicher Name gleichzeitig, Dauer der Listen mit vielen Teilen.

Nicht geprüft: Obergrenze von 1000 Zusammenstellungen je Bereich unter Last.

## Nachprüfung Empfänger von Änderungsscheinen (0.70.0, 23.12.2026)

Neu: Liste der Empfänger je Bereich (`src/lib/server/empfaenger.ts`, `src/lib/server/einstellungen-aktionen.ts`, `src/routes/(app)/bereich/**`), Wahl der Empfänger, „Fertig bis“ und Druck (`src/lib/server/aenderungen.ts`), Merkliste mit Fotos (`src/lib/server/merklisten.ts`), Löschfrist (`src/lib/server/loeschfrist.ts`), Migrationen 0040 und 0041. Unabhängiger Prüfer nur mit laufender Instanz, Testpersonen und Code; Mails geprüft bis zur Warteschlange.

| # | Fund (unabhängiger Prüfer) | Schwere | Stand |
|---|---|---|---|
| W1 | Bis zu 300 Mails in 10 Minuten durch eine Person, mehr als der Worker sendet | niedrig | behoben: höchstens 60 je Person in 10 Minuten (DB-Test) |
| W2 | Der Schein nannte Empfänger, an die keine Mail ging (fremde Domain, Mail nicht eingerichtet) | niedrig | behoben: Liste und Wahl sagen „nur Hinweis in der App“, Postfächer ohne erlaubte Adresse sind nicht wählbar (DB-Test) |
| W3 | Die alte Adresse der Werkstatt blieb in der Datenbank stehen und war dort für Gäste lesbar (nicht über die App) | niedrig | behoben: Adresse zieht mit der Migration um |
| W4 | Anlegende konnten in der Datenbank später Empfänger ergänzen (ohne Mail, nicht über die App) | Info | behoben: nur in derselben Transaktion (DB-Test) |
| W5 | Protokoll nannte beim Entfernen weder Art noch Domain | Info | behoben |
| W6 | Zu lange Eingabe im Datum wurde gekürzt statt abgelehnt | Info | behoben |

Akzeptiert: In der Datenbank liest jede Rolle außer Gast auch die Adressen der Liste; Oberfläche und Seitendaten geben sie nur der Bereichsverwaltung.

Ohne Fund: Rechte je Rolle und zwischen Bereichen, Gäste, freie oder fremde Empfänger, Einschleusen in Adresse, Betreff und Kopfzeilen, gefälschter Host, Spaltenrechte, HTML in Bezeichnungen, CSRF, gleichzeitiges Eintragen und Entfernen während des Anlegens, ungültige Eingaben, Migration mit vorhandenem Postfach, Löschfrist.

Nicht geprüft: echter Versand, Ausdruck auf Papier.

## Nachprüfung Projekte an Teilen (0.69.0, 23.12.2026)

Neu: Projekte an Teilen (`src/lib/server/projektzuordnung.ts`, `src/lib/server/teile.ts`, `src/routes/(app)/bereich/**`), Kürzel und Datum am Projekt (`src/lib/server/terminplan/projekte.ts`, `src/routes/(app)/projekte/**`), Kürzel auf dem Etikett (`src/lib/server/pdf/**`), Spalte im Export (`src/lib/server/export/**`), Name für das Datum (`src/routes/(app)/verwaltung/**`), Start der Datenbankrolle (`src/lib/server/db/migrate.ts`), Migrationen 0037 bis 0039. Unabhängiger Prüfer nur mit laufender Instanz, Testpersonen und Code.

| # | Fund (unabhängiger Prüfer) | Schwere | Stand |
|---|---|---|---|
| V1 | Wurde ein Projekt genau während des Zuordnens zusammengeführt, kam Fehler 500 (gespeichert wurde nichts) | niedrig | behoben: Meldung am Feld (DB-Test mit gleichzeitiger Zusammenführung) |
| V2 | Eine Projekt-ID in Großbuchstaben (nur mit selbst gebauter Anfrage) entfernte die vorhandene Zuordnung | niedrig | behoben (DB-Test) |
| V3 | Ab zwei langen Kürzeln lief das kleine Etikett auf eine zweite Seite über | niedrig | behoben: höchstens drei Kürzel und „+n“, zu lange Zeilen gekürzt (Test: eine Seite je Etikett) |
| V4 | Protokoll nannte Zuordnungen nicht | Info | behoben: Einträge zum Ändern nennen hinzugefügte und entfernte Projekte (DB-Test) |
| V5 | Datum am Projekt in der Datenbank unbegrenzt | Info | behoben: Prüfung in Migration 0039 (DB-Test) |

Akzeptiert: Projekte gelten bereichsübergreifend. Die Bereichsverwaltung jedes Bereichs pflegt deshalb Kürzel und Datum aller Projekte und verschiebt beim Zusammenführen auch Zuordnungen anderer Bereiche; die Rückfrage sagt das vorher.

Ohne Fund: Rechte je Rolle und zwischen Bereichen, Gäste (Seiten, Daten der Seiten, Filter, Suche, Export, Etikett), App-Rolle direkt in der Datenbank samt den neuen Trigger-Funktionen, Injection, HTML in Titel, Kategorie und Name des Datums, Formeln im CSV, CSRF, gleiches Kürzel gleichzeitig, Migration mit Altdaten.

Nicht geprüft: Zusammenspiel mit einem echten Abruf des Terminplans, Migration mit großen Datenmengen.

## Nachprüfung Suche, Merkmale sortieren, Regalansicht (0.68.0, 23.12.2026)

Neu: Suche in Art, Schlagworten und Merkmalen (`src/lib/server/teile.ts`), Reihenfolge der Merkmale (`src/lib/server/einstellungen.ts`, Aktion `merkmal_schieben`, `drizzle/0036_merkmale_sortieren.sql`), Trägertyp auf der Detailseite, Abschnitt „zusammenführen“ nur bei gelieferten Projekten (`src/routes/(app)/projekte/**`), Leiste in der Regalansicht (`src/routes/(app)/bereich/**`). Unabhängiger Prüfer nur mit laufender Instanz, Testpersonen und Code.

| # | Fund (unabhängiger Prüfer) | Schwere | Stand |
|---|---|---|---|
| U1 | Suche mit vielen Wörtern teuer: gleichzeitige Suchen einer Person bremsten andere aus | mittel | behoben: Texte je Zeile nur einmal zusammengestellt, Suche und Zählen brechen nach 8 Sekunden ab. Gemessen mit 5000 Teilen und 15 Merkmalen: sechs Wörter 0,4 s, zwölf Suchen gleichzeitig höchstens 2 s. Bei sehr großem Bestand vorberechnete Suchspalte prüfen |
| U2 | Suche fand Teile über abgeschaltete Schlagworte, die die Seite nicht zeigt (auch für Gäste) | niedrig | behoben (DB-Test) |
| U3 | Nullzeichen im Merkmalfilter führte zu Fehler 500 (vorher schon so) | niedrig | behoben (DB-Test) |
| U4 | Verschieben am Rand der Liste wurde protokolliert, obwohl sich nichts änderte | Info | behoben: Protokoll nur bei Änderung |
| U5 | Unbekannte Richtung galt als „runter“ | Info | behoben: wird abgelehnt |

Ohne Fund: Rechte je Rolle und zwischen Bereichen, Rechte der App-Rolle direkt in der Datenbank (nur `sort` neu, nur Bereichsverwaltung), Suche als Gast ohne Träger, Ort, Notiz, Wert und fremde Bereiche, Platzhalter und Injection, HTML in allen neuen Anzeigen, CSRF, 40 gleichzeitige Verschiebungen.

Nicht geprüft: Last mit mehr als 5000 Teilen über die Oberfläche.

## Nachprüfung Konten löschen (0.67.0, 23.12.2026)

Neu: Konten nach Frist und von Hand löschen, Platzhalter „Gelöschte Person“, täglicher Abgleich mit Entra, Frist auch für offene Transporte und Änderungsscheine, Orte im Browser-Speicher nach dem Abmelden löschen. Berührt: `src/lib/server/konten.ts` (neu), `src/lib/server/auth/entra.ts`, `entra-finish.ts`, `local.ts`, `src/lib/server/loeschfrist.ts`, `src/lib/server/db/schema.ts`, `drizzle/0035_konten_loeschen.sql`, `src/routes/(app)/verwaltung/personen/**`, `src/routes/(app)/bereich/[slug]/teile/neu`, `src/routes/(auth)/+layout.svelte`, `scripts/notfall-admin.ts`, `worker/aufgaben.ts`. Geprüft mit Produktions-Build, PostgreSQL 18 und den Rollen der Testdaten; unabhängiger Prüfer mit Instanz, Testzugängen und Code.

| # | Fund (unabhängiger Prüfer) | Schwere | Stand |
|---|---|---|---|
| K1 | Fehlte ein gesperrtes Konto nur kurz in Entra, wurde es sofort löschbar, auch nach gescheitertem Abgleich; nach dem Wiederherstellen in Entra war die Sperre weg | mittel | behoben: von Hand erst, wenn es 31 Tage fehlt, automatisch nach 6 Monaten und nur bei gelungenem Abgleich (DB-Test) |
| K2 | Trigger für Transporte ließ das Zurückziehen für alle zu, wenn die anfragende Person entfernt ist (nur Datenbankebene, die App prüft selbst) | mittel | behoben in Migration 0035 (Test über die App-Rolle) |
| K3 | Zwei gleichzeitige Löschungen mit gekreuzten Einträgen verklemmten sich; ein Fehler hielt die übrigen Konten auf | niedrig | behoben: Löschungen nacheinander, Fehler je Konto (DB-Test) |
| K4 | Einladen oder Rolle geben während der Löschung endete mit Fehler 500 | niedrig | behoben: Einladen wartet und legt neu an, Rolle geben meldet „gibt es nicht mehr“ |
| K5 | Gesperrter Gast ließ sich nach der Löschung ohne System-Admin neu einladen | niedrig | behoben: gesperrte Gäste erst 6 Monate nach dem Sperren; danach akzeptiert |
| K6 | Anmeldung während des Abgleichs wurde als „fehlt“ überschrieben | niedrig | behoben (DB-Test) |
| K7 | „Fehlt in Entra“ allein erlaubte das Löschen von Hand trotz laufender Sitzung | niedrig | behoben: erst sperren (DB-Test) |
| K8 | Schutz vor falschem Verzeichnis nur, wenn Entra kein einziges Konto kennt | Info | akzeptiert: 6 Monate Frist, jeder spätere richtige Lauf setzt zurück; eine Anteilsgrenze würde bei vielen alten Konten dauerhaft blockieren |
| K9 | Erster Lauf nach dem Update löscht schon fällige Konten | Info | gewollt, steht in `CHANGELOG.md` |

Ohne Fund: Rechte je Rolle (403, ohne Sitzung 401 bzw. Anmeldung), CSRF, unbekannte und ungültige Kennungen, Notfallzugang und eigenes Konto nicht löschbar, Platzhalter ohne Seite, Suche, Rolle oder Entsperren, Restdaten in allen Tabellen nach dem Löschen, Entsperren gleichzeitig mit dem Worker, Migration mit Altdaten, HTML im Namen.

Nicht geprüft: echtes Entra (nur nachgebildete Antworten).

## Nachprüfung Löschfrist im Verlauf (0.14.0, 15.12.2026)

Neu: `src/lib/server/loeschfrist.ts`, Aufräumen im Worker (`worker/aufgaben.ts`, `worker/index.ts`), `GESCHAEFTSJAHR_BEGINN` in `docker-compose.yml`, Teilindizes (`drizzle/0018_verlauf_frist_index.sql`). Unabhängiger Prüfer nur mit Code (ohne diese Datei) und Testdatenbank; Stichtag mit eigener Vergleichsrechnung geprüft, Rechte mit einer Besitzer-Rolle wie im Betrieb (ohne Superuser).

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| PL-1 | Alle geänderten IDs wurden in den Worker geladen: Speicher beim ersten großen Lauf | niedrig | behoben: gezählt ohne Zeilen zu laden, je Tabelle eine Anweisung, wiederholbar |
| PL-2 | Täglicher vollständiger Scan der Verlaufstabellen | niedrig | behoben: Teilindizes über `at` nur für Einträge mit Namen |
| PL-3 | Fehlender `GESCHAEFTSJAHR_BEGINN` gilt still als 01-01; Stichtag nicht protokolliert | niedrig | Beginn beim Start und Stichtag je Lauf im Log; Standard bleibt (dokumentiert in `inbetriebnahme.md`) |
| PL-4 | Fehler in einem früheren Aufräumschritt verhinderte die Löschfrist | niedrig | behoben: jeder Schritt einzeln abgesichert |
| PL-5 | Entfernen des Personenbezugs nicht im Protokoll | Info | behoben: Eintrag `retention.history` je Lauf mit Stichtag und Anzahlen |
| PL-6 | Bei Transporten zählt der Abschluss, nicht das einzelne Ereignis | Info | so gewollt (Namen eher länger), dokumentiert |
| PL-7 | Nie abgeschlossene Transporte behalten die Namen ohne Frist | Info | offen, fachlich zu klären (`datenschutz.md`) |
| PL-8 | Testlücken (genau am Stichtag, spät abgeschlossene Transporte, kein neuer Verlauf, Zeitumstellung) | Info | Tests ergänzt |

### Ohne Fund geprüft

- Stichtag für viele Beginne und Zeitpunkte (Jahreswechsel, Zeitumstellung, Schaltjahr, Mitternacht); Auslegung „Geschäftsjahr des Eintrags plus zwei volle“; Prüfung von `GESCHAEFTSJAHR_BEGINN` und Abbruch des Workers bei falschem Wert.
- Update mit der Besitzer-Rolle trotz Triggern, kein neuer Transportverlauf, `updated_at` unverändert; wiederholte Läufe; Sperren gegenüber der App.
- Vollständigkeit der Spalten mit Personenbezug; JSON-Details, Exporte und Notfall-Export ohne Personen; Log ohne Personenbezug.

`src/lib/server/loeschfrist.ts` steht seit diesem Stand in `.github/sicherheitskritisch.txt`: Änderungen an der Löschfrist brauchen eine Nachprüfung.

### Nicht geprüft

- Fehlerpfade von pg-boss, Start mit echtem Compose, Laufzeit mit Datenmengen wie im Betrieb über alle Tabellen; Sicherungen behalten die Namen bis zu ihrer eigenen Frist.

## Nachprüfung Etappe 4a – Mail und Mindestbestand (15.12.2026)

Neu: `src/lib/server/mail.ts` (Ablage, Versand über Graph, Fristen), `src/lib/server/mindestbestand.ts`, Anbindung im Worker, Worker in `docker-compose.yml` mit Entra-Zertifikat und Mail-Einstellungen, `drizzle/0019_mail_mindestbestand.sql` (Tabellen nur für den Besitzer), Filter `unter=1` in Liste und Export. Unabhängiger Prüfer mit Code (ohne diese Datei), laufender Instanz und Testdatenbank; echter Versand über Microsoft 365 nicht verfügbar.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| P4a-1 | `.env.example`, Compose und Kopfkommentar nannten „Anwendungsrecht Mail.Send“ (Gefahr: Freigabe in Entra für alle Postfächer) | niedrig | behoben: überall „RBAC für Anwendungen in Exchange, keine Entra-Berechtigung Mail.Send“ |
| P4a-2 | Erneutes Unterschreiten innerhalb von 24 Stunden wurde nie gemeldet | niedrig | behoben: Meldung wird nach Ablauf der Sperre nachgeholt |
| P4a-3 | Nie versandte Mails blieben ohne Frist liegen (z. B. Mail abgeschaltet) | niedrig | behoben: nach 30 Tagen gelöscht |
| P4a-4 | Viele Mengenartikel unter Mindestbestand ergaben je Artikel eine Mail je Person | niedrig | behoben: eine Sammelmail je Bereich, Lauf und Person |
| P4a-5 | Ungültiges `MAIL_ALLOWED_DOMAINS` legte den ganzen Worker lahm; Absender außerhalb der Liste nur „nicht eingerichtet“ | niedrig | behoben: nur der Versand wird abgeschaltet, eigene Meldung im Log |
| P4a-6 | Kleinigkeiten: Fehler beim Verbuchen brach den Stapel ab; doppelte Meldungen bei mehreren Workern möglich; Doppelversand nach Absturz; `Retry-After` unbeachtet; Unicode-Sonderzeichen im Betreff | Info | Stapel bricht nicht mehr ab; übrige hingenommen (ein Worker, feste Texte, Mindestwartezeit 1 Minute) |
| P4a-7 | App und Worker teilen Zertifikat und damit das Senderecht; die Domainliste gilt nur im Code | Info | offen: in Exchange externe Empfänger für das Funktionspostfach sperren oder eigene App-Registrierung für den Worker (siehe „Offene Punkte“) |

### Ohne Fund geprüft

- Mail-Injection über Betreff, Text und Empfänger; Umgehung der Domains (Subdomains, IDN, Homoglyphen, Anführungszeichen, mehrere Adressen); feste Adresse von Graph ohne Weiterleitung; Token nur im Speicher, nicht im Log.
- Paralleler Versand genau einmal (`FOR UPDATE SKIP LOCKED`); Empfängerkreis nur aktive Bereichsverwaltung des Bereichs; Inhalte ohne Titel, Mengen und Namen; Protokoll nur mit Domain bzw. Code.
- App-Rolle ohne Zugriff auf `mail_outbox` und `stock_alert`; Filter und Export mit `unter=1` für alle Rollen und beide Bereiche, CSRF, Injection.

### Nicht geprüft

- Echter Versand über Microsoft Graph und Entra, Verhalten von RBAC für Anwendungen; Worker-Container mit echten Secrets; mehrere Worker gleichzeitig.

## Nachprüfung Etappe 4b – Merklisten (15.12.2026)

Neu: `src/lib/server/merklisten.ts`, Seiten und Aktionen unter `/bereich/[slug]/merklisten`, „Merken“ auf den Seiten von Teilen, Trägern und Mengenartikeln, `drizzle/0020_merklisten.sql` (RLS, Grenzen per Trigger), Vorbelegung mehrerer Kennungen in `transporte/neu`, Aufräumen im Worker. Unabhängiger Prüfer mit Code (ohne diese Datei), laufender Instanz und Datenbankzugang.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| P4b-1 | Fehlgeschlagenes „Merken“ ohne Liste legte trotzdem eine leere „Merkliste“ an | niedrig | behoben: Ziel wird vor dem Anlegen geprüft |
| P4b-2 | Paralleles „Merken“ ohne Liste ergab mehrere „Merkliste“ | niedrig | behoben: Sperre je Person und Bereich |
| P4b-3 | Keine Mengenbremse auf Anlegen und Merken | niedrig | behoben: höchstens 120 in 10 Minuten je Person |
| P4b-4 | Geteilte Listen blieben nach Rollenentzug der Besitzerin mit ihrem Namen sichtbar | Info | behoben: nur solange die Besitzerin aktiv ist und eine Rolle im Bereich hat (Policy mit `bestand_has_area_role`) |
| P4b-5 | Eigene Listen konnten bei vielen geteilten aus der Übersicht fallen | Info | behoben: eigene und geteilte getrennt abgefragt |
| P4b-6 | Kein Protokolleintrag für Anlegen, Teilen, Löschen | Info | hingenommen: eigene Daten der Person ohne Rechte über andere; das Löschen durch den Worker steht mit Anzahl im Log |
| P4b-7 | Zu lange Namen wurden still gekürzt | Info | behoben: über 60 Zeichen abgelehnt |

### Ohne Fund geprüft

- Fremde private und geteilte Listen (Lesen, Ändern, Löschen, Einträge) über alle Aktionen; gleiche Antwort für „fremd“ und „nicht vorhanden“; Bereichstrennung über Slug, Ziel und Fremdschlüssel.
- RLS direkt als App-Rolle (Spaltenrechte, fremde `owner_id`, ohne Person, Einträge in fremde Listen); Grenzen 50/500 unter paralleler Last.
- XSS über Listennamen, Kennungen und Vorbelegung (auch Druckansicht); CSRF; Vorbelegung mit vielen bzw. langen Kennungen; Eingaben mit Pfadtricks und großen Bodys.

### Nicht geprüft

- Worker-Lauf selbst (nur das gleichwertige SQL); Oberfläche im Browser durch den Prüfer (E2E-Tests decken sie ab).

## Nachprüfung Etappe 4c – Belege (15.12.2026)

Neu: `src/lib/server/belege.ts`, `POST …/merklisten/[id]/beleg` (PDF), Vorschau auf der Merkliste, `einstellungen?/absender`, `drizzle/0021_belege.sql` (`area_document` mit RLS). Unabhängiger Prüfer mit Code (ohne diese Datei), laufender Instanz und Datenbankzugang.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| P4c-1 | Großer Beleg (Träger mit tausenden Teilen) blockierte die App für alle für Sekunden (PDF synchron in der Anfrage) | mittel | behoben: höchstens 1000 Positionen je Beleg (Hinweis vorab, sonst 400), Bezeichnung je Zelle auf 200 Zeichen; zusätzlich je Person 1 gleichzeitig und 30 in 10 Minuten, zusammen 2 |
| P4c-2 | `art` nahm Schlüssel der Prototyp-Kette an (`constructor` …) | niedrig | behoben: nur eigene Schlüssel, Test ergänzt |
| P4c-3 | Direkt gemerkte ausgesonderte Teile standen auf der Warenliste | Info | behoben: ausgesonderte Teile auf keinem Beleg |
| P4c-4 | Zeichen außerhalb von Latin-1 werden zu „?“; große Summen brachen in der Spalte um; Grenzen nur im Speicher | Info | Spalte verbreitert; übrige hingenommen (Standardschrift des PDF; eine Instanz) |

### Ohne Fund geprüft

- Zugriff: fremde private Liste 404, Rollen „lesen“ und „transport“ 403, ohne Rolle 404, Slug-Tausch; Ladung nur aus dem eigenen Bereich; CSRF für alle Inhaltstypen; Injection ins PDF (PDF-Syntax, Steuer- und Richtungszeichen, Zeilen); Antwort-Header; Protokoll ohne freie Texte; RLS auf `area_document`; Absender (Längen, XSS); Vorschau ohne Texte.

### Nicht geprüft

- Grenze „zusammen 2 gleichzeitig“ mit drei Personen; Darstellung in PDF-Programmen; mehrere Instanzen.

## Nachprüfung Etappe 4d – Änderungsscheine (15.12.2026)

Neu: `src/lib/server/aenderungen.ts`, Seiten unter `/bereich/[slug]/aenderungen`, Rolle `werkstatt`, `drizzle/0022_aenderungsscheine.sql` (RLS, Trigger für Nummer, Zeitpunkt und Verlauf), `worker/markierung.ts` (markierte Fassung), Auslieferung und Aufräumen der Fotos, Löschfrist für erledigte Scheine, Einstellung Werkstatt-Postfach. Unabhängiger Prüfer mit Code (ohne diese Datei), laufender Instanz, eigener Testdatenbank für den Worker.

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| P4d-1 | Gültige Eingaben scheiterten an Grenzen der Datenbank (viele Punkte, lange Texte je Nummer, Beschreibung aus Emoji) mit 500, Eingaben verloren | niedrig | behoben: Grenzen vorher geprüft (2000 Punkte, Größe von Markierungen und Texten, Länge in Zeichen), auch im Editor; Grenzen der Datenbank ergeben eine Meldung |
| P4d-2 | Statuswechsel ohne Mengenbremse; gleicher Status schrieb Verlauf und Protokoll | niedrig | behoben: 30 in 15 Minuten je Person; gleicher Status ändert nichts |
| P4d-3 | `updated_at` für die App-Rolle frei setzbar (Löschfrist beeinflussbar) | niedrig | behoben: kein Spaltenrecht mehr, Zeitpunkt setzt ein Trigger |
| P4d-4 | Datenbank prüfte Markierungen und Foto-ID beim direkten Anlegen nicht | Info | behoben: Trigger verlangt Arrays und ein neues, noch nicht verwendetes Foto; Worker zeichnet ohnehin nur aus Tabellenwerten |
| P4d-5 | Änderung des Werkstatt-Postfachs ohne Protokoll | Info | behoben: Eintrag `area.workshop_mail` (nur Domain) |
| P4d-6 | Laufzeit des Workers bei vielen Punkten | Info | durch 2000 Punkte begrenzt (rund 1 s) |

### Ohne Fund geprüft

- Rechte aller Seiten und Aktionen je Rolle und Bereich; Rolle Werkstatt bei allen übrigen Funktionen ohne Schreibrechte; RLS direkt (Spalten, fremde Person, Status, markierte Fassung, Verlauf, Löschen); Fotos und markierte Fassung nur mit Leserecht.
- Upload (SVG, HTML, Größe, Polyglot, Dekompressionsbombe); Markierungen (Injection in das SVG über Farben, Zahlen, Nummern); XSS in Beschreibung und Texten; Hinweise und Mails ohne Inhalte; CSRF; Aufräumen behält die Fotos; Löschfrist.

### Nicht geprüft

- Echter Mailversand; Editor im Browser durch den Prüfer (E2E-Tests decken ihn ab); mehrere Prozesse gleichzeitig.

## Gesamtprüfung der Anwendung (0.19.0, 15.12.2026)

Prüfung der ganzen Anwendung nach dem Abschluss von Etappe 4, zugleich Nachprüfung der Änderung „Profile schalten Funktionen“ (`src/hooks.server.ts`, `src/lib/server/bereich.ts`, `src/lib/server/funktionen.ts`, Routen unter `/bereich/[slug]`). Produktions-Build mit Worker gegen eine eigene Datenbank; Testdaten mit drei Bereichen (zwei mit Profil „Träger“, einer ohne), sieben Personen in allen Rollen, System-Admin ohne Bereichsrolle und Notfallzugang. Eigene Prüfung einschließlich der regelmäßigen Prüfung (XSS, Secrets, Abhängigkeiten, Service Worker); danach ein unabhängiger Prüfer, der nur Adresse, Testzugänge und Code bekam (ohne diese Datei). Alle Funde selbst nachgestellt, behoben und erneut angegriffen.

### Funde der eigenen Prüfung

| # | Fund | Schwere | Stand |
|---|---|---|---|
| G-E1 | Aktion einer gesperrten Seite antwortete mit 403 statt 404, wenn die Rolle nicht reichte – verrät, dass es die Funktion gäbe | Info | behoben: Funktion wird vor der Rolle geprüft; E2E-Test |

### Funde des unabhängigen Prüfers

| # | Fund | Schwere | Stand |
|---|---|---|---|
| G1 | Ohne Profil „Träger“ blieben Träger über Export (`traeger`), Etiketten (`traeger`, `q`), „Merken“ (`art=traeger`), Lager-Suche und -Liste, Übersicht, Teilesuche über die Trägerkennung und Scan-Erkennung erreichbar | mittel | behoben: `requireCarriers` in Export, Etiketten und Merken (404); Loads laden Trägerdaten nur mit Profil; Suche und Scan-Erkennung ohne Träger; DB- und E2E-Tests, Angriffe mit abgeschaltetem Profil in Bereich A wiederholt |
| G2 | Unangemeldete Anfragen an `/anmelden/notfall` wurden vor jeder Mengenbremse bis 16 MB eingelesen; 24 parallele Anfragen trieben den Speicher von 142 auf 626 MB | mittel | behoben: Hook weist Inhalte an öffentliche Pfade ohne Längenangabe (411) oder über 8 KB (413) ab, bevor sie gelesen werden; wiederholt: 24 × 413, Speicher bleibt bei rund 110 MB, auch `chunked` abgewiesen |
| G3 | Ungültige Kennung in `teile/[id]` ergab 500 und Abfragetext im Log | niedrig | behoben: 404 vor dem Laden; `listRepairs` prüft die Kennung selbst |
| G4 | Weiterleitung zur Anmeldung aus dem Hook ohne Sicherheits-Header | Info | behoben für Seiten; Daten-Anfragen (`__data.json`, `/_app/`) behalten die JSON-Weiterleitung von SvelteKit (enthält keine Inhalte) |
| G5 | Gleiche Antwort auf einen Transport mehrfach protokolliert (Verlauf und Hinweis nur einmal) | Info | akzeptiert: nur doppelte Protokollzeilen der berechtigten Rolle; bei Gelegenheit „unverändert“ melden |
| G6 | CSP erlaubt `style-src 'unsafe-inline'` | Info | akzeptiert: Svelte setzt Stile als Attribute (Übergänge, berechnete Breiten); Skripte nur mit Nonce |

### Regelmäßige Prüfung (XSS, Secrets, Abhängigkeiten, Service Worker)

- **XSS:** kein `{@html}`, `innerHTML`, `eval` oder `new Function` in App und Worker.
- **Secrets:** keine Schlüssel, Tokens oder Passwörter im Repo; `.env` und `e2e/.notfall.json` ausgeschlossen; nur `.env.example`.
- **Abhängigkeiten:** alle genutzt; `npm audit --omit=dev` ohne Befund; in der Entwicklung nur das bekannte esbuild aus drizzle-kit (siehe Offene Punkte).
- **Service Worker:** cacht nur Dateien des Builds und `offline.html`, nie Seiten, Antworten, Fotos oder Exporte; Build-Dateien nur mit 200 und passendem Typ, sonst bleibt der alte Worker; neue Version sofort aktiv, alte Caches gelöscht; Hinweis zum Neuladen über `updated` (Abfrage alle 5 Minuten), danach lädt SvelteKit Seiten vollständig.

### Ohne Fund geprüft

- Rechte-Matrix: alle Seiten und 38 Formular-Aktionen je Rolle, fremder Bereich 404, fehlende Rolle 403, System-Admin ohne Bereichsrolle 404; IDOR über den Kurznamen eines anderen Bereichs.
- Scan-Aufgaben und Zoll-Warenliste ohne Profil 404; `__data.json` gesperrter Seiten ohne Daten.
- RLS direkt als App-Rolle (fremde Bereiche, fremde Merklisten, Fotos, Tabellen der Anmeldung, ohne Person).
- Mengen nie unter 0 auch parallel; Statusübergänge von Transporten; Namen nur für berechtigte Rollen.
- Sitzungen, Abmelden, Inaktivität; Notfallzugang mit TOTP (einmalig), Fehlversuche, `X-Forwarded-For`; Rücksprungziele.
- CSRF (ohne, fremde, `null`-Origin), keine CORS-Header; Uploads (SVG, Polyglot, Dekompressionsbombe) und Auslieferung; CSV-Formeln, LIKE-Platzhalter, Markierungen; SSRF bei Push und Terminplan; Header, Fehlerseiten, `/health`; Audit-Log ohne Geheimnisse.

### Nicht geprüft

- Echter Entra-Ablauf (Callback mit gültigem Code, Gruppen, Entzug einer Zuordnung).
- Mail- und Push-Versand; Inhalt der Beleg-PDFs auf Injection und Laufzeit unter Last; Änderungsschein mit Foto von Anfang bis Ende durch den Prüfer (E2E-Tests decken ihn ab).
- Verhalten des Service-Worker-Updates im echten Browser über eine neue Version hinweg; Absturz des Containers bei G2 (ohne Docker-Grenze getestet).

## Nachprüfung Rahmen (0.20.0, 16.12.2026)

Berührt: `src/routes/(app)/bereich/[slug]/+layout.server.ts` (Zähler für die Navigation), `src/routes/(app)/bereich/[slug]/+page.server.ts` und `src/routes/(app)/+page.server.ts` (Weiterleitung zum Bestand), App-Rahmen mit Konto-Menü, `countOpenRepairs`, `countTodayOrders`. Unabhängiger Prüfer mit Code-Diff und laufender Instanz (ohne diese Datei).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| R1 | Stapler-Zähler lud auf jeder Bereichsseite alle offenen Aufträge (bis 300 Zeilen) | Info | behoben: eigene Zählabfrage `countTodayOrders`, Test gegen `listOrders` |
| R2 | Kommentar an falscher Funktion | Info | behoben |

**Ohne Fund geprüft:** Zähler nur im eigenen Bereich und mit passender Rolle/Funktion (auch direkt per RLS); fremder und unbekannter Bereich in `__data.json` byte-gleich 404; Weiterleitungen ohne offenes Ziel (fester Pfad nach der Rechteprüfung), keine Schleifen; Schadcode in Bereichs- und Personennamen im Kopf, Konto-Menü und eingebettetem JSON maskiert; Menüpunkte ersetzen keine Rechteprüfung; Abmelden nur per POST mit Origin-Prüfung.

**Nicht geprüft:** Notfallzugang mit der neuen Startseite; Navigation im Browser mit JavaScript durch den Prüfer (E2E-Tests decken sie ab).

## Nachprüfung Listen (0.21.0, 16.12.2026)

Berührt: Listenseiten unter `/bereich/[slug]` (Teile, Mengenartikel, Träger, Transporte, Änderungsscheine, Merklisten) und das Protokoll der Verwaltung, nur Darstellung; Abfragen, Rechte und Prüfung der Filter unverändert. Unabhängiger Prüfer mit Code-Diff und laufender Instanz (ohne diese Datei).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| L1 | Bereich ohne Profil „Träger“ zeigte in der Teile-Liste noch die Kennung eines Trägers, wenn Daten aus der Zeit mit Profil übrig sind | Info | behoben: Ort ohne Träger, Beschriftung der Suche ohne „Träger“ |
| L2 | Trägersuche gab sehr lange Suchtexte ungekürzt zurück (abgelehnt, keine Abfrage) | Info | behoben: auf 40 Zeichen gekürzt wie bei den anderen Listen |

**Ohne Fund geprüft:** Schadcode in allen neu ausgegebenen Werten (Titel, Kennungen, Arten, Orte, Merklisten, Personen, Projekte, Transporte, Änderungsscheine) in Tabelle, Karten und Hydrationsdaten; Klassen der Pillen nur aus festen Tabellen; Filterparameter und Felder für „Weitere anzeigen“ und Export kodiert; Injection in Filtern; Bereichstrennung und Profil ohne Träger; Links nur aus `resolve()` mit Daten der Datenbank.

**Nicht geprüft:** Filter-Blatt im Browser durch den Prüfer (E2E-Tests decken es ab); CSV-Exporte (nicht geändert).

## Nachprüfung Begriffe (0.22.0, 16.12.2026)

Berührt: neue Spalte `area_document.terms` (Migration 0024, `GRANT UPDATE (terms)`), Einstellung `begriffe.projekt` in `app_setting`, Aktionen `…/einstellungen?/begriffe` und `/verwaltung/begriffe?/projekt`, Begriffe in Oberfläche, Servermeldungen, Benachrichtigungen, CSV- und Notfall-Export und Belegen. Unabhängiger Prüfer mit Code-Diff, laufender Instanz und Datenbank (ohne diese Datei).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| B1 | Konkrete Fachbegriffe in Kommentaren, Tests und einem Hilfetext (Projektregel: nur in Konfiguration bzw. Datenbank); gleiche Begriffe auch in älteren Tests | mittel (Vertraulichkeit) | behoben: neutrale Beispiele, auch in den älteren Tests |
| B2 | Ortsprüfung beim Speichern eines Teils lud die Begriffe bei jedem Aufruf, nicht nur im Fehlerfall | niedrig | behoben: nur noch bei einer Meldung |
| B3 | Begriffe ohne Unicode-Normalisierung (zerlegte Umlaute abgewiesen) | Info | behoben: NFC vor der Prüfung, Test |
| B4 | Meldungen beim Ändern von Fächern laden die Begriffe, während die Fachsperre gehalten wird | Info | akzeptiert: nur im Fehlerzweig, getrennter Verbindungspool, kein Deadlock |
| B5 | Projektbegriff ist je Prozess 30 s zwischengespeichert; Worker zeigt den alten Wert bis zu 30 s | Info | akzeptiert |
| B6 | Datenbank prüft nur Objekt und Größe (2 KB), nicht den Aufbau | Info | akzeptiert: jeder Wert wird beim Lesen geprüft, ungültige fallen auf die Vorgabe zurück |

**Ohne Fund geprüft:** Ändern nur durch die Bereichsverwaltung im eigenen Bereich (Live: Lesen und Bearbeiten 403, fremder Bereich 404; RLS und Spaltenrechte in der Datenbank), Projektbegriff nur System-Admin (403 sonst), fremder Origin 403; Wörter nur aus Buchstaben, Ziffern, Leerzeichen, Bindestrich (kein XSS, keine CSV-Formel; `csvCell` zusätzlich), PDF über `pdfText`; kein Durchsickern fremder Bereichsbegriffe (`begriffeFuerBereich` nur nach Rechteprüfung bzw. im Worker); ungültige gespeicherte Werte (`__proto__`, Arrays, falsches Geschlecht) ohne Absturz; Audit `area.terms` und `settings.project_term` mit Person und IP; Benachrichtigungstext bleibt unter 80 Zeichen und enthält nur den eingestellten Begriff und die Nummer.

**Nicht geprüft:** Darstellung von Mail und Push beim Empfänger; Last auf den Verbindungspools.

## Nachprüfung Einstellungen (0.23.0, 16.12.2026)

Berührt: Einstellungsseite eines Bereichs (Aufbau, Texte, Rückmeldeschlüssel der Aktion `werkstatt`), neue Bausteine `Info.svelte` (Erklärungsblase) und `KennungFelder.svelte` (Vorschau der Kennung), Katalog-Hinweise mit Begriffen des Bereichs, „Schlagworte“ statt „Tags“ in Teile-Liste, Teil-Detail und CSV-Kopf. Rechteprüfung und Abfragen unverändert. Unabhängiger Prüfer mit Code-Diff und laufender Instanz (ohne diese Datei).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| O1 | Erklärungsblase blieb offen, wenn man per Tab aus ihr herausging (zulässig, weil per Klick geöffnet) | Info | behoben: schließt beim Verlassen per Tab, Test |
| O2 | Werkstatt-Postfach meldete Erfolg und Fehler im Abschnitt „Absender“ | Info | behoben mit dem Umbau (eigener Schlüssel `werkstatt`) |

**Ohne Fund geprüft:** Rechte aller Aktionen der Seite live (Lesen und Bearbeiten 403, fremder Bereich 404, System-Admin ohne Bereichsrolle 404, Verwaltung erlaubt); keine HTML-Ausgabe von Eingaben (Vorsilbe in der Vorschau, Katalogeinträge, Absender, Postfach, Begriffe), `style:`-Variable der Blase nur numerisch aus der Position; Blase zeigt nur feste Texte und Begriffe des eigenen Bereichs, geschlossen `hidden`; Rückmeldungen nur im eigenen Abschnitt; CSV-Formelschutz unverändert.

**Nicht geprüft:** Darstellung mit Screenreader; Aktionen zum Ändern von Arten, Merkmalen und Katalogeinträgen nur im Code (gleiche Rechteprüfung).

## Nachprüfung Orientierung (0.24.0, 16.12.2026)

Berührt: nur Darstellung auf Lager, Lagerort, Fach, Lager einrichten, Scannen, Scan-Aufgabe, Transporte, Transport anfragen und Auslastung (Einleitungssätze, Hilfetexte, Erklärungsblasen), Zweck-Text je Scan-Aufgabe, eine globale CSS-Klasse. Keine Server- oder Rechteänderung. Unabhängiger Prüfer nur mit Code-Diff (ohne diese Datei).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| R1 | Drei Erklärungen bildeten ein Adjektiv mit fester männlicher Endung vor dem frei benennbaren Begriff für Träger | Info | behoben: Formulierung ohne Adjektiv |

**Ohne Fund geprüft:** keine HTML-Ausgabe neuer Texte, Begriffe nur aus der geprüften Konfiguration; neue Bedingungen zeigen nichts zusätzlich an (nur `data.may.*` und eine Einschränkung auf das Profil „Träger“); keine Serverdateien geändert; Aussagen der Texte stimmen mit Rechten und Abläufen im Code überein.

**Nicht geprüft:** Laufzeitverhalten durch den Prüfer (E2E-Tests decken es ab).

## Nachprüfung Design-Grundlagen (0.25.0, 16.12.2026)

Berührt: nur Darstellung – Farbwerte und Bausteine in `src/app.css`, Stile des App-Rahmens, Kachelanordnung der Scan-Seite, drei fehlende Leerzeichen. Unabhängiger Prüfer nur mit Code-Diff (ohne diese Datei), Kontraste nachgerechnet.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| G1 | Fokusrahmen von Listenzeilen wurde durch die neue Listenfläche (`overflow: hidden`) abgeschnitten | mittel (Barrierefreiheit) | behoben: Fokus innen gezeichnet, auch bei Karten |
| G2 | Knöpfe brachen lange Texte nicht mehr um (Risiko bei 360 px) | niedrig | behoben: Umbruch wie vorher erlaubt |
| G3 | Belegungsbalken ohne Rand kaum von der Fläche zu unterscheiden | niedrig | behoben: Rand mit 3:1 wieder da |
| G4 | Doku nannte fett und Abstände enger als umgesetzt | Info | behoben: Doku angepasst |

**Ohne Fund geprüft:** Kontraste hell und dunkel (Text ≥ 5,2:1, Pillen ≥ 5,3:1, Fokus 6,4:1, Feldrand 3,1:1 bzw. 3,5:1); Status nie nur über Farbe; Pfeile an Abschnitten überdecken keinen Text; keine externen Ressourcen, keine neue Abhängigkeit, CSP und Rechte unberührt.

**Nicht geprüft:** Windows-Kontrastmodus.

## Nachprüfung Teil-Detail (0.26.0, 17.12.2026)

Berührt: nur Darstellung der Teil-Detailseite und der Teile-Liste (zweispaltiger Aufbau, Status-Pille, Zuordnung Status → Pillenfarbe zentral in `src/lib/teile.ts`). Keine Server-, Rechte- oder Hook-Dateien. Unabhängiger Prüfer nur mit Code-Diff (ohne diese Datei).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| D1 | Regionsname der Seitenspalte nutzte ein festes Wort statt des eingestellten Begriffs | niedrig | behoben: Name aus dem Begriff des Bereichs |
| D2 | Status und Zustand standen doppelt (Statuszeile und Angaben) | Info | behoben: nur noch in der Statuszeile |

**Ohne Fund geprüft:** keine HTML-Ausgabe von Nutzerdaten; Sichtbarkeit aller Bedienelemente unverändert an `data.may.*` und `data.features.*`; Formulare und Aktionen (Ändern, Foto, Foto entfernen, Etikett, Transport, Änderungsschein) unverändert; Überschriftenfolge, h1-Name, Lesereihenfolge, `dl` mit `div`-Gruppen.

**Nicht geprüft:** Kontraste neu gemessen (Farbpaare unverändert aus `app.css`).

## Nachprüfung Lager-Übersicht (0.27.0, 17.12.2026)

Berührt: nur Darstellung der Lagerübersicht (Kennzahlen-Kacheln, zwei Spalten). Suche, Weiterleitung, Server- und Rechtedateien unverändert. Unabhängiger Prüfer nur mit Code-Diff (ohne diese Datei).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| L1 | Kachel „Bereit zum Einlagern“ ohne bereite Träger sah klickbar aus, war aber kein Link | niedrig | behoben: dann eine Fläche ohne Link |
| L2 | Langer eingestellter Begriff konnte in den kleinen Handy-Kacheln überlaufen | niedrig | behoben: Umbruch erlaubt |
| L3 | „Außerhalb des Lagers“ zählt nur nicht bereite Träger | Info | akzeptiert: passt zur gleichnamigen Liste darunter |

**Ohne Fund geprüft:** Ausgabe kodiert; Kacheln nur mit Profil „Träger“, keine neuen Daten; Anker-Ziele vorhanden; Überschriftenfolge und Lesereihenfolge; Suche und 303-Weiterleitung unverändert.

## Nachprüfung Fächerraster (0.28.0, 17.12.2026)

Berührt: nur Darstellung des Fächerrasters (Punkte, Legende, Ebenen links) und zwei kleine globale Stile. Keine Server- oder Rechtedateien. Unabhängiger Prüfer nur mit Code-Diff (ohne diese Datei), Kontraste nachgerechnet.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| F1 | Überbelegtes Fach für lose Teile oder Mengenartikel: Punkt zeigte „überbelegt“, der Text nicht | niedrig | behoben: Text nennt „überbelegt“ |
| F2 | Punkte „frei“ und „gesperrt“ auf dem Seitenhintergrund unter 3:1 | niedrig | behoben: dunkleres Grau, hell und dunkel |
| F3 | Nach der Hauptüberschrift folgten direkt Ebenen-Überschriften (h3), schon vorher so | niedrig | behoben: Zwischenüberschrift für Hilfstechnik |
| F4 | Ungenutzte Klasse am Fach | Info | behoben |

**Ohne Fund geprüft:** Ausgabe kodiert; Punkte nur zusätzlich zum Text, Legende mit Namen; Legende ohne Profil „Träger“ korrekt; Lesereihenfolge; globale Abstände ohne Doppelung auf anderen Seiten.

## Nachprüfung Einstellungen-Aufbau (0.29.0, 17.12.2026)

Berührt: nur Aufbau der Einstellungsseite (Gruppentitel links, je ein Satz unter jeder Gruppe). Formulare, Aktionen, Rückmeldungen und Rechte unverändert. Unabhängiger Prüfer nur mit Code-Diff (ohne diese Datei).

Funde: keine mit Schwere hoch, mittel oder niedrig. Hinweise (Info): der Satz zu „Belege und Mails“ nennt die Zoll-Warenliste nicht – behoben; die Werkstatt-Mail geht nur bei eingetragenem Postfach – steht am Feld.

**Ohne Fund geprüft:** alle Aktionen, Felder, `enhance` und Aufklapp-Zustände unverändert; neue Texte fest und zutreffend (Orte als Transportziel, Mail an die Werkstatt); Regionsnamen, Überschriftenfolge und Lesereihenfolge.

## Nachprüfung Handy-Ansichten (0.30.0, 17.12.2026)

Berührt: nur Darstellung – Scan-Aufgaben am Handy als Liste, Scan-Schritt als Akzentfläche, globale Klasse `.angaben-zeilen` und ihre Nutzung auf der Fachseite, Abstand des Auslagern-Formulars. Keine Server- oder Rechtedateien. Unabhängiger Prüfer nur mit Code-Diff (ohne diese Datei), Kontraste nachgerechnet.

Funde: keine mit Schwere hoch, mittel oder niedrig. Hinweise (Info, akzeptiert): am Handy kein Rahmenwechsel beim Überfahren der Scan-Aufgaben (Touch, Fokus bleibt sichtbar); Begriffe in Angaben nur über Farbe und Spalte abgesetzt (Kontrast 6,0:1 bzw. 7,6:1).

**Ohne Fund geprüft:** Zielgrößen auf Scan-Seiten (≥ 56 px), Fokus im Handscanner-Modus und `aria-live` am Schritt unverändert; Fokus in der Liste innen gezeichnet; Kontrast auf der Akzentfläche (14,3:1 hell, 11,0:1 dunkel); Info-Knopf im `dt` gültig und bedienbar; Formulare unverändert.

## Neuigkeiten nachgetragen (0.66.6, 22.12.2026)

Berührt: `package.json`, `package-lock.json` (nur die Versionsnummer), dazu `src/lib/neuigkeiten.ts`, `src/lib/neuigkeiten-stand.ts`, `CHANGELOG.md`. Keine Abhängigkeit geändert, keine Logik; ohne unabhängigen Prüfer. Dieser Abschnitt wurde nach dem Merge von 0.66.6 nachgetragen, weil die Prüfung „sicherheitskritisch“ den Eintrag verlangt.

## Gestaltung: Listenkopf der Personen (0.66.5, 22.12.2026)

Berührt (nur Darstellung): `src/routes/(app)/verwaltung/personen/+page.svelte` (Suche und Chips in `.listen-kopf`), `src/lib/components/Chips.svelte` (Chips ohne Treffer ausgeblendet). Keine Änderung an Logik, Rechten, Eingaben oder Antworten; deshalb ohne unabhängigen Prüfer.

## Gestaltung: Abstände und Überlauf (0.66.4, 22.12.2026)

Berührt (nur Stile und Darstellung): `src/routes/(app)/verwaltung/+page.svelte`, `…/verwaltung/+layout.svelte`, `…/verwaltung/darstellung/+page.svelte`, `…/verwaltung/rollen/+page.svelte` (Tabelle auf schmalen Bildschirmen gestapelt, Beschriftung per `data-titel` und CSS), `src/routes/(auth)/+layout.svelte`, `…/anmelden/gast/einrichten/[token]/+page.svelte` (Abstand und Eckenrundung über vorhandene Variablen). Keine Änderung an Logik, Rechten, Eingaben, Formularen oder Antworten; deshalb ohne unabhängigen Prüfer (bewusste Abweichung, im PR genannt). Neue Prüfungen: `src/lib/design-abstaende.test.ts`, `nichtsLaeuftUeber()` im Seitentest.

## Terminplan ohne Einrichtung (0.66.3, 22.12.2026)

Berührt: `src/routes/(app)/verwaltung/terminplan/+page.svelte`, `src/routes/(app)/verwaltung/+page.svelte`, `src/lib/server/verwaltung-stand.ts`, `src/lib/server/betrieb.ts`, `worker/index.ts`. Nur Anzeige und Zählung: Ohne Feldzuordnung oder Adresse gilt der Terminplan nicht als gestört (keine Fehlalarme in „Zu tun“ und `/health/betrieb`). Rechte, Eingaben und Antwort des Endpunkts unverändert; keine Nachprüfung durch einen unabhängigen Prüfer nötig, weil keine neue Angriffsfläche entsteht. Restrisiko: Ein Terminplan, dessen Zuordnung gelöscht wird, meldet keine Störung mehr – die Seite zeigt dann „Noch keine Feldzuordnung“.

## Nachprüfung Protokoll ohne Anmeldung (0.66.1, 22.12.2026)

Berührt: `src/lib/server/audit.ts`, `src/lib/server/rate-limit.ts`. Ereignisse des Notfallzugangs haben eigene Kontingente im Protokoll ohne Anmeldung; die Begrenzung von Versuchen verdrängt bei voller Speichergrenze zuerst Abgelaufenes, dann den am längsten ruhenden Schlüssel (auch abgewiesene Versuche zählen als Nutzung); Unit- und DB-Tests. Unabhängiger Prüfer gegen die laufende Instanz: kein Fund hoch oder mittel, Hinweise umgesetzt.

**Ohne Fund geprüft:** parallele Anfragen (gezählt vor der Prüfung), lange und wechselnde Kennungen, Obergrenze der Einträge je Adressbereich und 15 Minuten, Speicher der Begrenzungen, keine neuen ungebremsten Wege.

**Bekannt:** Gast-, Einladungs- und Entra-Ereignisse teilen sich weiter ein Kontingent von 30 je Adressbereich und 15 Minuten.

## Nachprüfung Gäste sehen nur Einzelteile (0.66.0, 21.12.2026)

Berührt: `drizzle/0034_gast_nur_teile.sql` (Funktion `bestand_see_areas()`, Lese-Richtlinien), `src/lib/roles.ts` (Tätigkeit `einsehen`), `src/lib/server/auth/access.ts` (`requireAnyRole` ohne Gäste), Seiten unter `src/routes/(app)/bereich/[slug]/**` (Lager, Träger, Auslastung, Mengen, Transporte, Änderungsscheine), Teileliste und Teilseite ohne Ort und Verlauf, Navigation, Handbuch. Unabhängiger Prüfer gegen die laufende Instanz als Gast und mit anderen Rollen, dazu RLS direkt in der Datenbank.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| G1 | Orte außerhalb (Katalog „place“) für Gäste in der Datenbank lesbar | niedrig | behoben: Richtlinie ohne Gäste für `place`; DB-Test |
| G2 | Metadaten aller Dateien des Bereichs für Gäste lesbar (auch Fotos von Änderungsscheinen) | niedrig | behoben: Gäste nur Dateien, die Foto eines Teils sind; DB-Test |
| G3 | `item.carrier_id` und `item.slot_id` für Gäste in der Datenbank lesbar (nur Kennungen, ohne die gesperrten Tabellen ohne Bedeutung) | niedrig | akzeptiert: RLS wirkt je Zeile; die App blendet beides aus; zeigt höchstens, welche Teile zusammen liegen |
| G4 | `area_document` (Absender, Postfach der Werkstatt) für Gäste in der Datenbank lesbar | Info | akzeptiert: Begriffe und Kennfarbe stehen in derselben Zeile und werden gebraucht; die App zeigt Gästen Absender und Postfach nicht |
| G5 | Handbuch und Rechtetabelle nannten für Gäste Verlauf, Export und Merklisten | Info | behoben: eigenes Kapitel für Gäste, Tabelle „außer Gast“ |
| G6 | Status „außer Haus“, Änderungsdatum (zeigt die letzte Bewegung) und Wert für Gäste sichtbar | Info | 0.66.2: Wert und Änderungsdatum für Gäste ausgeblendet, Sortierung danach nicht möglich; Status bleibt bewusst sichtbar (Verfügbarkeit) |

**Ohne Fund geprüft:** alle gesperrten Seiten und ihr `__data.json` als Gast 403 ohne Daten; Aktionen (Merklisten, Transporte, Teile, Träger, Mengen, Schlagworte, Belege, Projekte) 403; Teileliste und Teil ohne Ort, Verlauf und Änderungsscheine; Suche nach der Kennung eines Trägers findet für Gäste nichts; Fotos von Änderungsscheinen nicht über `/dateien`; keine Benachrichtigungen an Gäste; in der Datenbank 0 Zeilen in Träger, Orten, Verlauf, Mengen, Transporten, Änderungsscheinen, Projekten, Terminen, Merklisten; Schreib-Richtlinien und SECURITY-DEFINER-Funktionen ohne Gäste; andere Rollen sehen alles wie bisher.

**Nicht geprüft:** Gast mit Rollen in mehreren Bereichen (keine Testdaten); Fotos von Änderungsscheinen live (nur Code und DB-Test).

## Nachprüfung Anmeldung am Notfallzugang (0.65.1, 21.12.2026)

Berührt: `src/lib/server/auth/local.ts` (`kennungFuerProtokoll`), `src/routes/(auth)/anmelden/notfall/+page.server.ts`. Protokollangaben fehlgeschlagener und gebremster Anmeldungen vereinheitlicht; DB-Test. Unabhängiger Prüfer gegen die laufende Instanz: ohne Fund.

**Ohne Fund geprüft:** gleiche Antwort und keine messbar andere Antwortzeit für bekannte und unbekannte Kennungen; Bremse je Kennung und je Adressbereich greift, auch für unbekannte Kennungen; einheitliche Fehlermeldung; Protokoll nur mit gekürzter Adresse.

**Nicht geprüft:** Verhalten hinter dem Proxy (unverändert, siehe A9).

## Nachprüfung Betrieb und Überwachung (0.65.0, 21.12.2026)

Berührt: `src/lib/server/betrieb.ts` (neu), `src/routes/health/betrieb/+server.ts` (neu, öffentlicher Pfad mit eigenem Zugang), `src/routes/(app)/verwaltung/betrieb/**`, `src/lib/server/verwaltung-stand.ts`, `worker/index.ts`, `worker/aufgaben.ts`, `docker-compose.yml` (`BETRIEB_TOKEN` nur im App-Container), `package.json`. Unabhängiger Prüfer gegen die laufende Instanz mit allen Rollen und manipulierten Werten in `app_setting`.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| B1 | Nach einem Neustart galten auch gescheiterte Aufgaben als „wartet“; eine Neustart-Schleife meldete dauerhaft „ok“ | mittel | behoben: gescheitert bleibt gescheitert, Starts der letzten 24 Stunden gezählt (ab 5 gestört); Tests |
| B2 | Zeiten in der Zukunft oder in losem Format galten als frisch | niedrig | behoben: nur ISO-Format, höchstens 5 Minuten voraus; Test |
| B3 | Fehlende Angabe „aktiv“ machte alle Aufgaben „nicht eingerichtet“ | niedrig | behoben: Aufräumen, Mails, Bilder gelten immer als eingerichtet; fehlender Notfall-Export unter „Zu tun“ |
| B4 | Aussetzende Fehler erreichten die Toleranz nie | niedrig | behoben: Stundenfenster, ab der Hälfte von mindestens 4 Läufen gestört; Tests |
| B5 | Zugang ohne Mengenbremse, Länge als einzige Bedingung | Info | Zugang muss zufällig sein (mindestens 10 verschiedene Zeichen, Anleitung `openssl rand -hex 32`); keine Bremse nötig bei 256 Bit |
| B6 | Schema `bearer` klein abgelehnt, 401 ohne `WWW-Authenticate` | Info | behoben |
| B7 | Herzschlag hing an der Mail-Schleife | Info | behoben: eigener Takt |
| B8 | Ungültige Version leer statt „–“ angezeigt | Info | behoben |

**Ohne Fund geprüft:** Seite und `__data.json` ohne Anmeldung 303, alle Rollen außer System-Admin 403 ohne Daten; Zugang über SHA-256 und Vergleich in konstanter Zeit, falsche Länge, Groß- und Kleinschreibung des Zugangs, `Basic`, doppelte Header, Sitzungscookie statt Zugang: 401; Antwort nur mit Zuständen (keine Version, Zeiten, Hinweise, Namen), DB-Fehler als allgemeines 503; HEAD, OPTIONS 405, POST durch CSRF-Schutz abgelehnt; `no-store` auf allen Antworten; Pfadtricks führen zur Anmeldung oder 404; gespeichertes XSS über Hinweis und Version bereinigt und kodiert; kaputte Werte (Typen, Prototyp-Schlüssel, riesige Werte) ohne 500.

**Nicht geprüft:** echter Worker unter Last; Darstellung bei 390 und 360 px nur im eigenen Durchgang.

## Nachprüfung Protokoll in Klartext (0.64.0, 21.12.2026)

Berührt: `src/lib/server/protokoll.ts` (neu, Abfrage mit Filtern), `src/lib/protokoll.ts` (neu, Arten und Texte), `src/routes/(app)/verwaltung/protokoll/**`, `package.json`. Unabhängiger Prüfer gegen die laufende Instanz mit allen Rollen.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| W1 | `zeitraum` mit geerbten Namen (`constructor`, `__proto__`) führte zu 500 | niedrig | behoben: nur eigene Schlüssel; DB-Test |
| W2 | Suche mit Nullzeichen oder einem beim Kürzen geteilten Ersatzpaar führte zu 500 | niedrig | behoben: Steuerzeichen entfernt, nach Zeichen gekürzt; DB-Test |
| W3 | Art steht in SQL und im Code als zwei Regeln | Info | Test vergleicht beide über alle bekannten Ereignisse |

**Ohne Fund geprüft:** ohne Anmeldung 303, alle Rollen außer System-Admin 403 (HTML und `__data.json`) ohne Daten; SQL-Injection über alle Parameter (nur Parameter und Positivlisten); LIKE-Platzhalter wörtlich, auch nach NFKC; Länge der Suche auch nach NFKC-Erweiterung begrenzt; gespeichertes XSS über Ereigniscode, Angaben, Mail und Adresse kodiert, CSP mit Nonce; keine Tokens oder vollen Adressen in den Einträgen; Blättern ohne doppelte oder fehlende Einträge, Filter in den Links kodiert; keine Weiterleitungen.

**Nicht geprüft:** Last mit großer Tabelle (die Suche hat keinen eigenen Index; bei 365 Tagen Aufbewahrung erwartet unkritisch).

## Nachprüfung Verwaltung neu geordnet (0.63.0, 21.12.2026)

Berührt: `src/lib/server/verwaltung-stand.ts` (neu, Besitzer-Verbindung), `src/lib/server/verwaltung.ts` (`bereicheMitStand`), `src/lib/server/terminplan/index.ts` (Probeabruf), `worker/index.ts`, Routen unter `src/routes/(app)/verwaltung/**` (Layout lädt den Stand; `bereiche/neu`, `bereiche/[id]`, `terminplan?/probe`, `?/projekt`, `begriffe` als Weiterleitung, Darstellung mit `?reiter=`), `package.json`. Unabhängiger Prüfer gegen die laufende Instanz mit allen Rollen.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| V1 | Kaputt abgelegtes Ergebnis des Probeabrufs ließ die Seite mit 500 abbrechen (nur über die Datenbank erreichbar) | niedrig | behoben: Form des Ergebnisses wird geprüft, sonst „kein Ergebnis“; Feldnamen nur über eigene Schlüssel; DB-Test |
| V2 | Worker prüfte die abgelegte Zuordnung nicht noch einmal | Info | behoben: `checkMapping` im Worker, ungültig → Ergebnis mit Grund; DB-Test |
| V3 | Neue serverseitige Dateien (`verwaltung-stand.ts`, `terminplan/*`) nicht in `.github/sicherheitskritisch.txt` | Info | offen: nur auf ausdrücklichen Auftrag (CLAUDE.md Regel 13) |
| V4 | Aktion auf fremde, gültige Kennung eines Bereichs: 400 statt 404 | Info | behoben: 404 wie beim Seitenaufruf |
| V5 | Über den Probeabruf sieht ein System-Admin jedes zugeordnete Feld des ersten Projekts | Info | akzeptiert: wie bei der normalen Zuordnung; Hinweis in `datenschutz.md` |

**Ohne Fund geprüft:** alle neuen Seiten und Aktionen (HTML und `__data.json`, auch nur Layout- bzw. Seitenknoten) ohne Anmeldung 303/401, für Bereichsverwaltung, Bearbeiten, Lesen und Gast 403 ohne Stand, Namen oder Zahlen; jede Datei prüft selbst `requireSystemAdmin`; CSRF; ungültige und fremde Kennungen 404 ohne Details; Zuordnung mit Prototyp-Schlüsseln, zu vielen Segmenten, Überlänge abgelehnt; kein SSRF (Adresse nur aus der Konfiguration des Workers, höchstens ein Probeabruf je Minute); aus der Antwort gelangen nur gekürzte, bereinigte Texte und Zahlen in die Ablage; XSS über Ergebnis und Bereichsnamen kodiert, CSP mit Nonce; `?reiter=` nur aus fester Liste; Weiterleitung von `begriffe` mit festem Ziel, keine offene Weiterleitung; Fehlerseiten ohne Interna.

**Nicht geprüft:** echter Lauf des Workers (nur DB-Test mit eigenem Fetcher), gleichzeitige Probeabrufe mehrerer Admins.

## Nachprüfung Gäste und vollständige Prüfung der Anmeldung (0.62.0, 21.12.2026)

Berührt: `src/lib/server/gaeste.ts` (neu), `src/lib/server/anfrage.ts` (neu), `auth/session.ts`, `rate-limit.ts`, `lager.ts` (`withNames`), `personen.ts`, `verwaltung.ts`, `db/schema.ts`, `drizzle/0033_gaeste.sql` (Enum-Werte, `person.access_until`, `guest_invite`, Richtlinien der Merklisten), `hooks.server.ts` (Anfragekontext, Referrer-Policy, Fehlerlog), Routen `(auth)/anmelden` (Link), `(auth)/anmelden/gast/**`, `(app)/zugang`, `(app)/bereich/[slug]/einstellungen/personen/gast`, Export, Merklisten, Layouts, `worker/aufgaben.ts`, `package.json`. Unabhängiger Prüfer: die ganze Anmeldung (Microsoft nur im Code, Notfallzugang und Gäste live) nach ASVS 5.0 L2.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| A1 | Bereichsverwaltung konnte über „Zugang neu einrichten“ bzw. einen neuen Link einen Gast übernehmen, der auch in einem fremden Bereich Gast ist, und dort mitlesen | hoch | behoben: neuer Link und Zurücksetzen nur, wenn die einladende Person alle Bereiche mit gültiger Gastrolle verwaltet (oder System-Admin ist); sonst neutrale Meldung, Transaktion zurückgerollt; DB-Test |
| A2 | Häufige Passwörter angenommen (6.2.4) | mittel | teilweise: Prüfung auf Wiederholungen, nur Ziffern, Folgen und häufige Bausteine; eine vollständige Liste häufiger Passwörter fehlt (ohne neue Abhängigkeit und ohne Dienst im Netz), offener Punkt |
| A3 | Gastkonto unter einer Adresse der eigenen Organisation blockiert die spätere Microsoft-Anmeldung | mittel | behoben: Domains aus `MAIL_ALLOWED_DOMAINS` und Domains vorhandener Microsoft- und Notfallkonten werden abgelehnt; DB-Test |
| A4 | `Referrer-Policy: no-referrer` der Einrichtungsseite von den Hooks überschrieben | niedrig | behoben: eine Seite darf sie verschärfen; E2E prüft den Header |
| A5 | Gäste konnten ihr Passwort nicht ändern (6.2.2) | niedrig | behoben: `/zugang` mit altem Passwort und Code, andere Sitzungen enden; DB- und E2E-Test |
| A6 | Fehlgeschlagene und gebremste Einrichtungen nicht protokolliert; ungültige Eingaben im Anmeldefeld im Protokoll | niedrig | behoben: `guest.setup.failed` (Grund), `guest.setup.throttled`; Mail nur, wenn sie gültig aussieht |
| A7 | Einladungsseite verriet Konten anderer Bereiche und meldete Notfallkonten als Microsoft-Konten | niedrig | behoben: eine neutrale Meldung für alles außer Microsoft-Konten (die die Bereichsverwaltung ohnehin über die Suche findet) |
| A8 | Token im Fehlerlog möglich; TOTP-Schlüssel blieb in der Einladung; Gruppenzuordnung nahm „gast“ an | Info | behoben: Pfad im Fehlerlog gekürzt, Entschlüsseln abgefangen, Schlüssel beim Einrichten aus der Einladung gelöscht, `createMapping` ohne „gast“ |
| A9 | Bremsen je Adressbereich: hinter einem Proxy ohne passende `ADDRESS_HEADER`/`XFF_DEPTH` teilen sich alle Gäste ein Kontingent | Info | Hinweis in Offene Punkte (Betrieb) |
| A10 | Gäste dürfen Rückmeldungen mit Bild senden; Gäste sehen Projekte (ohne Namen) | Info | akzeptiert: Bild wird im Worker neu kodiert wie bei allen; Projekte laut Spec |

**Ohne Fund geprüft:** Einladungstoken 256 Bit nur als SHA-256, ungültige, kaputte und benutzte Links sehen gleich aus, benutzter Link 410, neuer Link macht ältere ungültig, `no-store`; sechs gleichzeitige Einrichtungen ergeben genau eine; TOTP aus der Einrichtung gilt nicht für die Anmeldung, kein Code zweimal, ±1 Zeitschritt, Vergleich in konstanter Zeit; Bremse vor der Prüfung (6. Versuch 429), Schreibweisen der Mail zählen gemeinsam; gleiche Meldung und Laufzeit für unbekannte Mail, falsches Passwort, falschen Code; Cookie `__Host-`, HttpOnly, Secure, Lax, neues Token je Anmeldung, Abmelden löscht serverseitig; Leerlauf 2 Stunden live bestätigt; Ende des Zugangs, Sperre, Gastkonto mit fremder Anmeldeart sofort ungültig; Gast: alle Schreibaktionen, Exporte, Merklisten (auch RLS), Belege, Etiketten, Einstellungen, Verwaltung 403, fremder Bereich 404, keine Namen in Verlauf, Transporten und Projekten; offene Weiterleitung über `ziel=` (zehn Varianten) nicht möglich; CSRF, 8-KB-Grenze für öffentliche Pfade; Log-Injection maskiert; Notfallzugang nimmt keine Gastkonten; OIDC (PKCE S256, state, nonce, Tenant und `oid`, private_key_jwt) im Code; Argon2id, AES-256-GCM, Zufallswerte.

**Nicht geprüft:** Microsoft live, Angriffe aus mehreren Adressbereichen, Betrieb hinter dem echten Proxy, Aufräumen im Worker nur im DB-Test, Screenreader.

**Stand der Anmeldung je Kapitel (Prüfer, nach den Korrekturen):** V6 teilweise (A2), V7 erfüllt (keine Sitzungsübersicht für Personen, 7.5.2), V8 erfüllt, V10 erfüllt (nur Code), V11 erfüllt, V14 erfüllt, V16 erfüllt.

## Nachprüfung Umstieg von Gruppen (0.61.0, 21.12.2026)

Berührt: `src/lib/server/umstieg.ts` (neu), `src/lib/server/auth/entra-finish.ts` (Sperre, nur Gruppenrollen mit Zuordnung), Routen `verwaltung/rollen` (Aktion `?/uebernehmen` neu, `?/anlegen` entfernt) und `verwaltung` (Kachel), `package.json`. Unabhängiger Prüfer gegen die laufende Instanz, „Übernehmen“ wirklich ausgeführt und zurückgesetzt.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| U1 | Veraltete Gruppenrollen (Gruppe ohne Zuordnung, gesperrte Personen) wurden zu dauerhaften App-Rollen; Herausnehmen aus der Gruppe wirkt danach nicht mehr | mittel | behoben: nur aktive Personen und Rollen mit vorhandener Zuordnung; Vorschau nennt, was wegfällt; Hinweis auf der Seite, dass Herausnahmen aus Gruppen danach nicht mehr wirken; DB-Test. Rest akzeptiert: Grundlage bleibt der Stand der letzten Anmeldung (letzte Anmeldung wird bewusst nirgends gezeigt) |
| U2 | Abgelaufene App-Rolle verdrängte die Gruppenrolle, Rechte gingen still verloren | mittel | behoben: abgelaufene App-Rolle wird durch die Gruppenrolle ersetzt (unbefristet), „davon in der App“ zählt nur gültige; DB-Test |
| U3 | Wettlauf Anmeldung/Übernahme konnte Gruppenrollen ohne Zuordnung hinterlassen | niedrig | behoben: Anmeldung nimmt die Sperre geteilt, Übernahme exklusiv; die Anmeldung löscht Gruppenrollen ohne Zuordnung in ihrer Transaktion |
| U4 | Protokoll nach dem Commit und ohne Einzelheiten | niedrig | behoben: Protokoll in derselben Transaktion; `role.granted` mit Gruppen, `role_mapping.deleted` je Zuordnung, `roles.migrated` mit Anzahlen; Verlauf zeigt „aus Gruppe übernommen“ |
| U5 | Wiederholter Aufruf ohne Offenes schrieb leere Einträge | niedrig | behoben: 409, kein Eintrag; DB-Test |
| U6 | Kein Rechtetest für die neuen Aktionen | niedrig | behoben: E2E `rechte.spec` (Nicht-Admin 403, ohne Anmeldung 401). Wirkliches Entfernen einer Zuordnung nur im DB-Test (im E2E würde es die Gruppenrollen der Testdaten ändern) |
| U7 | `createMapping` gibt es nur noch für Tests | Info | akzeptiert: keine Route nutzt es; wird mit dem Ausbau der Gruppen-Logik entfernt |

**Ohne Fund geprüft:** Seite und Aktionen nur für System-Admins (alle anderen Rollen 403, ohne Anmeldung 303 bzw. 401); keine Rechteausweitung (nur vorhandene Rollen, `system_admin` unberührt, handelnde Person bekommt nichts); RLS-Funktionen für alle Personen und Bereiche vor und nach gleich; sechs gleichzeitige Aufrufe ergeben genau eine Übernahme; CSRF (fremde und fehlende Origin, alle Formate 403); Bereichsnamen mit HTML überall kodiert; unsinnige Eingaben bei `?/entfernen` 404 ohne Interna; `?/anlegen` gibt es nicht mehr; nach dem Umstieg entstehen bei der Anmeldung keine Gruppenrollen mehr, die Admin-Gruppe setzt weiter nur `systemAdmin`.

**Nicht geprüft:** echte Entra-Anmeldung (Wettlauf nur im Code), Bedienung mit Screenreader.

## Nachprüfung Rollen in der App (0.60.0, 21.12.2026)

Berührt: `src/lib/server/personen.ts`, `src/lib/server/personen-aktionen.ts` (neu), `src/lib/server/auth/entra.ts` (Verzeichnissuche mit App-Token), `auth/entra-finish.ts`, `auth/entra-login.ts`, `auth/access.ts`, `benachrichtigungen.ts`, `einstellungen-aktionen.ts`, `db/schema.ts`, `drizzle/0032_rollen_in_der_app.sql` (Spalten und RLS-Funktionen mit Ablauf), Routen `verwaltung/personen/**` und `bereich/[slug]/einstellungen/personen/**`, `worker/aufgaben.ts`, `package.json`. Neues Anwendungsrecht `User.ReadBasic.All`. Unabhängiger Prüfer gegen die laufende Instanz mit Sitzungen je Rolle (System-Admin, Bereichsverwaltung in zwei Bereichen, Bearbeiten, Lesen, Person ohne Rolle).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| G1 | Befristete Bereichsverwaltung konnte die eigene Befristung aufheben und anderen unbefristet „Bereichsverwaltung“ geben | mittel | behoben: Wer nicht System-Admin ist, ändert keine eigenen Rollen; befristet vergibt „Bereichsverwaltung“ höchstens bis zum eigenen Ablauf; Verlängerungen protokollieren den alten Wert (`bisVorher`); DB-Test |
| G2 | Gleichzeitiges Entziehen konnte einen Bereich ohne Bereichsverwaltung lassen | niedrig | behoben: Zählen und Löschen in einer Transaktion mit Sperre je Bereich (`pg_advisory_xact_lock`); DB-Test mit gleichzeitigen Anfragen |
| G3 | System-Admins konnten andere System-Admins und den Notfallzugang sperren | niedrig | behoben: System-Admins und Notfallzugang sind hier nicht zu sperren (die einen über die Entra-Gruppe, den anderen über seine Einrichtung); Knopf ausgeblendet; DB-Test |
| G4 | Bereichsverwaltung konnte lokalen Konten (Notfallzugang) über eine gebaute Anfrage Rollen geben | niedrig | behoben: für Nicht-Admins nur Konten mit Microsoft-Anmeldung, wie in der Suche; DB-Test |
| G5 | „Letzte Bereichsverwaltung“ zu streng, wenn dieselbe Person die Rolle zusätzlich aus einer Gruppe hat | Info | behoben: nur die zu löschende Zeile wird ausgenommen; DB-Test |
| G6 | Gleichzeitiges Anlegen derselben Person aus dem Verzeichnis ergab einen Fehler 500 | Info | behoben: Verletzung des eindeutigen Index wird als Meldung zurückgegeben |
| G7 | Verzeichnissuche filterte auf `accountEnabled`, das nicht zum Basisprofil gehört (Graph hätte abgelehnt); Gastkonten anderer Mandanten erschienen | Info | behoben: kein Filter auf `accountEnabled` (deaktivierte Konten können erscheinen, sich aber nicht anmelden), `#EXT#`-Konten ausgeblendet |
| G8 | Hinweise „Neue Bereichsverwaltung“ zur selben Person ersetzen einen ungelesenen | Info | akzeptiert: je Person und Seite ein Hinweis (Regel der Benachrichtigungen, Links ohne Parameter); die Seite der Person zeigt alle Bereiche |
| G9 | Die Grenze „höchstens 5 Jahre“ gilt nur für ein gesetztes Datum, leer heißt unbefristet | Info | akzeptiert: so gewollt |
| G10 | Abgewiesene Rechteversuche (403/404, „letzte Bereichsverwaltung“) nicht im Protokoll | Info | offen wie S7 (Offene Punkte) |

**Ohne Fund geprüft:** Bereich kommt aus der Adresse, nicht aus dem Formular (fremde `areaId` ignoriert, fremder Bereich 404); Lesen und Bearbeiten bekommen beim Vergeben 403; alle Seiten und Aktionen unter `verwaltung/personen` nur für System-Admins (403), System-Admin werden ist nicht möglich; unbekannte und ungültige Kennungen 404 bzw. Meldung; gesperrte Personen bekommen keine Rolle; Sperren beendet sofort alle Sitzungen, `validateSession` prüft den Status; Ablauf wirkt sofort in Anmeldung, Rechten und allen vier RLS-Funktionen (direkt in der Datenbank geprüft), Ende des Tages in Berlin; ohne Entra kein Anlegen erfundener Personen, Name und Mail kommen aus dem Verzeichnis, vorhandene Mail blockiert; Ausgaben kodiert (Name mit HTML in Liste, Detail, Dialogen, Titel, `__data.json`), kein `{@html}`; Suchtext für Graph auf erlaubte Zeichen begrenzt; Bremse 30 Suchen je Minute; Protokoll mit handelnder Person, Bereich, Zielperson, Rolle, Ablauf; Hinweis an System-Admins ohne Namen; keine letzte Anmeldung, Sitzungs-, IP- oder Gerätedaten in Seiten und Daten; CSRF (fremder Origin 403).

**Nicht geprüft:** echte Graph-Anbindung (Suche, App-Token per Zertifikat, Umfang von `User.ReadBasic.All`) und Anmeldung über Entra live; Aufräumen abgelaufener Rollen im Worker nur im DB-Test; Push und Mail zu den Hinweisen.

## Neuigkeiten nachladen (0.59.2, 21.12.2026)

Keine Nachprüfung nötig: kein sicherheitskritischer Code; berührt nur die Versionsnummer in `package.json` und `package-lock.json`, keine Abhängigkeit geändert. Die Texte der Neuigkeiten kommen jetzt als Seitendaten nach der Anmeldung statt im Programmcode der Seite. Die neueste Versionsnummer bleibt im Programmcode (für die Markierung „neu“ im Menü); das bleibt wie N1 bei 0.58.0 akzeptiert. `?anzahl=` wird als Zahl gelesen und auf 5 bis zur Gesamtzahl begrenzt.

## Nachprüfung Suche nach der Nummer von Trägern (0.59.1, 20.12.2026)

Berührt: `src/lib/server/lager.ts` (`lookup`, `carrierWhere` über `carrierSuche`), dazu nur die Versionsnummer in `package.json`/`package-lock.json`. Bei reinen Ziffern vergleicht die Suche den Schlüssel mit einem Postgres-Muster `^\D*<Ziffern>` (Liste) bzw. `^\D*<Ziffern>$` (Lager). Unabhängiger Prüfer mit Code und laufender Instanz: kein Fund.

**Ohne Fund geprüft:** keine Muster-Injection (Zweig nur bei ASCII-Ziffern, Eingabe vorher über `validLookup` und `searchKey` auf Buchstaben und Ziffern begrenzt), Muster als gebundener Parameter (keine SQL-Injection), Länge höchstens 40, Postgres-Muster ohne Rückverfolgungs-Explosion (200 000 Zeilen unter 1 s), Bereichstrennung über `area_id` und RLS, Export der Liste nutzt denselben Filter, Fehlermeldungen ohne Interna.

**Nicht geprüft:** Treffer aus einem zweiten Bereich mit eigenen Trägern (Testdaten ohne), Bereiche ohne Profil „Träger“ (dort blendet die Lagersuche Träger ohnehin aus).

## Handbuch kompakt (0.59.0, 20.12.2026)

Keine Nachprüfung nötig: kein sicherheitskritischer Code; berührt nur die Versionsnummer in `package.json` und `package-lock.json`, keine Abhängigkeit geändert. Die neue Kapitelseite `/handbuch/[id]` prüft die Anmeldung wie die Startseite (`requirePrincipal`), wählt den Bereich nur aus den eigenen (RLS) und liefert nur feste Texte; die Kennung wird gegen die Liste der Kapitel geprüft (sonst 404), frühere Kennungen leiten auf einen festen Pfad innerhalb der App weiter. Die Weiterleitung alter Sprungmarken im Browser nutzt nur bekannte Kennungen.

## Nachprüfung Name der Anwendung und Anmeldeseite (0.58.0, 20.12.2026)

Berührt: `src/lib/server/marke.ts` (Name, Kurzname), neue Root-Ladefunktion `src/routes/+layout.server.ts`, neue öffentliche Route `src/routes/manifest.webmanifest` (ersetzt die feste Datei), `src/routes/(auth)/*` (Vorschau `?vorschau=1`, ohne Version, Notfall-Link bedingt), `src/routes/(app)/verwaltung/*` (Aktion `darstellung?/name`), Mail-Betreffe und Push-Titel. Unabhängiger Prüfer mit Code und laufender Instanz, ohne diese Datei.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| N1 | Version weiter aus öffentlichen Build-Dateien ermittelbar (Neuigkeiten im Client-Code) | niedrig | akzeptiert: Die Version zu verbergen ist kein Ziel (öffentliches Repo, Zugang nur über den VPN-Proxy); auf der Anmeldeseite fehlt sie aus Gründen der Bedienung |
| N2 | Audit-Eintrag zur Namensänderung ohne den Namen; ein täuschender Name wäre nicht nachvollziehbar | niedrig | behoben: Name und Kurzname in den Details (keine Personendaten); DB-Test |
| N3 | Gestapelte kombinierende Zeichen ragen über den Rand; Kurzname konnte Zeichengruppen trennen | Info | behoben: höchstens zwei je Grundzeichen, Kürzen nach Zeichengruppen; DB-Test |
| N4 | Notfall-Link nur ausgeblendet, nicht geschützt | Info | so gewollt: Ausblenden dient der Bedienung; Schutz durch Code, Mengenbremse, Protokoll |
| N5 | In der Vorschau war der Notfall-Link aktiv | Info | behoben: in der Vorschau nur Text |
| N6 | Zwischenspeicher je Prozess: Mails und Push nutzen den alten Namen bis zu 60 s | Info | akzeptiert, entspricht dem Hinweis beim Speichern |

**Ohne Fund geprüft:** Rechte und CSRF der Aktion; Validierung (Länge, Zeilenumbrüche, Richtungs-, unsichtbare und Füllzeichen, NFKC); gespeichertes XSS über Name und Kurzname in Titeln, Kopf, Anmeldeseite, Handbuch, Führung und Formular; Mail-Betreff ohne Header-Injection; Push-Titel bereinigt; Manifest (Inhaltstyp, Header, nur Name und Kurzname, manipulierte DB-Werte, nicht im Service-Worker-Speicher); öffentliche Seitendaten der Root-Ladefunktion; Vorschau nur für System-Admins, keine offene Weiterleitung über `ziel`; TOTP-Aussteller bleibt „Bestand“.

**Nicht geprüft:** Anmeldeseite mit eingerichtetem Entra (im Test nicht eingerichtet), echter Mail- und Push-Versand, Übernahme eines neuen Namens durch installierte Apps.

## Nachprüfung Rückmeldung mit Bild und technischen Angaben (0.57.0, 20.12.2026)

Berührt: `src/hooks.server.ts` (`handleError` mit Fehlernummer, `Permissions-Policy display-capture=(self)`), `src/routes/(app)/rueckmeldung/*` (multipart, Bild, technische Angaben), neue Route `src/routes/(app)/verwaltung/rueckmeldungen/bild/[id]`, `src/lib/server/db/schema.ts` und `drizzle/0031_rueckmeldung_bild.sql` (Tabelle `feedback_image`, Spalte `feedback.technik`), Worker `worker/rueckmeldung.ts`. Unabhängiger Prüfer mit Code und laufender Instanz, ohne diese Datei.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| R1 | Log der Fehlernummer übernahm mehrzeilige Meldungen: eingeschleuste Logzeilen möglich, bei Datenbankfehlern Abfrageparameter (Personen-ID, Text) im Log | mittel | behoben: `fehler-log.ts` schreibt eine Zeile ohne Steuerzeichen, nur erste Meldungszeile und echte Stapelzeilen; Datenbankfehler nur mit Code und Constraint; Unit-Test |
| R2 | Technische Angaben mit Mehrbyte-Zeichen überschritten die Bytegrenze der Datenbank: 500, Rückmeldung verloren | niedrig | behoben: Bereinigung misst Bytes und lässt älteste Fehler weg; Unit-Test |
| R3 | Aufräumen konnte ein gerade geschriebenes Bild löschen; zwei Worker konnten dasselbe Bild bearbeiten | niedrig | behoben: Schonfrist auch für fertige Bilder, Zeile wird mit bedingtem Update beansprucht (`processing`), hängende nach 10 Minuten erneut |
| R4 | Mengenbremse erst nach dem Einlesen der Anfrage; ohne `content-length` nur die allgemeine Grenze (16 MB) | Info | Mengenbremse jetzt vor dem Einlesen; Rest akzeptiert (Grenze 16 MB, Bild ≤ 10 MB geprüft) |
| R5 | Großes, stark komprimiertes PNG kostet im Worker viel Speicher | Info | akzeptiert: Pixelgrenze 50 Mio., nacheinander, Mengenbremse |
| R6 | Browserfehler können fachlichen Text enthalten | Info | akzeptiert: Person sieht die Angaben vor dem Senden und kann sie abwählen; in `datenschutz.md` |

**Ohne Fund geprüft:** Bildprüfung am Inhalt (SVG, HTML mit PNG-Signatur, Polyglott, Dekompressionsbombe, sehr schmale Bilder, EXIF/GPS entfernt); technische Angaben (unbekannte Schlüssel, `__proto__`, falsche Typen, tiefe Verschachtelung, Richtungszeichen); gespeichertes XSS in der Verwaltung und in „Angaben kopieren“; CSRF; Mengenbremse; Bildroute (nur System-Admins, Pfadtricks, Header, nur fertige Bilder); Fehlernummer ohne Interna in der Antwort; App-Rolle ohne Zugriff auf `feedback_image`; `display-capture` nur eigene Herkunft, Einbetten in fremde Seiten verboten.

**Nicht geprüft:** echter Worker-Lauf durch den Prüfer (Neu-Kodierung mit gleichen Optionen nachgestellt; DB-Test führt den Worker aus), Bildschirmaufnahme im echten Browser (E2E nutzt die Dateiwahl).

## Nachprüfung Anmeldeseite mit Branding (0.56.0, 20.12.2026)

Berührt: `src/routes/(auth)/*` (neue Layout-Ladefunktion: Texte, Logo-Maße, Version ohne Anmeldung; neue öffentliche Route `GET /anmelden/logo`), `src/routes/(app)/verwaltung/*` (Aktion `darstellung?/anmeldung`), `src/lib/server/marke.ts`, `src/hooks.server.ts` (Cache-Control). Unabhängiger Prüfer mit Diff und laufender Instanz.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| L1 | Kontakt-Mail erlaubte mailto-Parameter (`?cc=`, `&body=`, `%0A`): ein System-Admin hätte Mails umleiten oder vorbelegen können | niedrig | behoben: Lokalteil nur `[A-Za-z0-9._+-]`; DB-Test |
| L2 | Kontakt-Mail erlaubte unsichtbare, Richtungs- und Ähnlichzeichen im Lokalteil | niedrig | behoben mit L1 |
| L3 | Version auf der öffentlichen Seite | Info | akzeptiert: nur über den VPN-Proxy erreichbar; Version steht ohnehin im öffentlichen Repo |
| L4 | Keine Mengenbremse auf `darstellung?/anmeldung` und `/anmelden/logo` | Info | akzeptiert: nur System-Admins bzw. ein kleines, zwischengespeichertes Bild |
| L5 | Zwischenspeicher der Marke konnte nach dem Speichern einen gleichzeitig geladenen alten Stand für 60 s behalten | Info | behoben: Zähler je Änderung, älteres Laden schreibt nicht mehr |
| L6 | Öffentliche Anmeldeseite ohne `Cache-Control` | Info | behoben: `private, no-store` auch für öffentliche Seiten; E2E |

**Ohne Fund geprüft:** Rechte der Aktion (ohne Anmeldung 401, andere Rollen 403), CSRF (fremder, `null` oder fehlender Origin, `text/plain`, multipart; JSON 415); XSS über Überschrift, Satz und Kontakt (Server-HTML und Daten der Seite maskiert, `cleanLabel` entfernt Richtungszeichen); `javascript:` und Zeilenumbrüche im Kontakt abgelehnt; manipulierte Werte in der Datenbank (falsche Typen, Array, sehr lang) fallen auf Vorgabe bzw. Grenzen zurück; Logo-Route ohne Parameter, Pfad nur aus SHA-256, nur das neu kodierte Logo, Header `nosniff`, `sandbox`, `same-origin`; öffentliche Daten der Seite ohne Personen- oder Sitzungsbezug; `ziel` ohne offene Weiterleitung.

**Nicht geprüft:** Mail-Programme mit präparierten Links (durch L1 ausgeschlossen), Entra-Ablauf (in der Testumgebung nicht eingerichtet).

## Nachprüfung Node 26.15.1 (0.55.2, 20.12.2026)

Berührt: `Dockerfile`, `package.json`, `package-lock.json` (dazu `.github/workflows/ci.yml` und `release.yml` auf Auftrag). Anlass: öffentliche Lücke in Node.js bis 26.15.0. Basis-Image jetzt mit Version und Digest des Multi-Arch-Index festgelegt (`node:26.15.1-alpine@sha256:5f34ae84…`), `engines.node` `>=26.15.1`, CI und Release mit 26.15.1. Unabhängiger Prüfer über den Diff: nichts mit Schwere hoch oder mittel; Hinweis: `node-version` in den Workflows hebt Dependabot nicht mit an, bei künftigen Node-Patches von Hand nachziehen. CI (Build mit dem Digest, Rauchtest, Trivy, E2E) grün.

## Nachprüfung Bereichseinstellungen neu (0.55.0, 19.12.2026)

Berührt: `src/routes/(app)/bereich/*` (Einstellungen als Übersicht mit Layout-Ladefunktion und sechs neuen Unterseiten mit eigenen Aktionen), `src/lib/server/einstellungen.ts` (neu `loadUsage`, Katalog-Filter in `updateCatalogEntry`), neu `src/lib/server/einstellungen-aktionen.ts`, `src/lib/bereichswechsel.ts`. Unabhängiger Prüfer mit Diff und laufender Instanz (auch schreibende Angriffe).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| N1 | Ändern über die Seiten „Prüfstatus“ und „Orte“ traf Einträge jedes Katalogs des Bereichs (auch Schlagworte, an deren Regeln vorbei); bestand schon bei der alten Aktion `katalog_aendern` | niedrig | behoben: `updateCatalogEntry` filtert auf den Katalog der Seite; DB-Test |
| N2 | Zwei gleiche Werte im Werte-Editor brachen die Seite ab (Vorschau mit doppelten Schlüsseln) | Info | behoben: Doppelte am Feld markiert („Gibt es schon.“), nicht weitergegeben; E2E-Test |
| N3 | Unterseiten prüften die Rolle nur über die Layout-Ladefunktion | Info | behoben: jede Seite prüft zusätzlich selbst (`nurVerwaltung`) |
| N4 | Absender der Belege ohne Audit-Eintrag (alt) | Info | behoben in 0.55.1: `area.sender` mit Zahl der Zeilen, ohne Text; DB-Test |

**Ohne Fund geprüft:** Lesen und alle Aktionen je Person und Bereich (Verwaltung 200, andere Rollen 403, fremder oder unbekannter Bereich 404, ohne Anmeldung 401), fremde Aktionsnamen 404, Übersicht ohne Aktionen; Ids aus anderen Bereichen in allen Aktionen; CSRF (fremder, `null` oder fehlender Origin, `text/plain`, `multipart`); XSS über Namen, Werte, Farben und Absender in allen Unterseiten, Werte-Editor und Vorschau; Farbwerte nur über `hexOderNull`; `loadUsage` nur parametrisiert, unter RLS, nur Zahlen; Auswahl über `?art=` usw. nur gegen Ids der Liste, keine Weiterleitung; `wechselZiel` nur feste Unterseiten.

**Nicht geprüft:** Absender im PDF mit präparierten Werten, Werkstatt mit gültiger Adresse (keine Mail in der Testumgebung).

**Hinweis Testumgebung:** DB-Tests (Vitest) setzen das Passwort der Rolle `bestand_app` im gemeinsamen Test-Cluster; nicht parallel zur E2E-Instanz laufen lassen.

## Nachprüfung Detailseite Teil (0.54.0, 19.12.2026)

Berührt: `src/routes/(app)/bereich/*` (nur `teile/[id]/+page.svelte`: neue Gliederung, Links zu Träger, Fach und `?tag=`, Sprünge zu Formularfeldern, Fotogalerie). Ladefunktion und Aktionen unverändert. Unabhängiger Prüfer mit Diff und laufender Instanz, präparierte Inhalte vorübergehend in der Testdatenbank.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| D1 | Das große Foto lädt die Größe „gross“ statt „klein“ (mehr Daten am Handy) | Info | akzeptiert: „klein“ ist eine 160-px-Vorschau; Auslieferung weiter nur nach Anmeldung und Rechteprüfung |
| D2 | Farbwert eines Merkmals ohne erneute Prüfung als Stil gesetzt (nur von der Bereichsverwaltung schreibbar, alt) | Info | behoben: `hexOderNull` auch bei der Anzeige |

**Ohne Fund geprüft:** XSS über Notiz, Titel, Schlagwort-, Gruppen-, Merkmals-, Fach- und Trägernamen (Server-HTML und nach Hydration, keine HTML-Darstellung); Links nur über `resolve()` mit dem Kurznamen der Route, Ids anderer Bereiche durch Fremdschlüssel ausgeschlossen, `?tag=` fremd oder ungültig ohne Treffer und ohne Weiterleitung; Rollen: Lesen und Transport ohne „Ändern“, Etikett und Foto-Aktionen, fremder Bereich 404; „Foto entfernen“ trägt die Id des gezeigten Fotos; keine neuen Personendaten.

**Nicht geprüft:** echte Bilddateien und Aktionen per POST durch den Prüfer (Aktionen unverändert, E2E vorhanden).

## Nachprüfung Schlagwort-Gruppen und Vorschläge (0.53.0, 19.12.2026)

Berührt: `src/routes/(app)/bereich/*` (neue Seite `einstellungen/schlagworte` mit sieben Aktionen, neuer Endpunkt `POST schlagworte`, Filter `tag` mehrfach in Liste und Export), `src/lib/server/einstellungen.ts`, `src/lib/server/db/*` und `drizzle/*` (Tabelle `tag_group` mit RLS, Spalten `group_id`, `proposed`, `proposed_by`, neue Einfüge-Regel für `catalog_entry`), neu `src/lib/server/schlagworte.ts`. Unabhängiger Prüfer mit Diff und laufender Instanz (auch schreibende Angriffe).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| S1 | „Bearbeiten“ konnte mit Vorschlägen (20 je Stunde) den Katalog auf Dauer füllen: die Grenze von 500 zählte auch ausgeblendete und zusammengeführte Schlagworte, die nie gelöscht werden | niedrig | behoben: nur angebotene zählen; höchstens 50 offene Vorschläge je Bereich; DB-Test |
| S2 | Grenze von 30 Gruppen (und 500 Schlagworten) mit parallelen Anfragen überschreitbar (Zählen und Einfügen ohne Sperre) | niedrig | behoben: `pg_advisory_xact_lock` je Bereich; DB-Test mit 40 parallelen Anfragen |
| S3 | Zusammenführen schreibt keinen Eintrag in den Verlauf der Teile, das Audit-Log nur die Zahl | Info | Audit-Log enthält jetzt die Ids der Teile (bis 500); Verlauf je Teil bewusst nicht (Massenänderung der Bereichsverwaltung) |
| S4 | `gruppe_schieben` ohne Audit-Eintrag | Info | behoben: `settings.tag_group_moved` |
| S5 | Grenze der Vorschläge antwortet mit 400 statt 429 und liegt im Speicher des Prozesses | Info | akzeptiert: wie die übrigen Grenzen der App (ein Prozess); Meldung in der Oberfläche |
| S6 | „Bearbeiten“ erfährt über den Endpunkt, ob es ein ausgeblendetes Schlagwort mit einem Namen gibt | Info | akzeptiert: nur eigener Bereich, Namen sind für alle im Bereich sichtbar gewesen, begrenzt auf 20 je Stunde |
| S7 | Zu lange Namen werden gekürzt statt abgelehnt | Info | akzeptiert: wie bei allen Katalogen (`cleanLabel`) |
| S8 | `proposed_by` ist im Bereich lesbar (nur die Id, die App gibt sie nicht aus) | Info | akzeptiert |
| S9 | `sort` bei Vorschlägen in der Datenbank frei wählbar (über HTTP nicht erreichbar) | Info | akzeptiert |
| S10 | Rechte-Tabelle ohne die neuen Routen | Info | behoben (Spec Kap. 3) |

**Ohne Fund geprüft:** Rollen auf Seite, Aktionen und Endpunkt (Lesen, Transport, Werkstatt 403; fremder Bereich 404); Ids aus dem anderen Bereich in jeder Aktion (Gruppe, Schlagwort, Ziel des Zusammenführens) – abgewiesen, Datenbank unverändert; RLS als `bestand_app`: Vorschlag nur als eigener, ohne Gruppe, nur Schlagwort, aktiv; keine Gruppen für „Bearbeiten“, `group_id` nicht änderbar; zusammengesetzter Fremdschlüssel verhindert Gruppen aus anderem Bereich; CSRF (fremder Origin, `sec-fetch-site: cross-site`, ohne Origin) 403; XSS über Gruppen- und Schlagwortnamen in Optionen, Chips, Überschriften, `aria-label`, Rückfrage und Live-Region – überall Text; Steuer-, Bidi- und Nullbreite-Zeichen entfernt; Injection im `tag`-Filter (nur UUID, höchstens 5, parametrisiert, fremde Ids ohne Treffer); Formeln im Export entschärft; Audit für alle Aktionen; keine Personennamen in Vorschlägen.

**Nicht geprüft:** Klickpfade im echten Browser durch den Prüfer (dafür E2E auf allen Geräteprofilen), Benachrichtigungen und Notfall-Export mit Gruppen.

## Nachprüfung Teil erfassen (0.52.0, 19.12.2026)

Berührt: `src/routes/(app)/bereich/*` (`teile/neu`: Vorbelegung aus der Adresse `art`, `ort`, `tag`, `erfasst`, Weiterleitung nach „Erfassen und nächstes“), `src/lib/server/teile.ts` (Verwendung je Schlagwort im Formularkontext, Roh-SQL), `src/lib/server/teile-form.ts`, neue Bausteine `SchlagwortWahl`, `ChipWahl`, `ScanKnopf`. Unabhängiger Prüfer mit Diff und laufender Instanz (nur lesende Anfragen).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| F1 | Doppelte Schlagwort-Ids in der Adresse (bzw. im zurückgegebenen Formular) brachen die Anzeige im Browser (doppelte Schlüssel), über einen präparierten Link nur für die öffnende Person | niedrig | behoben: doppelte entfernt (Laden, `formEcho`, Baustein, Vorschau); Unit- und E2E-Test |
| F2 | „Zuletzt“-Orte aus dem Browser-Speicher ohne Entfernen doppelter (nur bei manipuliertem Speicher) | Info | behoben |
| F3 | `erfasst` aus der Adresse erlaubte kurzen Text statt einer Kennung in der Meldung (nur Text, kein XSS) | Info | behoben: nur Buchstaben, Ziffern, Bindestrich; E2E-Test |

**Ohne Fund geprüft:** `ort` aus der Adresse kodiert ausgegeben (kein `{@html}`), bereinigt und beim Speichern erneut geprüft; Weiterleitung aus `resolve()` mit geprüftem Kurznamen und `URLSearchParams` (keine offene Weiterleitung); vorbelegte Schlagworte nur aus dem eigenen Bereich, `createItem` prüft weiter; Zählung parametrisiert, in `scoped()` (RLS) und mit `area_id`, ohne Personenbezug; Rechte auf `teile/neu` unverändert (lesen/transport 403, fremd 404); Kamera-Code auf die Feldlänge gekürzt, nur als Wert gesetzt; Foto-Vorschau nur als lokale `blob:`-Adresse, wird freigegeben.

**Nicht geprüft:** CSRF mit fremdem Origin praktisch (Aktion und Schutz unverändert), Absenden live (nur lesend), Abhängigkeiten (keine neuen).

## Nachprüfung Kopf und Bereichswechsel (0.51.0, 19.12.2026)

Berührt: `src/routes/(app)/+layout.server.ts` (je sichtbarem Bereich die eigenen Rollen), dazu `src/lib/bereichswechsel.ts` und der Kopf in `src/routes/(app)/+layout.svelte`. Unabhängiger Prüfer mit Diff und laufender Instanz (nur lesende Anfragen).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| K1 | Aktueller Bereich über Präfix erkannt: bei Kurznamen wie `bereich-a` und `bereich-a-2` falsche Anzeige (Name, Rolle, Handbuch-Link); keine Rechtewirkung, der Server prüft jede Seite | Info | behoben: genauer Vergleich (`/bereich/<slug>` oder `/bereich/<slug>/…`) |
| K2 | Kurzname nur in der App geprüft, in der Datenbank ohne CHECK; Ausgabe in Adressen unkodiert | Info | Ausgabe in `wechselZiel` kodiert; CHECK in der Datenbank offen (eigene Migration) |

**Ohne Fund geprüft:** Rollen nur der eigenen Person aus `principal.roles`, Bereiche über RLS (System-Admin ohne Rolle: keine); `wechselZiel` beidseitig verankert, Listen nur `[a-z]+` über `Object.hasOwn` (`__proto__`, `constructor`, Kodierungen, `//`, `..` fallen auf die Startseite), Ergebnis beginnt immer mit `/bereich/<slug>`, kein Abfrageteil – keine offene Weiterleitung; Zugriff über erzeugte Links prüft der Server weiter (fremd 404, Rolle 403, live geprüft); Handbuch nimmt `?bereich=` nur aus den eigenen Bereichen; Namen und Initialen als Text, kein `{@html}`; Kennfarbe nur als geprüfter Hex-Wert in `style:` (Speichern, Datenbank-CHECK, Anzeige erneut), Schrift auf der Kachel mit 4,5 : 1.

**Nicht geprüft:** präparierte Namen live (nur lesend), CSP-Header dieses Builds, Notfallzugang.

## Nachprüfung Listen-Muster für weitere Listen (0.50.0, 19.12.2026)

Berührt: `src/routes/(app)/bereich/*` (Seiten `traeger`, `mengen`, `aenderungen`, `merklisten`, `lager`, Export `export/[liste]`), `src/routes/(app)/projekte/*`, `src/lib/server/lager.ts` (`carrierFilterFromParams`, `carrierWhere`, `countCarriers`, Teile-Zahl und Transport je Träger), `src/lib/server/export/listen.ts`, `src/lib/server/aenderungen.ts` (Statusfilter, „nur meine“, `countRepairs`), `src/lib/server/terminplan/projekte.ts` (`countProjects`, Unterabfrage korrigiert), `src/lib/server/mengen.ts`. Aktionen unverändert. Unabhängiger Prüfer mit Diff und laufender Instanz (nur lesende Anfragen).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| S1 | Freitext-Filter `ort` (Träger-Liste und Export) nicht wie gespeicherte Orte bereinigt | niedrig | behoben: `cleanLabel` (80 Zeichen); DB-Test und E2E |
| S2 | Über einen Link ließ sich beliebiger Text (auch Richtungszeichen) in den Chip „Außerhalb an: …“ und ins Protokoll des Exports schreiben (kodiert, kein XSS) | Info | behoben mit S1 |
| S3 | `wo` ungeprüft an die Seite zurückgegeben (nur kosmetisch, der Server wertet ihn neu aus) | Info | behoben: abgeleiteter, gültiger Wert |
| S4 | Fehlende Tests | niedrig | ergänzt: Transport-Nummer je Träger (nur offene, fremder Bereich), Ort mit Steuerzeichen, Export „außerhalb“ und „bereit“ getrennt; Zahlen je Zustand, Status und „nur meine“, Projekte |

**Ohne Fund geprüft:**
- **Bereichstrennung:** alle neuen Zähl- und Listenfunktionen in `scoped()` (RLS) und zusätzlich mit `area_id`; die Unterabfragen auf `item`, `transport`, `transport_line`, `stock_level`, `location`, `schedule_event` unterliegen ebenfalls RLS. Fremde Bereiche zählen 0 (DB-Tests), live fremder Bereich bzw. ohne Rolle 404.
- **Eingaben:** `q` der Träger getrimmt, 40 Zeichen, Zeichenliste (`validLookup`), Export 400; `q` der Mengenartikel und Projekte mit maskierten LIKE-Zeichen; `typ` nur UUID; `status` über feste Liste mit Standard; `unter`, `beendet`, `meine`, `ohneort` nur `=== '1'`. Alle Werte als Parameter, ausdrückliche Tabellennamen nur als feste Texte im Code.
- **Weiterleitungen:** erzeugte Links aus `resolve()` und `URLSearchParams`, nur der Abfrageteil ist steuerbar.
- **Ausgabe:** kein `{@html}`; Anfang der Beschreibung eines Änderungsscheins als Text (80 Zeichen).
- **Personendaten:** „nur meine“ und die Zahlen nur zur eigenen Person, je Zeile nur „von dir“; keine Namen anderer neu. Merklisten zeigen zusätzlich die letzte Änderung (Sichtbarkeit wie bisher).
- **Export:** gleiche Rechte und gleiche Filterfunktion wie die Liste; Herkunftsprüfung, Begrenzung und Protokoll (nur gesetzte Filter) unverändert.

**Behoben ohne Sicherheitsbezug:** In der Projektliste verglich eine Unterabfrage mit der falschen Spalte (nächster Termin immer leer); die übrigen Unterabfragen wurden auf dasselbe Muster geprüft (docs/entscheidungen.md).

**Nicht geprüft:** Last und Laufzeit der Unterabfragen bei vielen Zeilen (Listen auf 500 bzw. 300 begrenzt, Zahlen ohne Grenze), Safari, Screenreader; RLS-Richtlinien von `location`, `stock_level` und `project` nur auf Vorhandensein (unverändert seit früheren Nachprüfungen).

## Nachprüfung Listen-Muster und Lese-Richtlinien (0.49.0, 19.12.2026)

Berührt: Migration `drizzle/0029_rls_lesen_einmal.sql` (neue Funktion `bestand_read_areas()`, 22 Lese-Richtlinien umgestellt), `src/lib/server/db/schema.ts` (Kommentar), `src/routes/(app)/bereich/*/teile` (Liste, Load), `src/lib/server/teile.ts` (Zahlen, Sortierung, Zustandsfilter, auch im Export). Unabhängiger Prüfer nur mit dem Diff, reine Code-Prüfung; Leistung selbst gemessen (20 000 Teile: Liste 1,1 s → 0,15 s).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| R1 | Suchfeld: Wert vom Server (gekürzt) überschrieb beim Tippen mit Pause das Feld, ein Leerzeichen ging verloren | mittel | behoben: eigener Stand, nur ohne Fokus abgeglichen; E2E mit Pause |
| R2 | Seltene Filter ohne JavaScript nicht erreichbar | niedrig | behoben: nur mit JavaScript im Blatt |
| R3 | „Suche bleibt am Handy oben“ wirkte nicht (sticky im zu kleinen Elternelement) | niedrig | Regel gestrichen (design.md 20.7) |
| R4 | „Reparatur nötig“ in derselben Navigation wie der Status: zwei „aktuelle“ Einträge | niedrig | behoben: eigene Gruppe „Zustand“ |
| R5 | Kennungs-Links in der Tabelle klein neben dem gestreckten Zeilenlink | niedrig | behoben: mindestens 28 px hoch; Abweichung von `--ziel` begründet (Kennung im Text, WCAG 2.5.8 erfüllt) |
| R6 | Am Handy kein Link im Ort (ganze Karte ist der Link) | Info | bewusst; in Spec und design.md genannt |
| R7 | Klick auf einen Chip während der Tipp-Pause konnte vom verzögerten Absenden überschrieben werden | Info | behoben: Klick auf einen Link löscht die Pause |
| R8 | Kopfzahl folgte den Filtern, las sich wie Bereichszahl | Info | behoben: Kopf ohne Zahl |
| R9 | Export ohne die gewählte Sortierung | Info | bewusst: CSV nach Kennung (Spec) |
| R10 | Kommentar im Schema empfahl noch `bestand_may_read` je Zeile | Info | behoben |
| R11 | Fehlende Tests | niedrig | ergänzt: Einheitentest `mitParametern`; RLS (Gleichwertigkeit je Person und Bereich, genau 22 Richtlinien, keine alte übrig, INSERT/UPDATE mit RETURNING, Rolle entzogen, ohne Person); DB (Zahlen, Reparatur, Sortierung, IDs, fremder Bereich, Parameter); E2E (Chips, Zustand, Sortierung, Filter entfernen, Tippen mit Pause, Escape im Menü, Export mit Zustand) |

**Ohne Fund geprüft (Lese-Richtlinien):** gleichwertig zu `bestand_may_read(area_id)` in allen Fällen: keine oder leere Person (leeres Array), NULL in `area_id`, inaktive Person oder inaktiver Bereich, keine Rolle (gleiche Joins wie `bestand_area_roles`). Funktion `SECURITY DEFINER` mit festem `search_path`, nur für `bestand_app` ausführbar, gibt nur die eigenen Bereiche preis. Der InitPlan wird je Ausführung neu berechnet, kein Zwischenspeicher über Anweisungen oder Transaktionen. `ALTER POLICY … USING` behält `FOR SELECT TO bestand_app`. Richtlinien mit Zusatzbedingungen (`area`, Merklisten) und alle Schreib-Richtlinien unverändert.

**Ohne Fund geprüft (Liste):** `sort`, `status`, `zustand` und `n` über feste Listen bzw. Grenzen, alle Werte als Parameter. Zählabfragen und neuer Ort-Join unter RLS. Keine offene Weiterleitung (nur der Pfad der Seite bzw. `resolve()`), kein `{@html}`.

**Nicht geprüft:** Lasttest mit vielen gleichzeitigen Nutzern (je Aufruf drei Abfragen, Suche beim Tippen gebremst auf 350 ms Pause), Safari, Screenreader.

## Liste der sicherheitskritischen Pfade ergänzt (18.12.2026)

Auf Auftrag der Person: `src/routes/(app)/marke/*` (Auslieferung des Logos) und `src/lib/server/marke.ts` (Upload, Stand des Logos) stehen jetzt in `.github/sicherheitskritisch.txt`, wie in der Nachprüfung 0.47.0 als L5 offen vermerkt. L5 ist damit erledigt. Kein Code geändert; im selben PR wartet ein Browser-Test auf die Rückmeldung zwischen zwei Scans.

## Nachprüfung Transporte überarbeitet (0.48.0, 18.12.2026)

Berührt: Seiten `transporte`, `transporte/neu`, `transporte/[id]` und neuer JSON-Endpunkt `transporte/kennung` unter `src/routes/(app)/bereich/*`, `src/lib/server/transporte.ts` (`lookupCode`, `countTransports`, `waitingForMe`, Statusfilter, zuletzt gewählte Orte), `src/lib/vorLaden.ts`, `src/app.css`. Aktionen und ihre Prüfungen unverändert. Unabhängiger Prüfer nur mit dem Diff, reine Code-Prüfung.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| T1 | Liste der Posten nach Kennung geschlüsselt: dieselbe Kennung in anderer Schreibweise (nach der Prüfung, aus dem Textfeld vor dem Laden oder aus `?k=`) ergab doppelte Schlüssel, das Formular reagierte nicht mehr | mittel | behoben: laufende Nummer als Schlüssel, Doppelte über den Suchschlüssel erkannt (beim Start, beim Hinzufügen, nach der Prüfung zusammengeführt); E2E |
| T2 | Getippte, nicht übernommene Kennung ging beim Anfragen still verloren | mittel | behoben: wird vor dem Senden übernommen; E2E |
| T3 | Zeit in „steht auch in …“ als Text im Format der Datenbank (nicht in jedem Browser lesbar) | mittel | behoben: ISO-Zeit aus der Abfrage; DB-Test |
| T4 | Leiste unten (unter 1024 px) konnte fokussierte Felder verdecken (WCAG 2.4.11) | mittel | behoben: `scroll-padding-bottom` in Höhe der Leiste |
| T5 | Radios „Fester Termin | Zeitraum“ ohne gemeinsamen Namen | niedrig | behoben |
| T6 | Rückmeldung beim Scannen nur einmal angesagt und nicht sichtbar | niedrig | behoben: wird je Eingabe neu gesetzt und ist sichtbar |
| T7 | Antwortformular begann bei offenem Vorschlag mit einer nicht erlaubten Antwort | niedrig | behoben: erste erlaubte Antwort |
| T8 | Nur noch der Titel einer Zeile war klickbar | niedrig | behoben: ganze Zeile öffnet den Transport, Kennungen bleiben eigene Links |
| T9 | `aria-current="date"` für den gewählten statt den heutigen Tag | Info | behoben: `true` |
| T10 | Verlassen-Schutz zählt jetzt auch Werte, die der Browser beim ersten Laden selbst einsetzt | Info | bewusst: einheitlich mit Feldern ohne Bindung |
| T11 | Fehlende Tests | Info | ergänzt: DB-Tests für Filter, Zahlen, „Wartet auf dich“, Kennung prüfen (fremder Bereich, Injection-Text), zuletzt gewählte Orte; E2E für Werkstatt 403, „Nur lesen“ ohne „Wartet auf dich“ |

**Ohne Fund geprüft:**
- **Endpunkt `kennung`:** ohne Anmeldung 401; nur Bearbeiten und Bereichsverwaltung über `areaFor`; fremder Bereich oder Bereich ohne Transporte 404. Eingabe getrimmt, höchstens 40 Zeichen, Zeichenliste über `validLookup`; 300 Prüfungen je Person in 10 Minuten; `no-store`.
- **Antwort:** ohne Personen; Art, Typ, Ort, Hinweis und weitere offene Transporte (Nummer, Termin) darf die Rolle ohnehin sehen.
- **Datenbank und SQL:** alle neuen Abfragen in `scoped()` (RLS), zusätzlich mit `area_id` als Parameter. `sql.raw` nur mit einem von zwei festen Spaltennamen.
- **„Wartet auf dich“ und Zahlen:** nur Nummer, Termin, Ziel und Zahl der Posten. „Nur lesen“ bekommt nichts, Namen bleiben ausgeblendet.
- **Eingaben aus der Adresse:** Filter über eine feste Liste, Tag gegen die Tage der Woche geprüft. Filteradressen nur aus `resolve()` mit festen Schlüsseln, keine offene Weiterleitung.
- **Ausgabe:** kein `{@html}`. Die endgültige Prüfung der Kennungen bleibt beim Anlegen auf dem Server.

**Nicht geprüft:** Safari/WebKit (die E2E-Profile laufen mit Chromium), Screenreader, echte Handscanner. Anfrage ganz ohne JavaScript nur am Code; das Textfeld bleibt.

## Nachprüfung eigenes Logo (0.47.0, 18.12.2026)

Berührt: Aktionen `verwaltung/darstellung?/logo` und `?/logo_entfernen`, neue Route `src/routes/(app)/marke/[sha]` (Auslieferung), `(app)/+layout.server.ts` (Logo im Kopf), `src/lib/server/marke.ts` (Upload, Stand), `worker/marke.ts` (Neukodieren, Aufräumen), `worker/aufgaben.ts`. Unabhängiger Prüfer nur mit dem Diff, reine Code-Prüfung; danach Angriffstests ergänzt.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| L1 | Fertiges Logo bis zu 60 s nicht ausgeliefert (Route las den Zwischenspeicher des Prozesses, der Worker setzt den Stand in einem anderen) | niedrig | behoben: Auslieferung liest den Stand direkt; während ein Logo wartet, nur 3 s zwischengespeichert |
| L2 | Nächtliches Aufräumen konnte zwischen Schreiben der Datei und „fertig“ die neue Datei löschen | niedrig | behoben: Aufbereiten und Aufräumen laufen nacheinander (gemeinsame Sperre im Worker) |
| L3 | Anfrage wurde bis 16 MB eingelesen, bevor die 2-MB-Grenze griff; abgelehnte Versuche zählten nicht | niedrig | behoben: `content-length` vor dem Einlesen geprüft (413), jeder Versuch zählt (10 in 10 Minuten) |
| L4 | Angabe „eine Stunde“ im Cache-Header wirkungslos (Hook setzt `no-store`) | Info | behoben: `private, no-store` |
| L5 | Neue Pfade `(app)/marke/*` und `src/lib/server/marke.ts` nicht in `.github/sicherheitskritisch.txt` | Info | behoben (auf Auftrag, 18.12.2026) |
| L6 | Scheitert die Aufbereitung eines neuen Logos, war auch das alte weg | Info | behoben: das geltende Logo bleibt bis zum Erfolg (`vorher`), Aufräumen behält es |
| L7 | Seite fragte bei stehendem Worker unbegrenzt alle 3 s nach | Info | behoben: höchstens zwei Minuten, dann Hinweis |
| L8 | Angriffstests fehlten | niedrig | behoben: DB-Tests (Header und 404 der Auslieferung, Anmeldung, Pfad, GIF, Dekompressionsbombe über 25 MP, Animation nur erstes Bild, Rate-Limit, Metadaten, Wettlauf, altes Logo bleibt), E2E (Nicht-Admin 403, fremde Herkunft 403, SVG 400, über 2 MB 413, fremder SHA 404, ohne Anmeldung) |

**Ohne Fund geprüft:** Rechte vor dem Einlesen (`requireSystemAdmin`), Herkunftsprüfung der Formulare, Typ am Inhalt (nur JPEG, PNG, WebP; SVG und HTML abgelehnt), ausgeliefert wird nur die von sharp neu kodierte Fassung (Polyglots neutralisiert), `limitInputPixels`, `failOn: 'error'`, `pages: 1`, Metadaten entfernt; Pfad nur aus dem SHA-256 der Datenbank (`^[0-9a-f]{64}$`, ID als UUID), Dateirechte 0700/0600; gespeicherter Stand streng gelesen, manipulierte Werte ergeben „kein Logo“; Datenbank nicht erreichbar: Bildmarke statt Fehler; Protokoll nur mit ID, Größe und Typ; Service Worker cacht `/marke` nicht.

**Nicht geprüft:** Verhalten der eingesetzten libvips-Version bei gezielt bösartigen Dateien (nur über die Einstellungen beurteilt), mehrere Worker-Replikas (die Sperre gilt je Prozess; der Betrieb sieht einen Worker vor), echte Geräte, Screenreader. Anfragen ohne `content-length` (chunked) liest der Server bis `BODY_SIZE_LIMIT` ein; nur System-Admins.

## Nachprüfung Branding (0.46.0, 18.12.2026)

Berührt: neue Seite `verwaltung/darstellung` und Aktion `einstellungen?/kennfarbe` unter `src/routes/(app)/*`, `src/hooks.server.ts` (Stylesheet in jede HTML-Seite), `src/lib/server/marke.ts`, `src/lib/server/areas.ts` (Kennfarbe beim Bereich), Migration `0028_kennfarbe` (Spalte mit Prüfung, Recht nur auf diese Spalte). Unabhängiger Prüfer nur mit dem Diff, reine Code-Prüfung; Kontraste über ein Farbraster nachgerechnet.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| M1 | Dunkle Akzentvariante nur gegen Karte und Seite geprüft; auf Auswahlfläche, Kopfzeile und Zebrazeilen bis 3,6 : 1 | mittel | behoben: Prüfung gegen alle Flächen mit Akzent-Text, Auswahlfläche aus dem Akzent abgeleitet; Rastertest mit 216 Farben |
| M2 | Ohne Datenbank scheiterte jede Seite (auch die Anmeldung); Abfrage auch für Nicht-HTML | niedrig | behoben: nur beim Ausliefern von HTML, Fehler ergeben das neutrale Blau, 10 s nicht erneut fragen, eine Abfrage für gleichzeitige Anfragen |
| M3 | Zwischenspeicher je Prozess: andere Instanzen bis zu einer Minute mit alter Farbe | niedrig | bewusst: unkritisch (nur geprüfte Werte); in der Spec vermerkt |
| M4 | Fehler des Servers nicht am Farbfeld | niedrig | behoben: Fehler im Baustein, in `aria-describedby` |
| M5 | Live-Region sagte bei jedem Tastendruck an | niedrig | behoben: Hinweis auf ungültige Eingabe erst nach Verlassen, `aria-atomic` |
| M6 | Tests für Datenbank-Prüfung, RLS, Protokoll und manipulierte Werte fehlten | niedrig | behoben: `marke.db.test.ts` |
| M7 | Rechte-Tabelle ohne `kennfarbe` | Info | behoben |
| M8 | Altes Blau in Browserleiste, Manifest und Offline-Seite | Info | behoben |
| M9 | Akzent hängt an `'unsafe-inline'` in `style-src` | Info | in `entscheidungen.md` vermerkt |

**Ohne Fund geprüft:** keine CSS- oder HTML-Injektion – Eingaben nur `^#[0-9a-f]{6}$` (Formular, Server, Datenbank-Prüfung), Stylesheet nur aus abgeleiteten Hex-Werten, Wert aus der Datenbank erneut geprüft; `style:`-Werte im Layout nur aus `kennfarbeAus()`. Rechte: „Darstellung“ nur System-Admins (Seite und Aktion), Kennfarbe nur Bereichsverwaltung (RLS, `GRANT UPDATE (color)`), fremder Bereich 404; Nicht-Mitglieder sehen weder Bereich noch Farbe. Herkunftsprüfung der Formulare wie bisher. Beide Änderungen im Protokoll mit Person und neuem Wert. Bildmarke `aria-hidden`, Kennpunkt und Streifen nur Kennzeichen neben dem Namen.

**Nicht geprüft:** echte Geräte, Forced-Colors-Modus, Lighthouse, Maskierbarkeit der Symbole auf Geräten.

## Nachprüfung Auslastung im Lager (0.45.0, 18.12.2026)

Berührt: Seite `auslastung` (jetzt nur Weiterleitung) und Lager-Übersicht unter `src/routes/(app)/bereich/*`, Menü im Layout. Die Daten kommen aus den schon geprüften Funktionen `carrierStats` und `listStorage`. Unabhängiger Prüfer gemeinsam mit 0.42.0–0.44.0, reine Code-Prüfung.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| U1 | Weiterleitung ohne `resolve()` (falsch bei gesetztem Basispfad) | niedrig | bewusst: `resolve()` liefert auf dem Server einen relativen Pfad; wie alle übrigen Weiterleitungen fester Pfad, ein Basispfad wird nicht unterstützt (Betrieb hinter eigenem Hostnamen) |
| U2 | Handbuch nannte die Tabelle auch für Bereiche ohne Träger | niedrig | behoben: nur mit Profil „Träger“ |
| U3 | Fehlender Test, dass ein fremder Bereich 404 statt Weiterleitung bekommt | niedrig | behoben: E2E |
| U4 | Erste Spalte der Typen-Tabelle kein Zeilenkopf; Tabelle am Handy nicht per Tastatur scrollbar (axe) | niedrig | behoben: `th scope="row"`, Bereich mit `tabindex` |
| U5 | Summen „belegt durch Träger / für lose Teile / gesperrt / überbelegt“ und Belegung je Ebene entfallen als eigene Seite | Info | mit der Person abgestimmt: freie Plätze je Lagerort und Belegung je Ebene zeigen Lager-Übersicht und Regalansicht |

**Ohne Fund geprüft:** Ziel der 308-Weiterleitung aus dem Bereich der Datenbank, nicht aus der Anfrage (keine offene Weiterleitung); `areaFor` und Profilprüfung vor der Weiterleitung (ohne Rolle bzw. ohne Profil „Träger“ 404); keine neuen Abfragen; Lesen genügt wie bisher.

**Nicht geprüft:** echte Geräte, Screenreader.

## Nachprüfung Detailseiten Fach, Träger, Mengenartikel (0.44.0, 18.12.2026)

Berührt: `src/lib/server/lager.ts` (neu `itemsInSlot`; `getCarrier` liefert Lagerort und „Darauf“, Bewegungen mit Träger bzw. Zielfach), Seiten `lager/fach/[id]`, `traeger/[id]`, `mengen/[id]` unter `src/routes/(app)/bereich/*`, Baustein `Verlauf.svelte`. Aktionen und Feldnamen unverändert. Unabhängiger Prüfer gemeinsam mit 0.42.0–0.45.0, reine Code-Prüfung.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| D1 | Nachweis und Angriffstests fehlten | mittel | behoben: dieser Abschnitt; DB-Tests `itemsInSlot` und `getCarrier` (fremder Bereich, Ausgesonderte, kaputte Kennung) |
| D2 | Sichtbare Beschriftungen entfallen (Einlagern im Fach, „Wohin“, Hilfetext „Fach für Mengenartikel“) | mittel | behoben: Beschriftungen sichtbar, Hilfetext mit `aria-describedby` wieder da |
| D3 | Lose Teile als Titel statt Kennung, lange Titel konnten bei 360 px überlaufen | niedrig | behoben: Kennung als Pille, Titel als Tooltip und im Namen |
| D4 | „Alle N anzeigen“ behauptete Vollständigkeit, obwohl der Server nur die letzten 30 bzw. 50 lädt | niedrig | behoben: „Letzte N anzeigen“ und Hinweis auf ältere Einträge |
| D5 | „Eingelagert am“ über Kennung bzw. Fachname zugeordnet | niedrig | behoben: über Träger-Id und Zielfach |
| D6 | Liste der losen Teile lud ein Element zu viel | Info | behoben |
| D7 | Einlagern-Feld auf der Fachseite 44 px statt 56 px wie auf Scan-Seiten | Info | bewusst: Detailseite, keine Scan-Seite; Scannen bleibt über „Scannen“ |

**Ohne Fund geprüft:** neue Abfragen in `scoped()` mit RLS, Bereichsfilter und ohne Ausgesonderte; Personennamen im Verlauf wie zuvor, keine neuen Personendaten; kein `{@html}`; Aktionen `auslagern`, `einlagern`, `bereit`, `buchen`, `bearbeiten`, `umbenennen` und ihre Feldnamen unverändert, Rückfrage „überbelegt“ erhalten; Sprungmarken `#im-fach`, `#einlagern`, `#etikett`, `#bearbeiten`; Überschriften h1 → h2; axe in allen Profilen, hell und dunkel.

**Nicht geprüft:** echte Geräte, Screenreader; „Alle N anzeigen“ im Browser nur mit wenigen Einträgen.

## Nachprüfung Regalansicht am Handy (0.43.0, 18.12.2026)

Berührt: Seite `lager/[id]` unter `src/routes/(app)/bereich/*` (nur Darstellung am Handy: Kopf, Filter, Lupe, Farben, Blatt) und `Symbol.svelte`. Keine Abfragen, keine Aktionen, keine Rechte. Unabhängiger Prüfer gemeinsam mit 0.42.0–0.45.0, reine Code-Prüfung; dazu axe in allen Profilen.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| H1 | Lupe schloss die Suche nicht, solange Text im Feld stand | niedrig | behoben: Zuklappen leert die Suche |
| H2 | Filter „Lose …“ konnte am Handy unsichtbar aktiv bleiben (Drehen, geteilter Bildschirm) | niedrig | behoben: unter 700 px zurück auf „Alle“ |
| H3 | Bei offener Suche schrumpften die Filterknöpfe auf etwa 16 px (axe: Zielgröße) | mittel | behoben: Filter füllen eine eigene Zeile neben der Lupe; E2E |
| H4 | Ort, Reihen und Ebenen fehlen am Handy im Kopf; Striche je Fach bei vielen Fächern sehr schmal | Info | bewusst: nach Entwurf, Striche sind nur zusätzliche Information |

**Ohne Fund geprüft:** Namen von Lupe („… suchen“, `aria-expanded`, `aria-controls`) und Schließen („Auswahl schließen“, 44 px); Symbole `aria-hidden`; Fokus ins Suchfeld beim Öffnen; keine neuen Ausgaben von Nutzertext.

**Nicht geprüft:** echte Geräte, Screenreader.

## Nachprüfung Gliederung und Links (0.42.0, 18.12.2026)

Berührt: nur Gestaltung – `src/app.css` (Tokens, Karten, Linkstil, Bausteine) und der Rand-Token in Seiten unter `src/routes/(app)/bereich/*`. Keine Logik, keine Daten, keine Rechte. Unabhängiger Prüfer gemeinsam mit 0.43.0–0.45.0, reine Code-Prüfung.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| G1 | Linie unter Links nur etwa 2 : 1 zur Fläche, am Handy kaum sichtbar | niedrig | behoben: 70 % Deckung, mindestens 3,2 : 1 |
| G2 | Im Pfad Links und aktuelle Stelle gleich aussehend | niedrig | behoben: aktuelle Stelle dunkel und halbfett |
| G3 | Kartenrand unter 3 : 1 | Info | bewusst: nur Gliederung; in design.md vermerkt |
| G4 | Nachweise in barrierefreiheit.md fehlten | Info | behoben: Abschnitt mit Messwerten |

**Ohne Fund geprüft:** keine Änderung an Ausgaben, Formularen oder Abfragen; Kontraste aller neuen Paare hell und dunkel (siehe barrierefreiheit.md).

**Nicht geprüft:** Darstellung auf echten Geräten, Sonnenlicht.

## Nachprüfung Regalansicht eines Lagerorts (0.41.0, 18.12.2026)

Berührt: `src/lib/server/lager.ts` (neu `slotContents`), Seite `lager/[id]` unter `src/routes/(app)/bereich/*` (Parameter `?fach=`, Seitenleiste bzw. Blatt mit Inhalt und letzten Bewegungen), Sprungmarken auf der Fachseite. Keine neue Route, keine neue Aktion. Unabhängiger Prüfer nur mit dem Diff, reine Code-Prüfung.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| R1 | Abschnitt in `docs/sicherheit.md` fehlte | mittel | behoben: dieser Abschnitt |
| R2 | Keine Angriffstests für `?fach=` | mittel | behoben: E2E mit Fach aus fremdem Bereich, aus anderem Lagerort, kaputter und überlanger Eingabe – kein Blatt, 200 |
| R3 | Am Handy ging der Fokus beim Schließen des Blatts verloren (Zelle des PC-Rasters gesucht, Reihe klappte zu) | mittel | behoben: sichtbare Zelle, Reihe bleibt offen; E2E |
| R4 | Ohne JavaScript nur ein Fach per Tastatur erreichbar | mittel | behoben: Tab-Stopp-Steuerung erst nach dem Laden |
| R5 | Begründung der Zielgrößen-Ausnahme trug nicht (falscher Verweis, Tablets mit Touch bekamen 22-px-Zellen) | mittel | behoben: Raster nur mit Maus ab 1024 px, sonst 42 px; Doku berichtigt |
| R6 | Globaler Selektor `html:has(.blatt)` traf das Menü „Mehr“ und wirkte auf anderen Seiten nach | niedrig | behoben: nur bei geöffnetem Blatt dieser Seite |
| R7 | „eingelagert vor …“ konnte von einem anderen Träger stammen | niedrig | behoben: je Träger |
| R8 | Nach Pfeiltasten und Mausauswahl zwei Tab-Stopps | niedrig | behoben: Tab-Stopp als Zustand |
| R9 | Enter in „hervorheben“ setzte den Fokus nicht ins Blatt | niedrig | behoben: derselbe Ablauf wie beim Klick; E2E |
| R10 | Legende „lose …“ für leere Fächer dieser Art missverständlich | niedrig | behoben: „für lose … oder Mengenartikel“ |
| R11 | Treffer und Abblendung nur sichtbar | niedrig | behoben: im Namen der Zelle |
| R12 | Hinweis zu den Pfeiltasten an einem Element ohne Rolle | niedrig | behoben: am Fach mit dem Tab-Stopp |
| R13 | DB-Test ohne Ausgesonderte und Bestand 0 | niedrig | behoben |
| R14 | `slotContents` zählte für übergebene Träger, ohne zu prüfen, ob sie im Fach stehen | Info | behoben: nur Träger in diesem Fach; DB-Test |

**Ohne Fund geprüft:** `slotContents` in `scoped()` mit RLS und Bereichsfilter in allen Abfragen, UUID-Prüfung vorab; `?fach=` nur für Fächer dieses Lagerorts, `getSlot` prüft zusätzlich Bereich und Art; Rechte unverändert (Lesen genügt; Auslagern und Einlagern nur als Link auf die Fachseite, deren Aktionen serverseitig prüfen; Knöpfe nur mit Recht); Personennamen in den Bewegungen wie auf der Fachseite (hier nur die letzten drei), keine neuen Personendaten; kein `{@html}`, `attr(data-platz)` nur Zahl; `goto` und `href` nur mit `resolve()` und Kennungen aus Serverdaten, keine offene Weiterleitung; Filter blendet nur ab.

**Nicht geprüft:** echte Touch-Geräte und Screenreader, Bedienung ohne JavaScript im Browser (nur im Code), Laufzeit bei sehr großen Lagerblöcken (jede Auswahl lädt den Lagerort neu).

## Nachprüfung Lager-Übersicht nach Entwurf (0.40.0, 18.12.2026)

Berührt: `src/lib/server/lager.ts` (neu `storageOverview`, Option `ort` in `listCarriers`), Seiten `lager` und `traeger` unter `src/routes/(app)/bereich/*` (Parameter `ort` bzw. `ohneort`, Sprungmarke `#einlagern`). Keine neue Route, keine neue Aktion. Unabhängiger Prüfer nur mit dem Commit, reine Code-Prüfung (Migrationen und RLS-Richtlinien gelesen).

| # | Fund | Schwere | Stand |
|---|---|---|---|
| L1 | Zahl je Ort in der Übersicht ohne bereitgemeldete Träger, die gefilterte Liste mit ihnen | niedrig | behoben: Ortsfilter blendet bereitgemeldete aus; DB-Test |
| L2 | Ein Ort mit dem Namen „-“ war nicht filterbar („-“ stand für „ohne Ort“) | niedrig | behoben: eigener Parameter `ohneort=1`, leere Angabe zählt als ohne Ort; DB-Test |
| L3 | Link „Stapler-Aufträge“ auch für Rollen ohne Transportrecht (Zielseite 403) | Info | behoben: Link nur mit Recht, sonst Text |
| L4 | „unterwegs“ zählte inaktive Träger mit und erschien auch ohne Profil „Transporte“ | Info | behoben: nur aktive Träger, nur mit Profil; Satz ohne „dazu“ |

**Ohne Fund geprüft:** alle neuen Abfragen in `scoped()` mit RLS und zusätzlichem Bereichsfilter; Unterabfrage auf `stock_level` und Joins auf `transport`/`transport_line` durch RLS und zusammengesetzte Fremdschlüssel im Bereich; fremder Bereich sieht leere Zahlen (DB-Test); `ort` gekürzt auf 80 Zeichen, nur als gebundener Parameter, in Links mit `encodeURIComponent`, Ausgabe als Text (kein `{@html}`); Ausgesonderte nicht gezählt; keine Doppelzählung (`item_one_place`, `count(distinct …)`); Rechte unverändert (Lesen genügt, ohne Rolle 404); axe ohne Verstöße in allen Profilen, hell und dunkel.

**Nicht geprüft:** RLS zur Laufzeit mit fremden Sitzungen über die Oberfläche (nur DB-Test), Laufzeit der Mindestbestands-Unterabfrage bei großen Datenmengen, Screenreader.

## Nachprüfung Änderungsschein nach Entwurf (0.39.0, 18.12.2026)

Berührt: Seite `aenderungen/neu` unter `src/routes/(app)/bereich/*` (Aufbau, Formular-Ziel `?teil=…&/anlegen`), `MarkierungEditor.svelte`, Klasse `.segmente`, Platz für schwebende Meldungen. Server unverändert. Unabhängiger Prüfer nur mit dem Diff, Proben bei 1280, 390 und 360 px, hell und dunkel, ohne angelegte Scheine.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| A1 | Fokus ging nach „Markierungen entfernen“ verloren | mittel | behoben: Fokus auf das erste Werkzeug; E2E |
| A2 | Vollbild: Fokus ging verloren, Esc fehlte, Tab erreichte die Seite dahinter | mittel | behoben: Vollbild als modaler Dialog, Fokus auf „Fertig“ und zurück auf „Vollbild“, Esc; E2E |
| A3 | Vollbild am Handy unter der unteren Leiste | mittel | behoben: Dialog in der obersten Ebene, sichere Zone unten |
| A4 | Felder „Text je Nummer“ ungestaltet, 21 px hoch | mittel | behoben: Feldstil, 44 px |
| A5 | Fokusrahmen der Werkzeug-Knöpfe abgeschnitten | mittel | behoben: Rahmen nach innen |
| A6 | Schwebende Fehlermeldung verdeckte am Seitenende „Abbrechen“ und „Anlegen“ | mittel | behoben: Platz unter dem Inhalt, solange eine Meldung steht |
| A7 | Gelber Farbknopf zu kontrastarm | niedrig | behoben: Rand in Feldfarbe |
| A8 | Hochformat-Fotos im 4:3-Rahmen am Handy sehr klein | niedrig | behoben: auf schmalen Bildschirmen 3:4; E2E prüft die Lage der Markierung |
| A9 | Nicht lesbares Bild: leere Zeichenfläche mit Werkzeugen | niedrig | behoben: Hinweis statt Werkzeugen |
| A10 | Werkzeug-Gruppe brach bei 360 px um | niedrig | behoben: vier gleich breite Felder |
| A11 | Fehler „Teil nicht gefunden“ ohne Anzeige | Info | behoben: oben im Formular |
| A12 | Zeichenfläche nur bei Fenstergröße neu vermessen | Info | behoben: Beobachter am Rahmen |
| A13 | Bei einem Fehler vom Server verlor die Seite das Teil („Nicht gefunden“, Eingaben weg) – schon vor 0.39.0 | mittel | behoben: Formular-Ziel behält `teil`; E2E |

**Ohne Fund geprüft:** `teil` in der Adresse (SQL-artige Werte, Pfade, fremde Adressen, unbekannte Kennung, fremder Bereich): 404, keine Weiterleitung, keine Spiegelung; gelesen wird nur das versteckte Feld, das der Server mit Bereich und RLS prüft; Rechte (Nur lesen 403, Werkstatt 403, fremder Bereich 404); Grenzen für Markierungen und Upload-Prüfung unverändert; Texte je Nummer als Text (kein `{@html}`); Markierungen liegen bei Quer- und Hochformat auf dem Bild; Fehlerfall mit und ohne JavaScript behält Eingaben, Foto und Markierungen; axe ohne Verstöße.

**Nicht geprüft:** echte Geräte, Screenreader, Tastaturbedienung der Dringlichkeit mit Pfeiltasten im Einzelnen, Darstellung der markierten Fassung im Worker (unverändert).

## Nachprüfung Dateiwahl (0.38.0, 18.12.2026)

Berührt: neuer Baustein `Dateiwahl.svelte` mit `dateiwahl.ts` an den drei Upload-Stellen (Teil erfassen, Foto am Teil, Änderungsschein) unter `src/routes/(app)/bereich/*`; Selektor in `Meldungen.svelte`. Serverseitig unverändert: Größe, Inhalt (`sniffImage`), Rechte und Begrenzungen bleiben maßgeblich. Unabhängiger Prüfer nur mit dem Commit, Proben in allen Geräteprofilen, hell und dunkel.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| W1 | Nach Ziehen und Ablegen fragte der Verlassen-Schutz nicht | mittel | behoben: vor dem Einsetzen `bestand-vor-eingabe`; E2E |
| W2 | Vor dem Laden gewählte Datei: kein Verlassen-Schutz | niedrig | behoben: Stand ohne Datei merken, dann einsetzen |
| W3 | Fehler vom Server blieb nach neuer gültiger Wahl stehen | niedrig | behoben; E2E mit Inhaltsfehler |
| W4 | Fokussierter Knopf nannte den Fehler nicht; Serverfehler ohne `role="alert"` | niedrig | behoben: `aria-describedby` am Knopf, Fehler immer `role="alert"`; E2E |
| W5 | Dateien ohne Typ wurden schon auf dem Gerät abgewiesen | niedrig | behoben: Server entscheidet am Inhalt |
| W6 | Missverständliche Größen („zu groß (15 MB). Höchstens 15 MB“, „1.024 KB“) | niedrig | behoben, Unit-Test |
| W7 | Im Zustand „gewählt“ und „Fehler“ keine Ablagefläche; Browser öffnete die Datei | niedrig | behoben: Ablegen auf dem ganzen Feld, nur Dateien |
| W8 | Mehrere Dateien abgelegt: stillschweigend die erste; `onwahl` beim Zurücksetzen fehlte | Info | behoben: Hinweis, `onwahl(null)` |
| W9 | „Foto aufnehmen“ nur bei `pointer: coarse` (Laptop mit Touchscreen ohne) | Info | akzeptiert: „Foto wählen“ öffnet dort die Kamera ohnehin über den Dialog |
| W10 | Vorschau dekodiert große Bildflächen auf dem eigenen Gerät | Info | akzeptiert: betrifft nur das eigene Gerät |

**Ohne Fund geprüft:** Dateiname mit HTML wird als Text gezeigt (kein `{@html}`); SVG und falsche Typen schon auf dem Gerät abgewiesen, Größe vor der Objekt-URL geprüft; Objekt-URLs werden freigegeben (4 erzeugt, 4 freigegeben); beim Ablegen nur `files[0]`, kein Text oder Link; `data-feldfehler` nur aus dem Serverfehler, wirkt nur bei Status ≥ 400; versteckte Eingaben nicht per Tab erreichbar und nicht im Barrierefreiheitsbaum; axe ohne Verstöße in allen Profilen, hell und dunkel; Ziele mindestens 44 px; `capture` erzwingt die Kamera nicht mehr.

**Nicht geprüft:** echte Geräte mit Kamera und Galerie (iOS, Android, Handscanner), HEIC-Umwandlung unter iOS, echtes Ziehen per Maus, Screenreader, Absenden ohne JavaScript.

## Nachprüfung Führung (0.37.0, 17.12.2026)

Berührt: Spalte `person.guided_at` (Migration 0027), Sitzungsdaten (`guided`), `POST /fuehrung` (setzt nur den eigenen Zeitpunkt, einmalig), Autostart im App-Layout, Baustein `Fuehrung.svelte`, Stationen in `fuehrung.ts`. Unabhängiger Prüfer nur mit dem Commit, Browserproben in allen Rollen und bei 1280, 390, 360 und 320 px.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| F1 | Am Handy und Tablet zeigten Stationen auf „Mehr“, auch wenn der Menüpunkt für die Rolle fehlt (z. B. „Verwaltung“ für Nur lesen) | mittel | behoben: Ausweichen auf „Mehr“ nur, wenn der Eintrag dort steht; E2E je Rolle in allen Profilen |
| F2 | Nach „Fertig“, „Beenden“ oder Esc lag der Fokus auf `<body>` | mittel | behoben: Fokus auf das Konto-Menü; E2E |
| F3 | Wechsel der Station wurde mit Screenreader nicht angesagt | mittel | behoben: Live-Region um Titel und Text |
| F4 | Browsertest nutzte eine Person für zwei Profile, Tablet und Handscanner fehlten, Ring nur auf Vorhandensein geprüft | mittel | behoben: eine neue Person je Profil, alle Profile, Ring auf dem Ziel, Scan-Seite ohne Autostart, Rollen, Fokus, `/fuehrung` ohne Anmeldung (401) und fremde Herkunft (403) |
| F5 | Texte versprachen Aktionen, die nicht jede Rolle hat; Wort „Schein“ fest im Text | niedrig | behoben: „je nach Rolle“, Begriff nur aus den Begriffen |
| F6 | Ring verrutschte beim Scrollen und ragte am Rand aus dem Fenster | niedrig | behoben |
| F7 | „Am Handy …“ auch auf dem Tablet | niedrig | behoben: „unten unter „Mehr““ |
| F8 | Bei 320 × 256 (400 % Zoom) verdeckt der Dialog das Ziel teilweise | niedrig | akzeptiert: Dialog scrollt in sich, Text beschreibt das Ziel ohne Bild |
| F9 | Autostart nur beim ersten Laden des Layouts; Fehler beim Merken wird nicht wiederholt | Info | akzeptiert: dann kommt die Führung beim nächsten Laden wieder |
| F10 | Schwebende Meldungen und „Neue Version“ sind während der Führung nicht bedienbar | Info | akzeptiert: modal gewollt, danach wieder bedienbar |

**Ohne Fund geprüft:** `/fuehrung` ohne Anmeldung 401, fremde Herkunft 403, GET 405; nur der eigene Datensatz, erster Zeitpunkt bleibt; Antwort ohne Daten; Ziele nur über feste Werte aus dem Code; Texte kodiert; kein Autostart im Notfallzugang (serverseitig) und auf Scan-Seiten; Name und Beschreibung des Dialogs; keine Überdeckung bei 1280, 390 und 360 px in allen Rollen.

## Nachprüfung schwebende Meldungen (0.36.0, 17.12.2026)

Berührt: Baustein `Meldungen.svelte` im Wurzel-Layout (ersetzt `FeldFehler.svelte` und `NeueVersion.svelte`), `meldungen.svelte.ts`, Meldungen oben auf rund 20 Seiten unter `bereich/`, `verwaltung/`, `projekte/` entfernt, Antwort von `verwaltung/bereiche` vereinheitlicht. Unabhängiger Prüfer nur mit dem Commit; er hat jede entfernte Stelle gegen die Server-Aktionen geprüft und im Browser nachgestellt.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| M1 | Meldung (v. a. „Neue Version“) verdeckte am Handy fokussierte Elemente; fester Abstand reichte nicht | hoch | behoben vor dem Ausrollen: Abstand nach der echten Höhe, fokussierte Elemente rücken nach; E2E mit Tab-Lauf bei 360 px |
| M2 | „Schließen“ und „Später“ ließen den Fokus auf `<body>` fallen | mittel | behoben: Fokus zurück; E2E |
| M3 | Fehler, der schon am Feld steht, erschien doppelt | mittel | behoben: dann nur der Hinweis auf die markierten Angaben |
| M4 | „Neu laden“ in der Kopfzeile der Scan-Seiten zu groß, ohne Ansage | niedrig | behoben |
| M5 | „… erfasst.“ fehlte bei gleichzeitigem Fotofehler | niedrig | behoben |
| M6 | Abgelehnte Formulare ohne markiertes Feld und ohne Text blieben stumm | niedrig | behoben: allgemeiner Hinweis |
| M7 | Meldung stand in der Tab-Reihenfolge vor „Zum Inhalt springen“ | niedrig | behoben |
| M8 | Live-Regionen mit `display: contents`; gleiche Meldung zweimal ohne Ansage | Info | gleiche Meldung: behoben (neu gezeichnet); `display: contents` bleibt (Chrome führt die Regionen im Baum, Zielgeräte Chrome) |
| M9 | Zustand der Meldungen im Modul könnte auf dem Server zwischen Sitzungen geteilt werden | Info | behoben: nur im Browser |

**Ohne Fund geprüft:** jede entfernte Meldung wird erkannt (`meldung`, `message`, `fehler` als Text oder je Feld, `errors.form`, Status), auch ohne `use:enhance` (Rückfrage-Dialog); Rückfrage mit 409 unverändert; Texte nur kodiert, Link aus „Merken“ nur über `resolve()`; Kontraste und axe hell und dunkel; Druck ausgeblendet; „Neue Version“ mit „Neu laden“/„Später“, kein automatisches Neuladen.

## Nachprüfung Darstellung (0.35.0, 17.12.2026)

Neu: Spalte `person.appearance` (`drizzle/0026_darstellung.sql`, Prüfregel nur `auto`/`hell`/`dunkel`), Laden mit der Sitzung, `transformPageChunk` im Server-Hook (setzt `data-darstellung`, `color-scheme` und `theme-color` aus einer festen Liste), `POST /darstellung` (nur eigene Person), Farbtokens mit `light-dark()`. Unabhängiger Prüfer nur mit dem Commit, Angriffe gegen die laufende Instanz.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| D1 | Beschriftung „Automatisch“ lief aus dem Knopf | niedrig | behoben: Knöpfe umbrechen |
| D2 | Ältere Browser ohne `light-dark()` zeigen keine Farben | niedrig | Mindestversionen in `docs/inbetriebnahme.md` |
| D3 | E2E-Test setzte die Darstellung der Testperson nicht zurück | niedrig | behoben |
| D4 | Bei abgelaufener Sitzung kein Hinweis auf neue Anmeldung | Info | behoben |
| D5 | `color-scheme`-Meta folgte nicht der Wahl | Info | behoben |
| D6 | Gewählter Knopf im Dunkelmodus schwach abgesetzt | Info | behoben: Akzentfläche |
| D7 | Rücksprung ohne JavaScript verliert Filter bzw. Pfade mit Umlauten | Info | akzeptiert: nur ohne JavaScript, sicher |

**Ohne Fund geprüft:** ohne Anmeldung 401 (auch mit dem Hintergrund-Header); fremde, fehlende oder `null`-Herkunft 403 für alle Inhaltstypen; GET/PUT 405; nur eigene Person änderbar; nur feste Werte (App, Lesen, Prüfregel der DB), keine Einschleusung ins HTML; Rücksprung mit `//`, `/\`, Tab, Zeilenumbruch, `%2F`, `javascript:` → `/`; `__data.json` und Endpunkte unverändert, `private, no-store`; Wirkung beim nächsten Aufruf, keine zusätzliche Abfrage.

## Nachprüfung Handbuch (0.34.0, 17.12.2026)

Berührt: neue Seite `/handbuch` (Inhalt statisch, Begriffe des Bereichs), Konto-Menü, „Mehr im Handbuch“ im Info-Symbol (Seiten unter `bereich/` nur mit dem neuen Attribut `kapitel`). Unabhängiger Prüfer nur mit dem Commit; er hat jede Aussage des Handbuchs gegen den Code geprüft und die Instanz angefragt.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| H1 | Inhalt: Kapitel für Rollen ohne Zugriff (Scannen), Kapitel zum Lager fehlten in Bereichen ohne Träger, falsche Erklärung „Art der Fächer“ und weitere ungenaue Schritte und Fristen | mittel | behoben; Kapitel hängen an den Funktionen des Bereichs, Test ohne Träger |
| H2 | „Siehe auch“ verlinkte ausgeblendete Kapitel | niedrig | behoben: nur sichtbare als Link |
| H3 | Pronomen abhängig vom Geschlecht eines Begriffs | niedrig | behoben, Test mit weiblichem Begriff |
| H4 | Neuer Tab nur für Screenreader angekündigt | niedrig | behoben: sichtbar „(neuer Tab)“ |

**Ohne Fund geprüft:** ohne Anmeldung 303; fremder Bereich in `?bereich=` fällt auf einen eigenen zurück, Begriffe nur aus eigenen Bereichen (RLS); keine HTML-Ausgabe von Begriffen oder Namen; Link im „i“ über `resolve()`, Bereich kodiert, `rel="noopener"`.

## Nachprüfung Rückmeldung geben (0.33.0, 17.12.2026)

Neu: Tabelle `feedback` (`drizzle/0025_rueckmeldung.sql`; nur Besitzer-Verbindung, App-Rolle ohne Rechte, RLS ohne Policy), `src/lib/server/rueckmeldung.ts`, Seiten `/rueckmeldung` und `/verwaltung/rueckmeldungen`, Löschfrist im Worker, Option `nurNeu` für Benachrichtigungen. Unabhängiger Prüfer nur mit dem Commit, Angriffe gegen die laufende Instanz.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| R1 | Steuerzeichen (z. B. NUL) im Text führten zu einem Serverfehler | niedrig | behoben: werden mit Meldung am Feld abgelehnt; Test |
| R2 | Länge in der App anders gezählt als in der Datenbank (Emoji) führte zu einem Serverfehler | niedrig | behoben: Zählung in Zeichen wie die Datenbank; Test |
| R3 | Jede Rückmeldung löste erneut Push an alle System-Admins aus | niedrig | behoben: Hinweis nur, wenn noch keiner ungelesen ist; Test |
| R4 | Seite mit `/.` oder `//` wurde angenommen (ohne Folgen: Ziel blieb die eigene Herkunft) | Info | behoben in App und Prüfregel der Datenbank; Test |
| R5 | Gespeicherte Version war der Build-Stempel statt der App-Version | Info | behoben |
| R6 | Sehr lange Texte konnten still gekürzt werden | Info | behoben: zu lange Texte werden gemeldet |
| R7 | Name deaktivierter Personen bleibt sichtbar | Info | so gewollt, in `docs/datenschutz.md` festgehalten |

**Ohne Fund geprüft:** Seiten und Aktionen ohne Anmeldung (303/401), als Nicht-Admin (403, auch `__data.json`); fremde oder fehlende Herkunft (403); IDs mit SQL-Zeichen (404); XSS in Text und Seite (kodiert); Rücksprungziel mit `javascript:`, `//`, `/\`, Tab, `..`, `%2F` (verworfen); Ratenbegrenzung (11. Anfrage 429); Hinweis an Admins ohne Inhalt und Namen, nur an aktive; Löschfrist nur für Erledigte; Protokoll beim Löschen ohne Inhalt.

## Nachprüfung Neuigkeiten (0.32.0, 17.12.2026)

Berührt: neue Seite `/neuigkeiten` (statischer Inhalt), Konto-Menü im Layout (Merker im Browser), `static/neuigkeiten/` für Bilder, Service Worker. Unabhängiger Prüfer nur mit dem Commit, gegen die laufende Instanz.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| N1 | Platzhalterdatei mit Punkt unter `static/` landete in der Vorab-Liste des Service Workers, die der Server nicht ausliefert; Installation und Updates des Service Workers scheiterten | hoch | behoben vor dem Ausrollen: Datei entfernt, Service Worker überspringt Dateien mit Punkt, Unit-Test verbietet sie unter `static/` |
| N2 | Bilder der Neuigkeiten wären auf jedem Gerät vorab geladen worden; Inhaltstyp WebP ungeprüft | mittel | behoben: nicht vorab geladen, WebP in der Typprüfung. Öffentlich wie `static/`: nur Testumgebung mit erfundenen Daten |
| N3 | Einstellbare Begriffe in den Texten | niedrig | behoben, Unit-Test |
| N4 | Doppelte Einträge hätten die Seite abbrechen lassen | niedrig | behoben |
| N5 | Menü blieb bei Klick auf die aktuelle Seite offen; andere Tabs zeigten „neu“ weiter | niedrig | behoben |
| N6 | Test prüfte das Schließen des Menüs nicht | niedrig | behoben |
| N7 | Layout lud alle Texte der Neuigkeiten | Info | behoben: Stand in eigener Datei |

**Ohne Fund geprüft:** `/neuigkeiten` nur angemeldet (303, `__data.json`, 401 bei JSON), `private, no-store`; kein Konflikt zwischen Route und `static/neuigkeiten`; Ausgabe kodiert, Merker im Browser wird nie ausgegeben; gesperrter Speicher ohne Absturz; Screenreader-Text und Kontrast der Markierung.

## Nachprüfung Eingaben vor dem Laden (0.31.2, 17.12.2026)

Berührt: `src/hooks.client.ts` (Hook `init`), neues `src/lib/vorLaden.ts`, Wurzel-Layout, Verlassen-Schutz. Die Werte bleiben nur im Speicher der Seite, an dasselbe Element gebunden; nichts wird abgelegt oder gesendet. Unabhängiger Prüfer nur mit dem Commit, Verhalten in Chromium gegen die laufende Instanz nachgestellt.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| V1 | Verlassen-Schutz fragte nach wieder eingesetzten Eingaben nicht nach | mittel | behoben: eigenes Ereignis vor dem Einsetzen, Test ergänzt |
| V2 | Vom Browser wiederhergestellte, ggf. veraltete Werte (Zurück, Neuladen) wurden in die Seite übernommen, z. B. die Kennung der Notfallanmeldung | niedrig | behoben: erste Durchsicht nur bei frischem Laden |
| V3 | `change` auf abgewählten Optionsfeldern konnte eine Gruppenbindung falsch setzen | niedrig | behoben: nur gewählte Optionen werden eingesetzt |
| V4 | Auswahlliste ohne Vorauswahl galt als geändert; Mehrfachauswahl würde verkürzt | niedrig | behoben: Vergleich mit der Vorgabe, Mehrfachauswahl ausgenommen |
| V5 | Listener bleiben, wenn das Wurzel-Layout nie geladen wird | Info | akzeptiert: nur Speicher der Seite, keine Ablage |

**Ohne Fund geprüft:** Reihenfolge (Hook vor dem Hydrieren, Wiederherstellen nach den Effekten der Seiten); keine Übertragung in andere Felder oder Seiten (Element-Identität, `isConnected`, einmalig); Passwort-, Datei- und versteckte Felder ausgenommen; keine Speicherung; Scan-Felder und Feldfehler lösen durch die Ereignisse nichts aus.

## Nachprüfung vorbelegte Textfelder (0.31.1, 17.12.2026)

Berührt: Formulare unter `bereich/` (Transport anfragen, Änderungsschein anlegen, Lager einrichten, Einstellungen), neuer Baustein `Textfeld.svelte`, Merkmal „bereit“ im Wurzel-Layout. Unabhängiger Prüfer nur mit dem Commit, ohne diese Datei; Verhalten in einem eigenen Prüfaufbau und gegen die laufende Instanz nachgestellt.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| T1 | Ungespeicherte Eingabe im Feld „Absender“ wurde überschrieben, wenn auf derselben Seite ein anderes Formular gespeichert wurde | mittel | behoben: Wert wird nur bei geändertem Servertext neu gesetzt |
| T2 | Feld „Felder“ in „Lager einrichten“ leerte sich nach Vorschau eines anderen Formulars | mittel | behoben wie T1 |
| T3 | Feld „Werte“ eines Merkmals war nach dem Speichern leer (bestand vorher) | mittel | behoben: Zurücksetzen nach dem Speichern führt auf den Serverwert |
| T5 | Wächter-Test erkannte `<textarea value=…>` nicht | niedrig | behoben |
| T6 | Regressionstest konnte vor der Hydrierung prüfen | niedrig | behoben: wartet auf das Merkmal „bereit“ und zählt die zurückgehaltenen Skripte |
| T7 | Vor dem Laden geleertes Feld bekam den Serverwert zurück | niedrig | behoben durch T3 |
| T8 | Baustein reicht alle Attribute durch | Info | `innerHTML`, `textContent`, `defaultValue` und `value` im Typ ausgeschlossen; Nutzertext nur über `wert` |

**Ohne Fund geprüft:** Ausgabe kodiert (Server und Browser, kein `{@html}`); alle Attribute erhalten; Werte nach Serverfehlern und bei Ratenbegrenzung; Label-Zuordnung; leere Textfelder nicht betroffen.

## Nachprüfung Orientierung, übrige Seiten (0.31.0, 17.12.2026)

Berührt: nur Einleitungssätze und ein Hinweistext auf Seiten unter `bereich/`, `projekte/`, `verwaltung/`, Startseite und Benachrichtigungen. Keine Server- oder Rechtedateien. Unabhängiger Prüfer nur mit Code-Diff (ohne diese Datei), Aussagen gegen den Code geprüft.

| # | Fund | Schwere | Stand |
|---|---|---|---|
| O3 | „Teil erfassen“: Kennung ergibt sich nicht immer aus der Art (vorhandenes Etikett möglich) | niedrig | behoben: Satz nennt die Ausnahme |
| O4 | Protokoll enthält mehr als Sicherheitsereignisse | Info | behoben: Satz nennt Bestand und Lager |
| O5 | Tragfähigkeit eines Typs ist optional | Info | behoben: Satz angepasst |

**Ohne Fund geprüft:** Verwaltung nur für System-Admins; Benachrichtigungen ohne Inhalte; Typen anlegen nur mit Recht „einrichten“; Begriffe grammatisch für jedes Geschlecht; Leerzeichen vor Bedingungen; Ausgabe kodiert; keine Fachbegriffe des Betreibers.

## Stand je ASVS-Kapitel (5.0)

| Kapitel | Stand | Umsetzung und Belege |
|---|---|---|
| V1 Encoding und Sanitization | erfüllt | Svelte kodiert Ausgaben; kein `{@html}`; Protokoll-Details als JSON-Text |
| V2 Validierung und Geschäftslogik | erfüllt | Längen und Formate serverseitig (Slug, GUID, Kennung, Code, Nummernschema, Platz- und Trägereingaben, Vorsilben, Auswahlwerte); Bezeichnungen bereinigt; Höchstmengen je Bereich; Vorsilben unter Sperre vergeben; Fassung, Sperren und zulässige Typen in Code und Transaktion geprüft |
| V3 Web-Frontend | erfüllt | CSP mit Nonce, `frame-ancestors 'none'`, Cookies `__Host-`, keine Daten im Browser-Speicher |
| V4 API und Web-Services | teilweise | Nur Form Actions und Datenendpunkte von SvelteKit; eigene APIs ab späteren Etappen |
| V5 Dateien | erfüllt | Fotos: Typ am Inhalt, Größe begrenzt, Neukodierung ohne Metadaten im Worker, Ablage nach SHA-256 außerhalb des Webroots, Auslieferung nur nach Rechteprüfung mit nosniff und CSP `sandbox` |
| V6 Authentifizierung | erfüllt | Entra (Mehrfaktor nach Richtlinie des Tenants); Notfallzugang mit Argon2id und TOTP, Begrenzung vor der Prüfung |
| V7 Sitzungen | erfüllt | eigene Sitzungen in der DB, Ablauf nach Inaktivität und Höchstdauer, Abmelden serverseitig |
| V8 Autorisierung | erfüllt | Prüfung je Route und Aktion (`access.ts`, `bereich.ts`), Funktionen nach Profil zentral in `areaFor` (404), Bereichstrennung zusätzlich per RLS mit Spaltenrechten, Prüfregeln und Trigger |
| V9 Self-contained Tokens | erfüllt | ID-Token nur serverseitig geprüft (openid-client), keine eigenen Tokens |
| V10 OAuth und OIDC | erfüllt | Code Flow mit PKCE, state, nonce, private_key_jwt (PS256, x5t#S256), feste Umleitungs-URI |
| V11 Kryptografie | erfüllt | Argon2id (OWASP-Werte), AES-256-GCM für TOTP-Schlüssel, Zufall aus `crypto` |
| V12 Sichere Kommunikation | teilweise | TLS am Reverse-Proxy; zwischen Proxy und App im internen Netz ohne TLS |
| V13 Konfiguration | erfüllt | Geheimnisse nur über Umgebung bzw. Docker-Secret; gehärtete Container; Datenbankrollen getrennt |
| V14 Datenschutz | erfüllt | `docs/datenschutz.md`; IP gekürzt; Löschfristen per Worker |
| V15 Sicheres Programmieren und Architektur | erfüllt | Abhängigkeiten mit Mindestalter, Prüfung in der CI, SBOM je Release |
| V16 Logging und Fehlerbehandlung | erfüllt | Protokoll für Anmeldung, Fehlversuche, Rechte, Notfallzugang; keine Geheimnisse; begrenzt gegen Fluten |
| V17 WebRTC | nicht zutreffend | – |

## Dokumentierte Sicherheitsentscheidungen

- **Sitzungen:** Microsoft-Anmeldung 8 Stunden ohne Aktivität, höchstens 12 Stunden; Notfallzugang 30 Minuten ohne Aktivität, höchstens 12 Stunden.
- **Fehlversuche Notfallzugang:** 5 Versuche je Kennung und Adressbereich, 20 je Adressbereich, jeweils in 15 Minuten; im Arbeitsspeicher (eine Instanz).
- **Rollen und Rechte:** `spec.md` Kapitel 3 mit Rechte-Tabelle der Routen. Rollen aus Entra-Gruppen bei der Anmeldung; entfernte Zuordnungen wirken sofort. Seit 0.60.0 zusätzlich in der App vergeben (System-Admins überall, Bereichsverwaltung im eigenen Bereich, keine eigenen Rollen, befristet höchstens bis zum eigenen Ablauf), optional befristet; die letzte Bereichsverwaltung bleibt.
- **Protokoll:** Anmeldungen, Fehlversuche, Abmelden, Notfallzugang einrichten und sperren, Bereiche anlegen und ändern, Zuordnungen anlegen und entfernen, Lager einrichten, Ein-/Auslagern, Status per Scan, Exporte (Liste, Filter, Anzahl), Einstellungen (mit geänderten Feldern). Aufbewahrung 365 Tage.
- **Datenbank:** Besitzer-Rolle ohne Superuser für Anmeldung und Verwaltung; App-Rolle `bestand_app` mit RLS für Bereichsdaten. Die Person in `app.person_id` setzt allein `scoped()` im Code.
- **Öffentliche Pfade:** Anfragen mit Inhalt an `/anmelden` und `/health` nur mit Längenangabe und höchstens 8 KB, sonst 411 bzw. 413, bevor der Inhalt gelesen wird.
- **Funktionen nach Profil:** ohne Profil „Träger“ antworten Träger, Auslastung, Transporte, Stapler, Zoll-Warenliste und Scan-Aufgaben mit Trägern mit 404, auch über Export, Etiketten und Merken; die Daten bleiben gespeichert.
- **Erlaubte Dateien:** Fotos als JPEG, PNG, WebP (am Inhalt geprüft), höchstens 15 MB, 50 Mio. Bildpunkte, 8 je Teil; Anfragen höchstens 16 MB; je Person ein Upload gleichzeitig, 60 in 10 Minuten.
- **Lager:** höchstens 2000 Fächer je Lagerblock, 200 Felder je Fläche, 1000 Träger je Serie; Fächer im Bereich eindeutig nach Suchschlüssel.
- **Export:** CSV mit Formel-Schutz; höchstens 50 000 Zeilen; je Person 1 gleichzeitig und 30 in 10 Minuten, insgesamt 2 gleichzeitig, 2 Minuten; alle Rollen des Bereichs; jeder Export im Protokoll.
- **Transporte:** je Person 30 Anfragen bzw. Antworten in 15 Minuten; höchstens 50 Zeilen; Zeitraum höchstens 31 Tage; Übergänge, Nummer, Verlauf und Zeilen in der Datenbank erzwungen.
- **Web-Push:** nur bekannte Dienste in Normalform; 10 Anmeldungen bzw. Testhinweise je Person in 15 Minuten; höchstens 10 Geräte; Übernahme nur mit demselben Abo; „nur bis zum Abmelden“ an die Sitzung gebunden; Geräte ohne Erfolg 180 Tage.
- **Benachrichtigungen:** schreibt nur der Server; je Person und Seite ein ungelesener Hinweis; gelesen 90 Tage, sonst 365 Tage.
- **Notfall-Export:** nur der Worker schreibt (Besitzer-Rolle, alle Bereiche), Host-Verzeichnis getrennt von Sicherung, Dateien 0640, 14 Tage, keine Namen von Personen.
- **Terminplan:** Adresse und Zugang nur in der Konfiguration des Workers; nur https, keine Weiterleitungen, höchstens 10 MB und 30 s; höchstens 5000 Projekte und 50 000 Termine; Plausibilität nach Projekten und Terminen; keine Personennamen.
- **Etiketten:** höchstens 2000 je PDF; je Person ein Auftrag, in der App höchstens drei; Zeitgrenze 30 s; nur von der App selbst (`Sec-Fetch-Site`).
- **Einstellungen:** höchstens 100 Arten, 100 Merkmale, 500 Einträge je Katalog, 200 Auswahlwerte je Merkmal, 100 Einträge je Anfrage; Vorsilben von Arten und Trägern überschneiden sich nicht; nichts wird gelöscht, nur ausgeblendet.

## Offene Punkte

- **Belege:** PDF entsteht synchron in der App (bis 1000 Positionen); bei Bedarf in den Worker verlegen.
- **Mail:** App und Worker nutzen dieselbe App-Registrierung; zusätzlich in Exchange externe Empfänger für das Funktionspostfach sperren (Transportregel) oder dem Worker eine eigene Registrierung geben (P4a-7).
- **Betrieb:** Der Reverse-Proxy setzt die Sicherheits-Header zusätzlich auch für statische Dateien (P10), `ADDRESS_HEADER`/`XFF_DEPTH` passend zum Proxy setzen.
- **Abgleich mit Entra** (P11): Sperren wirken bisher erst nach höchstens 12 Stunden; seit 0.67.0 prüft der Worker täglich, ob Konten noch bestehen, beendet aber keine Sitzungen.
- **Basis-Images per Digest** festlegen und von Dependabot aktualisieren lassen.
- **Update von Abhängigkeiten** (npm) per Workflow wie in den anderen Projekten.
- **esbuild in drizzle-kit** (nur Entwicklung, mittel laut npm audit): Dependabot-Sicherheitsupdate ignoriert, weil es nur mit einer älteren drizzle-kit-Version ginge. Betrifft nur den Entwicklungsserver von drizzle-kit, nicht die laufende App. Wieder prüfen, sobald drizzle-kit esbuild aktualisiert.
- **Abgewiesene Zugriffe protokollieren** (S7): 403/404 gezählt und gedrosselt als Sicherheitsereignis, zusammen mit dem Abgleich mit Entra planen.
- **Häufige Passwörter für Gäste** (A2): eine Liste der häufigsten Passwörter (mindestens 3000) als Datei im Repo ergänzen; bisher nur Muster.
- **Sperre und Admin-Gruppe:** Nach dem Löschen eines gesperrten Kontos gibt es die Sperre nicht mehr. Wer die Person danach in Entra in die Admin-Gruppe aufnimmt oder ihr in der App eine Rolle gibt, lässt sie bewusst wieder zu.
- **Bremsen hinter dem Proxy** (A9): `ADDRESS_HEADER`/`XFF_DEPTH` richtig setzen, sonst teilen sich alle Gäste ein Kontingent.
- **Etiketten im Worker-Container** erzeugen, sobald es die Dateiablage gibt (Etappe 2).
- **Verwechselbare Schriftzeichen** (S2): gemischte Schriften in einem Namen (z. B. lateinisch und kyrillisch) werden noch nicht abgelehnt; nur die Bereichsverwaltung kann solche Namen anlegen. Bei Bedarf Prüfung nach UTS #39.
- **Reverse-Proxy (P10):** setzt die Sicherheits-Header auch für statische Dateien (`/_app/immutable/`, `static/`, `service-worker.js` mit `Cache-Control: no-cache`); beim Einrichten nachweisen.
- Diese Prüfung ersetzt keinen externen Penetrationstest. Nach größeren Änderungen wiederholen; bei jeder Änderung an sicherheitskritischen Pfaden einen Abschnitt „Nachprüfung …“ ergänzen.
