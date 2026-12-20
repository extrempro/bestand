/**
 * Handbuch in der App (docs/handbuch-regeln.md): Kapitel je Rolle mit festem Aufbau –
 * Einleitung (ein bis zwei Sätze), „So geht's“, „Begriffe“, „Gut zu wissen“.
 *
 * Die Kapitel sind Funktionen der Begriffe des Bereichs, weil jeder Bereich seine Dinge
 * selbst benennt. Fachbegriffe eines Betreibers stehen nie hier (CLAUDE.md, Projektregel).
 * Knöpfe und Menüpunkte wörtlich und in „Anführungszeichen“.
 */
import { der, ein, gross, mehrDativ, type Begriffe } from './begriffe.ts';
import type { Feature } from './bereich.ts';
import type { AreaRole } from './roles.ts';

export const GRUPPEN = [
	'Erste Schritte',
	'Bestand',
	'Lager',
	'Scannen',
	'Transporte',
	'Sammeln und Belege',
	'Werkstatt',
	'Bereich einrichten',
	'Verwaltung',
	'Konto und Hilfe'
] as const;
export type Gruppe = (typeof GRUPPEN)[number];

/** Für wen ein Kapitel ist: Rollen im Bereich, „alle“ (jede angemeldete Person) oder „admin“ (System-Admins) */
export type Zielgruppe = AreaRole | 'alle' | 'admin';

export interface Kapitel {
	/** Kennung für Verweise und Info-Symbole; bleibt, auch wenn sich der Titel ändert */
	id: string;
	titel: string;
	gruppe: Gruppe;
	fuer: readonly Zielgruppe[];
	/** Nur in Bereichen mit dieser Funktion (Profil) */
	funktion?: Feature;
	/** Wozu ist das da, wo finde ich es? Ein bis zwei Sätze. */
	einleitung: string;
	schritte?: string[];
	begriffe?: { wort: string; text: string }[];
	gutZuWissen?: string[];
	/** Kennungen verwandter Kapitel */
	siehe?: string[];
}

const ALLE_ROLLEN: AreaRole[] = ['verwaltung', 'bearbeiten', 'transport', 'lesen', 'werkstatt'];
const BEARBEITEN: AreaRole[] = ['verwaltung', 'bearbeiten'];
const LAGERN: AreaRole[] = ['verwaltung', 'bearbeiten', 'transport'];

const ALLE_FUNKTIONEN: Record<Feature, boolean> = {
	carriers: true,
	transports: true,
	customs: true
};

