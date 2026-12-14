# Technische Entscheidungen

Neueste oben. Jeder Eintrag: Entscheidung, Grund, Version.

| Datum | Entscheidung | Grund | Version |
|---|---|---|---|
| 14.12.2026 | Fachbegriffe nur in Konfiguration bzw. Datenbank; neutrale Namen im Code (`area`, `item`, `carrier`, `slot`, `delivery`) | öffentliches Repository; weitere Bereiche ohne neuen Code | 0.1.0 |
| 14.12.2026 | Ein Kern mit Bereichsprofilen (Träger, Textil, Pflege) statt getrennter Apps | gleiche Bausteine (Lagerorte, Scannen, Lieferungen, Änderungsscheine), ein Login | 0.1.0 |
| 14.12.2026 | Identifikation per QR-Code und Barcode; RFID zurückgestellt | Kosten und Geräte; Kennungen bleiben für RFID offen | 0.1.0 |
| 14.12.2026 | Merkmale je Bereich als JSONB, geprüft gegen eine Definition je Bereich; kein freies Merkmal-Wert-Modell | erweiterbar, aber Suche und Tests bleiben übersichtlich | 0.1.0 |
| 14.12.2026 | Lieferungen als gemeinsames Modul (intern, Reinigung, Leihe, Einsatz extern, Werkstatt) | ein Ablauf: packen, ausgeben, Rückgabe gegen die Liste | 0.1.0 |
| 14.12.2026 | Externe Empfänger erhalten nur PDF bzw. Mail, keinen Zugang | Schutzbedarf normal, keine Konten für Externe | 0.1.0 |
| 14.12.2026 | Keine Körper- oder Kopfmaße von Personen, keine Zuordnung Teil → Person | Datenschutz, Mitbestimmung | 0.1.0 |
