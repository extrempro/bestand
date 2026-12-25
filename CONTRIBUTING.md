# Mitarbeit

Dieselben Regeln wie in [`CLAUDE.md`](CLAUDE.md), hier kurz für Menschen.

1. **Nie direkt auf `main`.** Jede Änderung auf einem eigenen Branch (`feature/…`, `fix/…`, `docs/…`, `chore/…`, `security/…`), Pull Request nach Vorlage. Das Mergen ist die Freigabe.
2. **Conventional Commits** mit deutscher Beschreibung (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`, `security:`).
3. **Version nach SemVer**, Eintrag im `CHANGELOG.md`. Tags und Releases legt der Release-Workflow an, nie von Hand.
4. **Keine Secrets** im Repository – nur `.env.example` mit Platzhaltern.
5. **Keine Rückschlüsse auf Betreiber, Menschen oder Orte.** Keine echten Namen, Adressen, Domains, Hostnamen, IPs, Standorte, Mengen, Branche oder Hausbegriffe – auch nicht in Tests, Beispielen, Commits, Issues und Screenshots. Fachbegriffe eines Bereichs stehen nur in der Konfiguration bzw. Datenbank.
6. **Neue Abhängigkeiten nur nach Absprache**, mindestens 7 Tage alt, Lizenz passend zu MIT.
7. **Sprache im Code:** Kommentare deutsch, neue Bezeichner englisch. Kommentare erklären das Warum, nicht das Was. Vorhandene deutsche Bezeichner nicht nur der Sprache wegen umbenennen.
8. **Tests nicht abschwächen.** Jede Funktion mit Unit-Test, jeder Screen mit Browsertest in allen Geräteprofilen und axe-core.
9. **Barrierefreiheit (WCAG 2.2 AA) und Sicherheit (OWASP ASVS 5.0 Level 2)** sind Pflicht. Änderungen an Dateien aus `.github/sicherheitskritisch.txt` brauchen eine Nachprüfung und einen Eintrag in `docs/sicherheit.md`.
10. **Sicherheitslücken** nie öffentlich melden – siehe [`SECURITY.md`](SECURITY.md).
