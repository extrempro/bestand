# Sicherheit – Nachweis OWASP ASVS 5.0 Level 2

Stand: Version 0.1.0 · Planung. Noch kein Code, daher noch keine Prüfung.

Schutzbedarf: **normal** (nur intern, keine Schreibrechte in anderen Systemen). Anforderungen: [`spec.md`](spec.md), Kapitel 12. Sicherheitskritische Pfade: [`.github/sicherheitskritisch.txt`](../.github/sicherheitskritisch.txt).

## Schwerpunkte für dieses Projekt

- Bereichstrennung in der Datenbank (RLS), Test je Bereich.
- Scan-Eingaben als Nutzereingaben behandeln (Format, Länge).
- Uploads: Inhalt prüfen, Größe begrenzen, Bilder neu kodieren.
- Excel-Import nur als Daten, Formeln ignorieren.
- PDF-Erzeugung ohne Nutzer-HTML.
- Mailversand aus einem Funktionspostfach mit eng begrenztem Senderecht.

## Nachprüfungen

Noch keine.
