# Datenschutz

Stand: Version 0.1.0 · Planung. Grundlage: [`spec.md`](spec.md), Kapitel 11.

## Verarbeitung

| Daten | Zweck | Wer sieht es | Frist (Standard) |
|---|---|---|---|
| Name und Konto der Angemeldeten (aus Entra ID) | Anmeldung, Rechte | System-Admins | solange das Konto aktiv ist |
| Wer hat was gebucht, gepackt, beantwortet | Nachvollziehbarkeit | Rollen des Bereichs | Personenbezug nach 2 Geschäftsjahren entfernen |
| Unterschrift bei der Übergabe an Externe (Name + Bild) | Nachweis | Bearbeiten, Bereichsverwaltung | Abschluss der Lieferung + 1 Jahr |
| Adressbuch externer Empfänger (Ansprechperson, Funktionsadresse) | Versand | Bearbeiten, Bereichsverwaltung | bis Widerruf bzw. 2 Jahre ohne Nutzung |
| Fotos von Teilen | Erkennen, Schäden, Pflege | Rollen des Bereichs | mit dem Teil |

## Maßnahmen

- Keine Auswertung pro Person.
- Keine Körper- oder Kopfmaße von Personen, keine Zuordnung Teil → Person; Teile stehen bei der Verwendung im Projekt.
- Fotos werden neu kodiert, Metadaten (EXIF, GPS) entfernt; Hinweis „nur das Teil fotografieren“.
- Benachrichtigungen ohne fachliche Inhalte und ohne Namen anderer.

## Offen

- Abstimmung mit der Mitbestimmung (Buchungsverlauf, Unterschrift, ggf. Anmeldung an geteilten Geräten).
- Löschkonzept technisch umsetzen (Aufräumauftrag im Worker).
