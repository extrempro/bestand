# Sicherheit – Nachweis OWASP ASVS 5.0 Level 2

Stand: 14.12.2026 · Version 0.1.0 (Etappe 1a). Grundlage: OWASP ASVS 5.0.0, Level 2.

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

## Stand je ASVS-Kapitel (5.0)

| Kapitel | Stand | Umsetzung und Belege |
|---|---|---|
| V1 Encoding und Sanitization | erfüllt | Svelte kodiert Ausgaben; kein `{@html}`; Protokoll-Details als JSON-Text |
| V2 Validierung und Geschäftslogik | erfüllt | Längen und Formate serverseitig (Slug, GUID, Kennung, Code); Rolle nur aus fester Liste |
| V3 Web-Frontend | erfüllt | CSP mit Nonce, `frame-ancestors 'none'`, Cookies `__Host-`, keine Daten im Browser-Speicher |
| V4 API und Web-Services | teilweise | Nur Form Actions und Datenendpunkte von SvelteKit; eigene APIs ab späteren Etappen |
| V5 Dateien | nicht zutreffend | Uploads ab Etappe 2 |
| V6 Authentifizierung | erfüllt | Entra (Mehrfaktor nach Richtlinie des Tenants); Notfallzugang mit Argon2id und TOTP, Begrenzung vor der Prüfung |
| V7 Sitzungen | erfüllt | eigene Sitzungen in der DB, Ablauf nach Inaktivität und Höchstdauer, Abmelden serverseitig |
| V8 Autorisierung | erfüllt | Prüfung je Route und Aktion (`access.ts`), Bereichstrennung zusätzlich per RLS |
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
- **Rollen und Rechte:** `spec.md` Kapitel 3 mit Rechte-Tabelle der Routen. Rollen aus Entra-Gruppen bei der Anmeldung; entfernte Zuordnungen wirken sofort.
- **Protokoll:** Anmeldungen, Fehlversuche, Abmelden, Notfallzugang einrichten und sperren, Bereiche anlegen, Zuordnungen anlegen und entfernen. Aufbewahrung 365 Tage.
- **Datenbank:** Besitzer-Rolle ohne Superuser für Anmeldung und Verwaltung; App-Rolle `bestand_app` mit RLS für Bereichsdaten. Die Person in `app.person_id` setzt allein `scoped()` im Code.
- **Erlaubte Dateien:** keine Uploads in Etappe 1a; Anfragen höchstens 1 MB.

## Offene Punkte

- **Betrieb:** Der Reverse-Proxy setzt die Sicherheits-Header zusätzlich auch für statische Dateien (P10), `ADDRESS_HEADER`/`XFF_DEPTH` passend zum Proxy setzen.
- **Abgleich mit Entra** (P11): Sperren wirken bisher erst nach höchstens 12 Stunden; ein Abgleich (z. B. nächtlich) kann das später verkürzen.
- **Basis-Images per Digest** festlegen und von Dependabot aktualisieren lassen.
- **Update von Abhängigkeiten** (npm) per Workflow wie in den anderen Projekten.
- **PWA und Service Worker** folgen mit Etappe 2 (Scannen); dann Prüfung „cacht nie API-Antworten“.
- Diese Prüfung ersetzt keinen externen Penetrationstest. Nach größeren Änderungen wiederholen; bei jeder Änderung an sicherheitskritischen Pfaden einen Abschnitt „Nachprüfung …“ ergänzen.
