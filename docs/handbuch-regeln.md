# Handbuch-Regeln

Das Handbuch (`src/lib/handbuch.ts`, Seite `/handbuch`) wächst mit jeder Funktion. Diese Regeln halten es einheitlich. Der Test `src/lib/handbuch.test.ts` prüft, was sich prüfen lässt – markiert mit **(Test)**.

## Vor dem Pull Request

- [ ] Neue oder geänderte Bedienung im passenden Kapitel nachgezogen; Knöpfe und Menüpunkte wörtlich in „Anführungszeichen“.
- [ ] Jedes Kapitel hat eine Gruppe aus `GRUPPEN` und mindestens eine Zielgruppe (`fuer`). **(Test)**
- [ ] Einleitung: ein bis zwei Sätze – wozu, wo zu finden. **(Test)**
- [ ] Titel höchstens 70 Zeichen, ohne Punkt am Ende. **(Test)**
- [ ] Kennungen eindeutig; „Siehe auch“ und `kapitel="…"` an Info-Symbolen zeigen auf vorhandene Kapitel. **(Test)**
- [ ] „Gut zu wissen“ beginnt mit einem fetten Anfang (`**…**`). **(Test)**
- [ ] Keine festen Wörter für Dinge, die ein Bereich umbenennen kann: immer `B.teil`, `B.traeger`, `B.aenderung`, `B.projekt` und die Helfer aus `begriffe.ts`. Keine Pronomen, die vom Geschlecht des Begriffs abhängen. **(Test mit anderen Begriffen)**
- [ ] Keine Fachbegriffe des Betreibers (CLAUDE.md, Projektregel).
- [ ] Im Browser angesehen: PC (Inhalt links) und 390 px (Inhalt zum Aufklappen), Suche findet das Kapitel.

## Aufbau eines Kapitels

1. **Einleitung** (Pflicht).
2. **„So geht's“**: nummerierte Schritte, ein Schritt = eine Handlung.
3. **„Begriffe“**: Wörter vom Bildschirm mit Erklärung.
4. **„Gut zu wissen“**: Grenzen, Folgen, Datenschutz; das Wichtigste zuerst.

Was ein Kapitel nicht braucht, entfällt; die Reihenfolge bleibt.

## Wer sieht was

- `fuer`: Rollen im Bereich, `'alle'` (jede angemeldete Person) oder `'admin'` (System-Admins).
- `funktion`: nur in Bereichen mit dieser Funktion (z. B. `carriers`).
- „Alle Kapitel zeigen“ blendet den Filter aus; Rechte ändert das Handbuch nicht.

## Info-Symbole

Ein „i“ mit `kapitel="…"` zeigt „Mehr im Handbuch“. Der Link öffnet einen neuen Tab, damit Eingaben auf der Seite stehen bleiben.