/** Kapitel in den Begriffen des Bereichs; Sätze zu Funktionen, die der Bereich nicht hat, entfallen. */
export function kapitel(
	B: Begriffe,
	f: Record<Feature, boolean> = ALLE_FUNKTIONEN,
	name = 'Bestand'
): Kapitel[] {
	const T = B.teil;
	const Tr = B.traeger;
	const A = B.aenderung;
	const P = B.projekt;
	return [
		{
			id: 'ueberblick',
			titel: `${name} im Überblick`,
			gruppe: 'Erste Schritte',
			fuer: ['alle'],
			einleitung: `${name} verwaltet, was ein Bereich hat, wo es steht und wohin es gebracht wird. Jeder Bereich hat eigene ${T.mehr}, ein eigenes Lager und eigene Rollen.`,
			schritte: [
				'Oben links stehen dein Bereich und deine Rolle. Hast du Rollen in mehreren Bereichen, wechselst du dort; die geöffnete Liste bleibt dabei offen, wenn es sie im anderen Bereich gibt. Hast du nur einen Bereich, öffnet Bestand ihn direkt (außer für System-Admins).',
				'Links (am Handy unten und unter „Mehr“) stehen die Seiten des Bereichs. Was du nicht darfst, siehst du nicht.',
				'Über jeder Seite zeigt der Pfad, wo du bist; ein Klick darauf führt zurück.',
				'Oben rechts findest du die Glocke mit Benachrichtigungen und das Menü mit Handbuch, Neuigkeiten, „Rückmeldung geben“, der Darstellung und „Abmelden“.'
			],
			begriffe: [
				{
					wort: 'Bereich',
					text: 'Ein getrennter Bestand mit eigenen Rollen, Einstellungen und Begriffen.'
				},
				{
					wort: 'Rolle',
					text: 'Was du in einem Bereich darfst: Nur lesen, Bearbeiten, Transport, Werkstatt oder Bereichsverwaltung. Deine Rollen im aktuellen Bereich stehen im Menü oben rechts.'
				},
				{
					wort: '„i“',
					text: 'Ein Klick auf das „i“ öffnet eine kurze Erklärung. Esc, ein zweiter Klick oder ein Klick daneben schließt sie.'
				}
			],
			gutZuWissen: [
				'**Rollen kommen aus der Anmeldung.** Fehlt dir etwas, wende dich an die IT.',
				'**Meldungen wie „Gespeichert.“** erscheinen unten in der Mitte. Erfolg verschwindet nach ein paar Sekunden, Fehler bleiben, bis du „Schließen“ wählst oder weiter tippst.',
				'**Bestand läuft auch als App:** Im Browser „Zum Startbildschirm hinzufügen“ bzw. „Installieren“ wählen. Ohne Verbindung zeigt Bestand eine Hinweisseite.'
			],
			siehe: ['handbuch', 'benachrichtigungen']
		},
		{
			id: 'handbuch',
			titel: 'Das Handbuch benutzen',
			gruppe: 'Erste Schritte',
			fuer: ['alle'],
			einleitung:
				'Das Handbuch zeigt die Kapitel für deine Rollen im gewählten Bereich. Du öffnest es im Menü oben rechts oder über „Mehr im Handbuch“ in einem „i“.',
			schritte: [
				'Tippe ins Suchfeld, um Kapitel nach einem Wort zu filtern.',
				'Mit „Alle Kapitel zeigen“ siehst du auch Kapitel für andere Rollen.',
				'Lieber geführt? „Führung starten“ im Menü oben rechts zeigt dir in wenigen Schritten die wichtigsten Stellen.',
				'Die Wörter im Handbuch sind die deines Bereichs. Hast du mehrere Bereiche, wählst du oben den Bereich.'
			],
			gutZuWissen: [
				'**Ein Link aus einem „i“ öffnet das Handbuch in einem neuen Tab,** damit deine Eingaben stehen bleiben.'
			]
		},
		{
			id: 'teile-finden',
			titel: `${T.mehr} finden und filtern`,
			gruppe: 'Bestand',
			fuer: ALLE_ROLLEN,
			einleitung: `Unter „${T.mehr}“ findest du alle ${T.mehr} des Bereichs. Ein Klick auf eine Zeile öffnet die Detailseite.`,
			schritte: [
				'Tippe Kennung oder Bezeichnung ins Suchfeld; die Liste passt sich beim Tippen an.',
				'Die Knöpfe darunter wählen den Status („Aktiv“, „Im Bestand“, „Außer Haus“, „Ausgesondert“, „Alle“) und auf Wunsch „Reparatur nötig“; die Zahl zeigt, wie viele es jeweils sind.',
				'Art und Schlagwort wählst du direkt (sind Schlagworte in Gruppen, je Gruppe eine Auswahl), Größe und Merkmal unter „Filter“. Gesetzte Filter stehen als Knöpfe über der Liste; ✕ entfernt einen, „Alle Filter zurücksetzen“ alle.',
				'„Sortieren“ ordnet nach Kennung, Bezeichnung oder zuletzt geändert. Lange Listen laden mit „Weitere … anzeigen“ nach.',
				'„Als CSV exportieren“ lädt die gefilterte Liste als Datei für Tabellen.'
			],
			begriffe: [
				{ wort: 'Kennung', text: 'Die Nummer, die auch auf dem Etikett steht.' },
				{ wort: 'im Bestand', text: 'Ist da und kann genutzt werden.' },
				{ wort: 'außer Haus', text: 'Ist gerade woanders, zum Beispiel ausgeliehen.' },
				{
					wort: 'ausgesondert',
					text: 'Wird nicht mehr genutzt. Die Liste blendet es aus; mit dem Filter Status „alle“ oder „ausgesondert“ siehst du es.'
				}
			],
			gutZuWissen: [
				'**Die Adresse enthält die Filter.** Du kannst sie teilen oder als Lesezeichen speichern.',
				'**Exporte werden protokolliert** (wer, welche Liste, welche Filter). Der Export steht unter „⋯“ neben „Sortieren“.'
			],
			siehe: ['teil-detail']
		},
		{
			id: 'teil-erfassen',
			titel: `${gross(ein(T, 'akk'))} erfassen`,
			gruppe: 'Bestand',
			fuer: BEARBEITEN,
			einleitung: `Neue ${T.mehr} legst du unter „${T.mehr}“ mit „+ ${T.ein} erfassen“ an.`,
			schritte: [
				'„Etikett und Foto“: Gibt es schon ein Etikett, trag dessen Nummer ein oder tippe auf „Scannen“. Sonst vergibt Bestand die nächste Kennung der Art. Füge auf Wunsch ein Foto hinzu – am Handy mit „Foto aufnehmen“, sonst mit „Foto wählen“ oder am PC durch Hineinziehen.',
				'„Was ist es?“: Wähle die Art – sie bestimmt die Kennung und welche Angaben gefragt sind – und trage Bezeichnung und Merkmale ein. Für Schlagworte tippst du den Anfang und übernimmst einen Vorschlag mit Enter oder per Klick; „Häufig“ zeigt die meistgenutzten.',
				'„Wo steht es?“: Trage den Ort ein oder scanne ihn; unter „Zuletzt“ stehen die letzten Orte auf diesem Gerät.',
				'Zustand, Status, Wert und Notiz stehen unter „Mehr“. Wähle „Erfassen“ – oder „Erfassen und nächstes“, wenn gleich das nächste folgt: Art, Ort und Schlagworte bleiben dann stehen.'
			],
			gutZuWissen: [
				'**Fotografiere nur den Gegenstand,** keine Personen. Bestand entfernt Ortsangaben und andere Metadaten aus Fotos.',
				'**Fehlt ein Schlagwort?** Wähle „… vorschlagen“: es gilt sofort, die Bereichsverwaltung ordnet es später ein.',
				'**Arten, Merkmale und Schlagworte** legt die Bereichsverwaltung unter „Einstellungen“ an.'
			],
			siehe: ['teil-detail', 'einstellungen']
		},
		{
			id: 'teil-detail',
			titel: 'Die Detailseite: Angaben, Foto und Verlauf',
			gruppe: 'Bestand',
			fuer: ALLE_ROLLEN,
			einleitung: `Die Detailseite zeigt oben Kennung und Status, links die Fotos, daneben die Karten „Wo“, „Eigenschaften“ und „Weitere Angaben“, rechts ${A.mehr} und den Verlauf.`,
			schritte: [
				`„Ändern“ an einer Karte öffnet „${T.ein} ändern“ beim passenden Feld (Rolle Bearbeiten).`,
				'Ein Klick auf ein Schlagwort zeigt die Liste mit allen, die es auch haben; auch der Ort ist ein Link.',
				'Unter dem großen Foto wählst du ein anderes; „＋“ lädt ein weiteres hoch, „Foto entfernen“ löscht das gezeigte nach Rückfrage (Rolle Bearbeiten, bis zu 8 Fotos).',
				'„Merken“ setzt den Eintrag auf eine Merkliste.',
				'„Etikett“ oben öffnet „Etikett drucken“: ein PDF mit Code zum Aufkleben (Rolle Bearbeiten).'
			],
			begriffe: [
				{ wort: 'Verlauf', text: 'Wer wann was geändert, bewegt oder gebucht hat.' },
				{ wort: 'Schlagworte', text: 'Freie Stichworte zum Wiederfinden.' }
			],
			gutZuWissen: [
				'**Namen im Verlauf werden entfernt,** wenn nach dem Geschäftsjahr des Eintrags zwei weitere volle Geschäftsjahre vergangen sind; der Eintrag selbst bleibt.'
			],
			siehe: ['merklisten', 'aenderungen']
		},
		{
			id: 'mengenartikel',
			titel: 'Mengenartikel und Mindestbestand',
			gruppe: 'Bestand',
			fuer: ALLE_ROLLEN,
			einleitung:
				'Mengenartikel sind Standardmaterial, das gezählt statt einzeln erfasst wird. Du findest sie unter „Mengenartikel“.',
			schritte: [
				'Mit „Mengenartikel anlegen“ legst du Art, Bezeichnung, Einheit und auf Wunsch einen Mindestbestand fest (Rolle Bearbeiten).',
				'Auf der Seite eines Mengenartikels wählst du unter „Buchen“ Zugang oder Abgang, das Fach und die Menge, dann „Buchen“.',
				'„Unter Mindestbestand“ zeigt, was nachbestellt werden sollte; der Balken zeigt den Bestand, der Strich den Mindestbestand.'
			],
			begriffe: [
				{ wort: 'Bestand', text: 'Die Summe über alle Fächer.' },
				{ wort: 'Mindestbestand', text: 'Fällt der Bestand darunter, gibt es einen Hinweis.' }
			],
			gutZuWissen: [
				'**Fällt der Bestand unter den Mindestbestand,** bekommt die Bereichsverwaltung einen Hinweis und, wenn Mail eingerichtet ist, eine Mail – je Mengenartikel höchstens einmal am Tag.',
				'**Buchen dürfen** Bearbeiten, Transport und Bereichsverwaltung.'
			]
		},
		{
			id: 'lager',
			titel: 'Das Lager lesen',
			gruppe: 'Lager',
			fuer: ALLE_ROLLEN,
			einleitung: f.carriers
				? `Unter „Lager“ siehst du, wie viele Plätze frei sind, welche ${Tr.mehr} bereitstehen und was außerhalb des Lagers ist – nach Ort gruppiert. Ein Lagerort öffnet seine Fächer.`
				: 'Unter „Lager“ siehst du, wie viele Plätze frei sind. Ein Lagerort öffnet seine Fächer.',
			schritte: [
				f.carriers
					? `Suche oben mit „Fach, ${Tr.ein} finden“ nach einer Fachbezeichnung oder Kennung; der Handscanner schreibt direkt hinein.`
					: 'Suche nach einer Fachbezeichnung.',
				'Öffne einen Lagerort. Bei einem Lagerblock siehst du alle Fächer als Kästchen: je Reihe eine Zeile, die Ebenen nebeneinander, die oberste zuerst. Die Farbe zeigt den Zustand, die Legende darüber erklärt sie. Am Handy und Tablet klappst du eine Reihe auf.',
				'Ein Klick auf ein Fach zeigt daneben (am Handy unten), was darin steht und was zuletzt bewegt wurde; „Fach öffnen“ zeigt alles. Mit der Tastatur wechselst du mit den Pfeiltasten das Fach.',
				'„Nur freie“, „Lose …“ oder „Gesperrt“ blenden die übrigen Fächer ab; im Feld „hervorheben“ findest du ein Fach über seine Bezeichnung. Am Handy öffnet die Lupe dieses Feld, und die Farben stehen aufklappbar unter der Liste.',
				...(f.carriers
					? [
							`Unten unter „${Tr.mehr} nach Typ“ steht je Typ, wie viele es gibt, wo sie sind und für wie viele noch Platz ist.`,
							`Unter „Außerhalb des Lagers“ führt ein Ort zu der Liste seiner ${Tr.mehr}; „Einlagern“ bei „Bereit zum Einlagern“ führt direkt zum Einlagern.`
						]
					: [])
			],
			begriffe: [
				{ wort: 'Lagerblock', text: 'Regal mit Reihen, Ebenen und nummerierten Fächern.' },
				{ wort: 'Fläche', text: 'Frei benannte Felder ohne Raster, zum Beispiel am Boden.' },
				{
					wort: 'Platz',
					text: f.carriers
						? `Ein Fach hat eine Fassung in Plätzen; ${ein(Tr)} belegt je nach Typ einen halben oder ganzen Platz oder mehr.`
						: 'Ein Fach hat eine Fassung in Plätzen.'
				},
				{ wort: 'überbelegt', text: 'Im Fach steht mehr, als die Fassung erlaubt.' },
				{ wort: 'gesperrt', text: 'In das Fach darf nichts eingelagert werden.' }
			],
			siehe: f.carriers ? ['einlagern', 'lager-einrichten'] : ['lager-einrichten']
		},
		{
			id: 'einlagern',
			titel: `${Tr.mehr} ein- und auslagern`,
			gruppe: 'Lager',
			fuer: LAGERN,
			funktion: 'carriers',
			einleitung:
				'Ein- und Auslagern geht auf der Detailseite, auf der Fachseite oder schneller unter „Scannen“.',
			schritte: [
				`Öffne ${der(Tr, 'akk')}. Die Seite zeigt, was zum Ort passt: im Lager „Auslagern“, sonst „Einlagern“.`,
				'Zum Einlagern trägst du das Fach ein und wählst „Einlagern“; zum Auslagern wählst du unter „Wohin“ das Ziel und „Auslagern“.',
				'Ist das Fach zu voll, fragt Bestand nach. „Trotzdem einlagern“ markiert es als überbelegt.',
				'„Als bereit zum Einlagern markieren“ zeigt dem Transport, was ins Lager soll.'
			],
			gutZuWissen: [
				'**Jede Bewegung steht im Verlauf** mit Name und Zeit.',
				'**Zwei gleichzeitige Buchungen** auf dasselbe Fach können die Fassung nicht unbemerkt überschreiten.'
			],
			siehe: ['scannen']
		},
		{
			id: 'scannen',
			titel: 'Scannen mit Handscanner, Kamera oder Tastatur',
			gruppe: 'Scannen',
			fuer: LAGERN,
			einleitung:
				'Unter „Scannen“ wählst du eine Aufgabe und scannst die Codes in der angezeigten Reihenfolge. Die Kachel nennt Zweck und Ablauf.',
			schritte: [
				'Wähle die Aufgabe, zum Beispiel „Status setzen“.',
				'Wähle „Handscanner“ oder „Kamera“. Im Handscanner-Modus bleibt das Eingabefeld immer bereit; der Scanner schließt mit Enter ab.',
				'Ohne Scanner tippst du den Code ein und drückst Enter.',
				'„Letzter Scan“ zeigt groß, was erkannt wurde: grün für erledigt, rot mit Grund für einen Fehler.'
			],
			begriffe: [
				...(f.carriers
					? [
							{ wort: 'Einlagern', text: `${Tr.ein}, dann Fach scannen.` },
							{ wort: 'Auslagern', text: `${Tr.ein}, dann Ziel scannen oder wählen.` },
							{ wort: 'Beladen', text: `${Tr.ein}, dann ${T.mehr} scannen.` },
							{ wort: 'Alles in einem', text: `${Tr.ein}, ${T.mehr}, dann Fach oder Ort.` }
						]
					: []),
				{ wort: 'Status setzen', text: `Status wählen, dann ${T.mehr} nacheinander scannen.` }
			],
			gutZuWissen: [
				'**Was du siehst, hängt von deiner Rolle ab.** Aufgaben, die du nicht darfst, fehlen.',
				'**Geteilter Handscanner:** „Person wechseln“ meldet dich ab, damit die nächste Person sich anmeldet.'
			]
		},
		{
			id: 'transport-anfragen',
			titel: 'Einen Transport anfragen',
			gruppe: 'Transporte',
			fuer: BEARBEITEN,
			funktion: 'transports',
			einleitung: `Mit einer Anfrage bittest du den Transport, ${Tr.mehr} oder ${T.mehr} an einen Ort oder ins Lager zu bringen.`,
			schritte: [
				'Wähle unter „Transporte“ „Transport anfragen“ – oder auf einer Detailseite bzw. einer Merkliste „Transport anfragen“, dann sind die Kennungen schon eingetragen.',
				'Scanne oder tippe die Kennungen ins Feld, jeweils mit Enter (höchstens 50). Bestand prüft jede sofort und zeigt, wo sie jetzt ist; mit „Entfernen“ nimmst du eine wieder heraus.',
				'Wähle „An einen Ort“ mit dem Ort oder „Ins Lager“. Zuletzt gewählte Orte stehen als Knöpfe darunter.',
				`Wähle „Fester Termin“ oder „Zeitraum“ und gib Datum und Uhrzeit an („Heute“, „Morgen“ und gängige Uhrzeiten gehen per Knopf), auf Wunsch ${ein(P, 'akk')} und eine Bemerkung.`,
				'Prüfe die Zusammenfassung und wähle „Anfragen“.'
			],
			begriffe: [
				{ wort: 'angefragt', text: 'Wartet auf die Antwort des Transports.' },
				{ wort: 'bestätigt', text: 'Der Transport kommt zum Termin.' },
				{ wort: 'unter Vorbehalt', text: 'Zugesagt, aber noch nicht sicher.' },
				{
					wort: 'anderer Termin vorgeschlagen',
					text: 'Du nimmst ihn mit „Vorschlag annehmen“ an oder ziehst die Anfrage zurück.'
				},
				{ wort: 'erledigt', text: 'Der Transport ist abgeschlossen.' }
			],
			gutZuWissen: [
				'**Du bekommst einen Hinweis,** sobald der Transport antwortet. Schlägt er einen anderen Termin vor, steht der Transport in der Liste oben unter „Wartet auf dich“.',
				'**„steht auch in Transport …“** zeigt, dass dieselbe Kennung schon in einem anderen offenen Transport steht. Anfragen geht trotzdem.',
				'**„Anfrage zurückziehen“** geht, solange der Transport nicht erledigt ist; Bestand fragt vorher nach.'
			],
			siehe: ['transport-antworten']
		},
		{
			id: 'transport-antworten',
			titel: 'Transporte beantworten und erledigen',
			gruppe: 'Transporte',
			fuer: ['transport'],
			funktion: 'transports',
			einleitung:
				'Als Transport siehst du unter „Transporte“ alle Anfragen und antwortest auf der Seite eines Transports.',
			schritte: [
				'Neue Anfragen stehen oben in der Liste unter „Wartet auf dich“; sonst öffnest du den Transport aus der Liste oder der Woche.',
				'Wähle unter „Antworten“ „Bestätigen“, „Unter Vorbehalt“, „Anderen Termin vorschlagen“ (mit Datum und Uhrzeit) oder „Erledigt“.',
				'Schreib bei Bedarf eine Notiz und wähle „Antwort senden“.',
				`Unter „Stapler-Aufträge“ holst bzw. bringst du die ${Tr.mehr} eines bestätigten Transports per Scan.`
			],
			begriffe: [
				{
					wort: 'Woche',
					text: 'Ansicht aller Transporte einer Woche nach Tagen; am Handy wählst du den Tag oben im Streifen.'
				},
				{
					wort: 'Filter',
					text: '„Offen“, „Wartet auf Antwort“ (angefragt oder Vorschlag offen), „Bestätigt“ und „Abgeschlossen“; „nur meine Anfragen“ lässt sich dazuschalten.'
				},
				{
					wort: 'Stapler-Auftrag',
					text: `${gross(ein(Tr, 'akk'))} aus dem Regal holen oder ins Regal bringen; sind alle erledigt, ist der Transport erledigt.`
				}
			],
			gutZuWissen: ['**Die anfragende Person bekommt zu jeder Antwort einen Hinweis.**'],
			siehe: ['transport-anfragen', 'scannen']
		},
		{
			id: 'merklisten',
			titel: 'Merklisten anlegen und teilen',
			gruppe: 'Sammeln und Belege',
			fuer: ALLE_ROLLEN,
			einleitung: `Mit „Merken“ sammelst du ${T.mehr}, ${Tr.mehr} und Mengenartikel auf einer Liste, zum Beispiel für eine Planung oder einen Transport.`,
			schritte: [
				'Wähle auf einer Detailseite „Merken“ und die Liste – oder lege unter „Merklisten“ mit „Neue Liste“ eine an.',
				'Öffne die Liste. „Drucken“ druckt sie; „Transport anfragen“ übernimmt die Einträge in eine Anfrage.',
				'Bei eigenen Listen teilst du unter „Liste ändern“ mit „Mit allen im Bereich teilen“, benennst sie um oder löschst sie mit „Liste löschen“ nach Rückfrage.'
			],
			gutZuWissen: [
				'**Eigene Listen siehst nur du,** bis du sie teilst.',
				'**Listen werden 12 Monate nach der letzten Änderung gelöscht.**'
			],
			siehe: ['belege']
		},
		{
			id: 'belege',
			titel: 'Lieferschein und Warenliste erstellen',
			gruppe: 'Sammeln und Belege',
			fuer: BEARBEITEN,
			einleitung:
				'Aus einer Merkliste erstellst du unter „Beleg erstellen (PDF)“ einen Lieferschein und, wenn der Bereich das nutzt, eine Zoll-Warenliste.',
			schritte: [
				'Öffne die Merkliste und klappe „Beleg erstellen (PDF)“ auf.',
				'Wähle die Art, trage auf Wunsch Empfänger und Zweck ein und prüfe das Datum.',
				'„PDF erstellen“ lädt den Beleg.'
			],
			gutZuWissen: [
				'**Empfänger und Zweck werden nicht gespeichert,** sie stehen nur im PDF.',
				'**Den Absender im Kopf** legt die Bereichsverwaltung unter „Einstellungen“ fest.'
			]
		},
		{
			id: 'aenderungen',
			titel: `${A.mehr} anlegen und bearbeiten`,
			gruppe: 'Werkstatt',
			fuer: ['verwaltung', 'bearbeiten', 'werkstatt', 'lesen', 'transport'],
			einleitung: `Mit ${ein(A, 'dat')} sagst du der Werkstatt, was an ${ein(T, 'dat')} zu tun ist. Unter „${A.mehr}“ siehst du alle offenen.`,
			schritte: [
				`Öffne ${der(T, 'akk')} und wähle „${A.ein} anlegen“ (Rolle Bearbeiten).`,
				'Füge zuerst auf Wunsch ein Foto hinzu: „Foto wählen“, am Handy und Tablet auch „Foto aufnehmen“.',
				'Auf dem Foto setzt du Nummern, Kreise, Pfeile oder Striche mit dem Stift in Rot oder Gelb und schreibst zu jeder Nummer einen Text. „Vollbild“ zeigt das Foto groß (am Handy praktisch), „Fertig“ oder Esc kehrt zurück. „Rückgängig“ nimmt die letzte Markierung zurück, „Alles entfernen“ alle (nach Rückfrage). Ohne Zeichnen genügen die Texte.',
				'Beschreibe dann unter „Was ist zu tun?“ die Arbeit, wähle die Dringlichkeit und wähle „Anlegen und an die Werkstatt senden“.',
				'Den Status „in Arbeit“ und „erledigt“ setzen Werkstatt, Bearbeiten und Bereichsverwaltung.',
				`In der Liste „${A.mehr}“ wählst du oben den Status (mit Anzahl); „nur meine“ zeigt, was du angelegt hast.`
			],
			begriffe: [
				{ wort: 'offen', text: 'Noch nicht begonnen.' },
				{ wort: 'in Arbeit', text: 'Die Werkstatt arbeitet daran.' },
				{ wort: 'erledigt', text: 'Fertig.' }
			],
			gutZuWissen: [
				'**Die Werkstatt bekommt einen Hinweis** und, wenn hinterlegt, eine Mail an ihr Postfach.',
				`**Wer ${der(A, 'akk')} angelegt hat,** erfährt jede Statusänderung.`
			]
		},
		{
			id: 'traeger',
			titel: `${Tr.mehr} und ihre Typen`,
			gruppe: 'Bereich einrichten',
			fuer: ['verwaltung'],
			funktion: 'carriers',
			einleitung: `Unter „${Tr.mehr}“ legst du Typen mit Größe und auf Wunsch Tragfähigkeit an und erzeugst ${Tr.mehr} als Serie.`,
			schritte: [
				'Lege unter „Typ anlegen“ Name, Größe in Plätzen und auf Wunsch Maße und Tragfähigkeit fest.',
				`Unter „${Tr.mehr} als Serie anlegen“ wählst du Typ, Vorsilbe und den Nummernbereich.`,
				'Drucke die Etiketten von der Seite des Eintrags oder des Fachs.',
				`In der Liste filtern „Im Lager“, „Außerhalb“ und „Bereit zum Einlagern“ (mit Anzahl); ein Klick auf eine Typ-Karte zeigt nur diesen Typ.`
			],
			siehe: ['lager-einrichten']
		},
		{
			id: 'lager-einrichten',
			titel: 'Das Lager einrichten',
			gruppe: 'Bereich einrichten',
			fuer: ['verwaltung'],
			einleitung:
				'Unter „Lager › Lager einrichten“ legst du Lagerblöcke mit nummerierten Fächern und Flächen mit frei benannten Feldern an.',
			schritte: [
				'Wähle „Lagerblock anlegen“: Bezeichnung, Reihen, Ebenen und Plätze je Ebene.',
				'Lege unter „Bezeichnung der Fächer“ fest, wie die Fächer heißen; die Vorschau zeigt Beispiele.',
				'Bestimme Fassung und Art der Fächer, dann „Vorschau“ und „Lagerblock anlegen“.',
				'Für eine Fläche wählst du „Fläche anlegen“ und schreibst die Felder untereinander.'
			],
			begriffe: [
				{ wort: 'Fassung', text: 'Wie viele Plätze ein Fach hat.' },
				{
					wort: 'Art der Fächer',
					text: f.carriers
						? `Was im Fach stehen darf: nur ${Tr.mehr}, lose ${T.mehr}, beides oder Mengenartikel. Welche Typen von ${mehrDativ(Tr)} erlaubt sind, legst du auf der Seite des Lagerorts unter „Zulässige Typen“ fest.`
						: `Was im Fach stehen darf, zum Beispiel lose ${T.mehr} oder Mengenartikel.`
				}
			],
			gutZuWissen: [
				'**Mehrere Fächer eines Lagerorts änderst du gemeinsam** auf der Seite des Lagerorts unter „Fächer gemeinsam ändern“.',
				'**Das Einrichten wird protokolliert.**'
			]
		},
		{
			id: 'einstellungen',
			titel: 'Einstellungen des Bereichs',
			gruppe: 'Bereich einrichten',
			fuer: ['verwaltung'],
			einleitung:
				'Unter „Einstellungen“ legst du fest, was man beim Erfassen auswählen kann, wohin Dinge gebracht werden, wie Belege aussehen und wie die Dinge im Bereich heißen. Die Übersicht zeigt oben, was noch nicht eingerichtet ist, darunter je Thema eine Kachel.',
			schritte: [
				'„Erfassen“: Arten mit Kennung und Größe, Merkmale mit Werten, Schlagworte, Prüfstatus.',
				'„Wohin es geht“: Orte außerhalb.',
				'„Belege und Mails“: Absender der Belege und Postfach der Werkstatt.',
				`„Bezeichnungen“: wie ${T.mehr}, ${Tr.mehr} und ${A.mehr} in diesem Bereich heißen, dazu die Kennfarbe des Bereichs.`,
				'In den Listen öffnet ein Klick auf eine Zeile „Ändern“ – am PC rechts daneben; „+ … anlegen“ oben rechts nutzt dieselbe Fläche.'
			],
			gutZuWissen: [
				'**Änderungen gelten sofort für alle im Bereich.**',
				'**Die Kennfarbe** erscheint als Balken neben dem Bereich im Kopf, in der Bereichsauswahl und als Streifen unter dem Kopf. Ist sie zu hell, schlägt Bestand eine dunklere vor.',
				'**Schlagworte** haben eine eigene Seite: Gruppen (je Gruppe ein Filter in der Liste), Vorschläge aus dem Erfassen zum Übernehmen und „Zusammenführen“ für doppelte.',
				'**Werte eines Merkmals** ordnest du mit ↑ und ↓; darunter siehst du, wie sie beim Erfassen erscheinen.',
				'**Nicht mehr benötigte Einträge** blendest du mit „Zur Auswahl anbieten“ aus; gelöscht wird nichts, damit alte Einträge lesbar bleiben.'
			]
		},
		{
			id: 'projekte',
			titel: `${P.mehr} und Termine`,
			gruppe: 'Bestand',
			fuer: ALLE_ROLLEN,
			einleitung: `${P.mehr} kommen aus dem Terminplan. Unter „${P.mehr}“ siehst du sie mit ihren nächsten Terminen.`,
			schritte: [
				'Suche nach Titel oder Untertitel – die Liste filtert beim Tippen; „Mit beendeten“ zeigt auch ältere.',
				`Was noch nicht im Terminplan steht, legt die Bereichsverwaltung mit „${P.ein} von Hand anlegen“ an.`,
				`Steht es später im Terminplan, führt sie beide auf der Seite des Eintrags mit „Zusammenführen“ zusammen.`
			]
		},
		{
			id: 'verwaltung',
			titel: 'Bereiche, Rollen und Begriffe verwalten',
			gruppe: 'Verwaltung',
			fuer: ['admin'],
			einleitung:
				'Unter „Verwaltung“ richten System-Admins Bestand für alle ein. Inhalte eines Bereichs sehen sie nur mit einer eigenen Rolle dort.',
			schritte: [
				'„Bereiche“: anlegen, Profile wählen, aktiv schalten.',
				'„Rollen“: einer Entra-Gruppe in einem Bereich eine Rolle geben. Neue Zuordnungen gelten ab der nächsten Anmeldung, entfernte sofort.',
				`„Begriffe“: wie ${P.mehr} in allen Bereichen heißen.`,
				'„Darstellung“: Akzentfarbe für Knöpfe und Links in der ganzen App. Reicht der Kontrast nicht, schlägt Bestand eine passende Farbe vor. Dazu ein eigenes Logo für den Kopf: am besten ein PNG mit transparentem Hintergrund, höchstens 2 MB. Nach dem Hochladen dauert es ein paar Sekunden, bis es erscheint. Unter „Anmeldeseite“ legst du Überschrift, Satz und eine Mailadresse für Fragen zum Zugang fest; die Seite ist ohne Anmeldung sichtbar. Unter „Name der Anwendung“ änderst du den Namen im Kopf, im Browser-Tab, in Mails und unter dem App-Symbol.',
				'„Terminplan“: Abrufe und Feldzuordnung der Schnittstelle.'
			],
			gutZuWissen: [
				'**Jede Änderung an Rechten steht im Protokoll.**',
				'**Der Notfallzugang** wird nur auf dem Server eingerichtet und ist für die IT.'
			]
		},
		{
			id: 'protokoll-rueckmeldungen',
			titel: 'Protokoll und Rückmeldungen',
			gruppe: 'Verwaltung',
			fuer: ['admin'],
			einleitung:
				'Das Protokoll zeigt, wer wann was getan hat. Unter „Rückmeldungen“ stehen Fehler und Ideen aus „Rückmeldung geben“.',
			schritte: [
				'Öffne „Verwaltung › Protokoll“; „Ältere Einträge“ blättert zurück.',
				'Öffne „Verwaltung › Rückmeldungen“: offene stehen oben, mit Name, Zeit, Version und Seite.',
				'Klicke auf das Bild, um es groß zu sehen; „Technische Angaben“ klappt Browser, Gerät und letzte Fehler auf, „Angaben kopieren“ übernimmt sie ohne Namen.',
				'„Als erledigt markieren“ bzw. „Wieder öffnen“ ändert den Stand; „Löschen“ löscht nach Rückfrage.'
			],
			gutZuWissen: [
				'**Protokolleinträge werden nach 365 Tagen gelöscht,** erledigte Rückmeldungen nach 90 Tagen.',
				'**Zu neuen Rückmeldungen gibt es einen Hinweis** ohne Inhalt.'
			]
		},
		{
			id: 'benachrichtigungen',
			titel: 'Benachrichtigungen und Push',
			gruppe: 'Konto und Hilfe',
			fuer: ['alle'],
			einleitung:
				'Die Glocke oben rechts zeigt Hinweise, die dich betreffen. Ein Klick auf einen Hinweis öffnet die Seite dazu.',
			schritte: [
				'Öffne die Glocke; ungelesene Hinweise sind mit „neu“ markiert.',
				'„Alle als gelesen markieren“ leert die Zahl an der Glocke.',
				'Unter „Push auf diesem Gerät“ wählst du, wie lange, und „Push einschalten“. „Testhinweis senden“ prüft es.'
			],
			begriffe: [
				{
					wort: 'nur bis zum Abmelden',
					text: 'Für geteilte Geräte wie Handscanner: Push endet mit dem Abmelden.'
				}
			],
			gutZuWissen: [
				'**Hinweise enthalten keine Inhalte und keine Namen,** nur einen kurzen Satz wie „Neuigkeiten zu …“ mit Link.',
				'**Gelesene Hinweise werden nach 90 Tagen gelöscht,** alle anderen nach 365 Tagen.'
			]
		},
		{
			id: 'darstellung',
			titel: 'Darstellung: hell, dunkel oder automatisch',
			gruppe: 'Konto und Hilfe',
			fuer: ['alle'],
			einleitung:
				'Im Menü oben rechts wählst du unter „Darstellung“, ob Bestand hell, dunkel oder wie dein Gerät aussieht.',
			schritte: [
				'Öffne das Menü oben rechts.',
				'Wähle „Automatisch“, „Hell“ oder „Dunkel“. Die Wahl gilt sofort.'
			],
			begriffe: [
				{
					wort: 'Automatisch',
					text: 'Folgt der Einstellung deines Geräts, zum Beispiel nachts dunkel.'
				}
			],
			gutZuWissen: [
				'**Die Wahl wird in deinem Konto gespeichert** und gilt auf allen Geräten, auf denen du angemeldet bist; auf einem geteilten Handscanner gilt jeweils die Wahl der angemeldeten Person.',
				'**Vor der Anmeldung** gilt immer „Automatisch“.'
			]
		},
		{
			id: 'rueckmeldung',
			titel: 'Rückmeldung geben und Neuigkeiten lesen',
			gruppe: 'Konto und Hilfe',
			fuer: ['alle'],
			einleitung:
				'Über „Rückmeldung geben“ im Menü oben rechts schickst du der IT einen Fehler oder eine Idee, ohne die Seite zu verlassen. Unter „Neuigkeiten“ steht, was sich geändert hat.',
			schritte: [
				'Wähle „Etwas klappt nicht“ oder „Ich habe eine Idee“.',
				'Beschreibe, was du tun wolltest, was passiert ist und was du erwartet hast.',
				'Füge bei Bedarf einen Screenshot hinzu: am PC „Diesen Tab aufnehmen“, sonst „Bild einfügen oder wählen“.',
				'Tippe die Felder an, die schwarz werden sollen, wenn man Namen oder Daten anderer sieht.',
				'„Senden“ schickt die Rückmeldung ab.'
			],
			gutZuWissen: [
				'**Die IT sieht deinen Namen,** die Seite, von der du kommst, und die Version.',
				'**Technische Angaben** wie Browser und Fenstergröße gehen mit, wenn du sie nicht abwählst; unter „Was genau?“ siehst du sie vorher.',
				'**Steht auf einer Fehlerseite eine Fehlernummer,** schick gleich eine Rückmeldung; die Nummer geht mit.',
				'**„neu“ am Menü** zeigt, dass es Neuigkeiten gibt, die du auf diesem Gerät noch nicht gelesen hast.'
			]
		}
	];
}

/** Sichtbar für jemanden mit diesen Rollen im Bereich (und ggf. System-Admin)? */
export function sichtbar(
	k: Kapitel,
	rollen: ReadonlySet<AreaRole>,
	admin: boolean,
	funktionen: Record<Feature, boolean> | null
): boolean {
	if (k.funktion && funktionen && !funktionen[k.funktion]) return false;
	return k.fuer.some((z) => z === 'alle' || (z === 'admin' ? admin : rollen.has(z)));
}
