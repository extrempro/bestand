/**
 * Handbuch in der App (docs/handbuch-regeln.md): Kapitel je Rolle mit festem Aufbau –
 * Einleitung (ein bis zwei Sätze), „So geht's“, „Begriffe“, „Gut zu wissen“. Seit 0.59.0 kurz
 * gehalten (Grenzen im Test) und je Kapitel eine eigene Seite unter /handbuch/<kennung>.
 *
 * Die Kapitel sind Funktionen der Begriffe des Bereichs, weil jeder Bereich seine Dinge
 * selbst benennt. Fachbegriffe eines Betreibers stehen nie hier (CLAUDE.md, Projektregel).
 * Knöpfe und Menüpunkte wörtlich und in „Anführungszeichen“.
 */
import { datumWort, der, ein, gross, type Begriffe } from './begriffe.ts';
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

/** Alle Rollen außer Gast (Gäste haben seit 0.66.0 ein eigenes Kapitel) */
const OHNE_GAST: AreaRole[] = ['verwaltung', 'bearbeiten', 'transport', 'lesen', 'werkstatt'];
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
	const G = B.gruppe;
	const P = B.projekt;
	return [
		{
			id: 'ueberblick',
			titel: `${name} im Überblick`,
			gruppe: 'Erste Schritte',
			fuer: ['alle'],
			einleitung: `${name} verwaltet, was ein Bereich hat, wo es steht und wohin es gebracht wird. Jeder Bereich hat eigene ${T.mehr}, ein eigenes Lager und eigene Rollen.`,
			schritte: [
				'Oben links stehen dein Bereich und deine Rolle; hast du mehrere Bereiche, wechselst du dort.',
				'Links (am Handy unten und unter „Mehr“) stehen die Seiten des Bereichs. Was du nicht darfst, siehst du nicht.',
				'Der Pfad über jeder Seite zeigt, wo du bist; ein Klick darauf führt zurück.',
				'Oben rechts sind die Glocke und das Menü mit Handbuch, Neuigkeiten, „Rückmeldung geben“, „Führung starten“ und „Abmelden“.'
			],
			begriffe: [
				{
					wort: 'Rolle',
					text: 'Was du in einem Bereich darfst: Nur lesen, Bearbeiten, Transport, Werkstatt oder Bereichsverwaltung.'
				},
				{
					wort: '„i“',
					text: 'Öffnet eine kurze Erklärung; „Mehr im Handbuch“ darin führt zum passenden Kapitel.'
				}
			],
			gutZuWissen: [
				'**Rollen vergibt die Bereichsverwaltung** deines Bereichs. Fehlt dir etwas, frag sie.',
				'**Meldungen wie „Gespeichert.“** erscheinen unten; Fehler bleiben stehen, bis du sie schließt.',
				`**${name} läuft auch als App:** im Browser „Zum Startbildschirm hinzufügen“ bzw. „Installieren“ wählen.`,
				'**Im Handbuch** findest du über die Suche jedes Kapitel, auch die für andere Rollen.'
			],
			siehe: ['konto']
		},
		{
			id: 'teile-finden',
			titel: `${T.mehr} finden und filtern`,
			gruppe: 'Bestand',
			fuer: OHNE_GAST,
			einleitung: `Unter „${T.mehr}“ findest du alle ${T.mehr} des Bereichs. Ein Klick auf eine Zeile öffnet die Detailseite.`,
			schritte: [
				'Tippe Kennung oder Bezeichnung ins Suchfeld; die Liste passt sich beim Tippen an.',
				'Gesucht wird auch in Art, Schlagworten und Merkmalen. Mehrere Wörter grenzen weiter ein, die Reihenfolge ist egal.',
				'Die Knöpfe darunter wählen den Status; die Zahl zeigt, wie viele es sind.',
				`Art und Schlagwort wählst du direkt, ${P.ein} und weitere Merkmale unter „Filter“. ✕ entfernt einen Filter.`,
				'„Sortieren“ ordnet die Liste; unter „⋯“ daneben exportierst du sie als CSV.',
				`„${G.mehr}“ oben zeigt, was zusammengehört, mit Nummer wie „1/8“. Mit der Rolle Bearbeiten legst du sie dort an.`
			],
			begriffe: [
				{ wort: 'Kennung', text: 'Die Nummer, die auch auf dem Etikett steht.' },
				{ wort: 'außer Haus', text: 'Ist gerade woanders, zum Beispiel ausgeliehen.' },
				{
					wort: 'ausgesondert',
					text: 'Wird nicht mehr genutzt und ist ausgeblendet; Status „Alle“ zeigt es.'
				}
			],
			gutZuWissen: [
				'**Die Adresse enthält die Filter.** Du kannst sie teilen oder als Lesezeichen speichern.',
				'**Exporte werden protokolliert** (wer, welche Liste, welche Filter).'
			],
			siehe: ['teil-detail']
		},
		{
			id: 'gast-ansicht',
			titel: `Als Gast: ${T.mehr} ansehen`,
			gruppe: 'Bestand',
			fuer: ['gast'],
			einleitung: `Als Gast siehst du die ${T.mehr} dieses Bereichs mit Angaben, Schlagworten und Fotos. Ändern kannst du nichts.`,
			schritte: [
				'Tippe Kennung oder Bezeichnung ins Suchfeld; die Liste passt sich beim Tippen an.',
				'Status, Art und Schlagwort grenzen die Liste ein. ✕ entfernt einen Filter.',
				'Ein Klick auf eine Zeile öffnet die Detailseite mit allen Angaben und Fotos.',
				'Dein Passwort änderst du im Menü oben rechts unter „Passwort ändern“.'
			],
			gutZuWissen: [
				'**Ort, Verlauf und Namen anderer Personen** sind für Gäste nicht sichtbar.',
				'**Dein Zugang endet** zu dem Datum, das die Bereichsverwaltung festgelegt hat.'
			],
			siehe: ['konto']
		},
		{
			id: 'teil-erfassen',
			titel: `${gross(ein(T, 'akk'))} erfassen`,
			gruppe: 'Bestand',
			fuer: BEARBEITEN,
			einleitung: `Neue ${T.mehr} legst du unter „${T.mehr}“ mit „+ ${T.ein} erfassen“ an.`,
			schritte: [
				'„Etikett und Foto“: Nummer eines vorhandenen Etiketts eintragen oder scannen, sonst vergibt das System die nächste Kennung. Auf Wunsch ein Foto dazu.',
				'„Was ist es?“: Art wählen, Bezeichnung und Merkmale eintragen. Schlagworte übernimmst du aus den Vorschlägen.',
				`Unter „${P.ein}“ wählst du, wofür es gedacht ist; mehrere sind möglich.`,
				'„Wo steht es?“: Ort eintragen oder scannen; „Zuletzt“ zeigt die letzten Orte.',
				`„Erfassen“ speichert; „Erfassen und nächstes“ behält Art, Ort, Schlagworte und ${P.mehr} für das nächste.`
			],
			gutZuWissen: [
				'**Fotografiere nur den Gegenstand,** keine Personen. Ortsangaben und andere Metadaten werden entfernt.',
				'**Fehlt ein Schlagwort?** Wähle „… vorschlagen“: es gilt sofort, die Bereichsverwaltung ordnet es später ein.'
			],
			siehe: ['teil-detail', 'einstellungen']
		},
		{
			id: 'teil-detail',
			titel: 'Die Detailseite: Angaben, Foto und Verlauf',
			gruppe: 'Bestand',
			fuer: OHNE_GAST,
			einleitung: `Die Detailseite zeigt Kennung, Status, Fotos und alle Angaben, dazu ${A.mehr} und den Verlauf.`,
			schritte: [
				'„Ändern“ an einer Karte öffnet das passende Feld (Rolle Bearbeiten).',
				'Ein Klick auf ein Schlagwort oder den Ort zeigt alle, die es auch haben.',
				'Unter dem großen Foto wählst du ein anderes; „＋“ lädt bis zu 8 Fotos hoch.',
				'„Merken“ setzt den Eintrag auf eine Merkliste, „Etikett“ erstellt ein PDF zum Aufkleben.'
			],
			begriffe: [{ wort: 'Verlauf', text: 'Wer wann was geändert, bewegt oder gebucht hat.' }],
			gutZuWissen: [
				'**Namen im Verlauf werden entfernt,** wenn nach dem Geschäftsjahr des Eintrags zwei weitere volle Geschäftsjahre vergangen sind.'
			],
			siehe: ['merklisten', 'aenderungen']
		},
		{
			id: 'mengenartikel',
			titel: 'Mengenartikel und Mindestbestand',
			gruppe: 'Bestand',
			fuer: OHNE_GAST,
			einleitung:
				'Mengenartikel sind Material, das gezählt statt einzeln erfasst wird. Du findest es unter „Mengenartikel“.',
			schritte: [
				'„Mengenartikel anlegen“: Art, Bezeichnung, Einheit und auf Wunsch Mindestbestand (Rolle Bearbeiten).',
				'Auf der Seite eines Mengenartikels wählst du unter „Buchen“ Zugang oder Abgang, Fach und Menge.',
				'„Unter Mindestbestand“ zeigt, was nachbestellt werden sollte.'
			],
			gutZuWissen: [
				'**Fällt der Bestand unter den Mindestbestand,** bekommt die Bereichsverwaltung höchstens einmal am Tag einen Hinweis.'
			]
		},
		{
			id: 'projekte',
			titel: `${P.mehr} und Termine`,
			gruppe: 'Bestand',
			fuer: OHNE_GAST,
			einleitung: `${P.mehr} kommen aus dem Terminplan. Unter „${P.mehr}“ siehst du sie mit ihren nächsten Terminen.`,
			schritte: [
				'Suche nach Titel oder Kürzel; „Mit beendeten“ zeigt auch ältere.',
				`Die Seite zeigt je Bereich, wie viele ${T.mehr} dazugehören; ein Klick öffnet die Liste.`,
				`Die Bereichsverwaltung legt dort „Kürzel und ${datumWort(P)}“ fest. Das Kürzel steht in Listen und auf Etiketten.`,
				`Fehlt etwas im Terminplan, legt die Bereichsverwaltung es mit „${P.ein} von Hand anlegen“ an und führt es später mit „Zusammenführen“ zusammen.`
			]
		},
		{
			id: 'lager',
			titel: 'Das Lager lesen',
			gruppe: 'Lager',
			fuer: OHNE_GAST,
			einleitung: f.carriers
				? `Unter „Lager“ siehst du freie Plätze, bereitstehende ${Tr.mehr} und was außerhalb ist. Ein Lagerort öffnet seine Fächer.`
				: 'Unter „Lager“ siehst du, wie viele Plätze frei sind. Ein Lagerort öffnet seine Fächer.',
			schritte: [
				f.carriers
					? `„Fach, ${Tr.ein} finden“ sucht nach Fach oder Kennung, auch nur nach der Nummer; der Handscanner schreibt direkt hinein.`
					: 'Das Suchfeld findet ein Fach über seine Bezeichnung.',
				'Ein Lagerblock zeigt jedes Fach als Kästchen, je Reihe eine Zeile; die Farbe zeigt den Zustand, die Legende erklärt sie.',
				'Ein Klick auf ein Fach zeigt unten, was darin steht und liegt; „Fach öffnen“ zeigt alles, Esc oder ✕ schließt.',
				'„Nur freie“, „Lose …“ oder „Gesperrt“ blenden die übrigen Fächer ab.',
				...(f.carriers
					? [`„${Tr.mehr} nach Typ“ zeigt je Typ, wie viele es gibt und wofür noch Platz ist.`]
					: [])
			],
			begriffe: [
				{ wort: 'Lagerblock', text: 'Regal mit Reihen, Ebenen und nummerierten Fächern.' },
				{ wort: 'Fläche', text: 'Frei benannte Felder ohne Raster, zum Beispiel am Boden.' },
				{
					wort: 'Fassung',
					text: f.carriers
						? `Wie viele Plätze ein Fach hat; ${ein(Tr)} belegt je nach Typ einen halben, ganzen oder mehr.`
						: 'Wie viele Plätze ein Fach hat.'
				},
				{ wort: 'überbelegt', text: 'Im Fach steht mehr, als die Fassung erlaubt.' }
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
				`Öffne ${der(Tr, 'akk')}: im Lager steht „Auslagern“, sonst „Einlagern“.`,
				'Zum Einlagern Fach eintragen und „Einlagern“; zum Auslagern Ziel unter „Wohin“ wählen und „Auslagern“.',
				'„Als bereit zum Einlagern markieren“ zeigt dem Transport, was ins Lager soll.'
			],
			gutZuWissen: [
				'**Ist das Fach zu voll,** kommt eine Rückfrage; „Trotzdem einlagern“ markiert es als überbelegt.',
				'**Jede Bewegung steht im Verlauf** mit Name und Zeit.'
			],
			siehe: ['scannen']
		},
		{
			id: 'scannen',
			titel: 'Scannen mit Handscanner, Kamera oder Tastatur',
			gruppe: 'Scannen',
			fuer: LAGERN,
			einleitung:
				'Unter „Scannen“ wählst du eine Aufgabe und scannst die Codes in der angezeigten Reihenfolge.',
			schritte: [
				'Wähle die Aufgabe; die Kachel nennt Zweck und Ablauf.',
				'Wähle „Handscanner“ oder „Kamera“; ohne Scanner tippst du den Code ein und drückst Enter.',
				'„Letzter Scan“ zeigt groß, was erkannt wurde: grün erledigt, rot mit Grund.'
			],
			begriffe: [
				...(f.carriers
					? [
							{ wort: 'Einlagern', text: `${Tr.ein}, dann Fach scannen.` },
							{ wort: 'Beladen', text: `${Tr.ein}, dann ${T.mehr} scannen.` }
						]
					: []),
				{ wort: 'Status setzen', text: `Status wählen, dann ${T.mehr} nacheinander scannen.` }
			],
			gutZuWissen: [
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
				'„Transport anfragen“ unter „Transporte“, auf einer Detailseite oder einer Merkliste.',
				'Kennungen scannen oder eintippen, jeweils mit Enter (höchstens 50).',
				'„An einen Ort“ oder „Ins Lager“ wählen.',
				`Termin oder Zeitraum angeben, auf Wunsch ${ein(P, 'akk')} und eine Bemerkung, dann „Anfragen“.`
			],
			begriffe: [
				{ wort: 'unter Vorbehalt', text: 'Zugesagt, aber noch nicht sicher.' },
				{
					wort: 'anderer Termin vorgeschlagen',
					text: 'Annehmen mit „Vorschlag annehmen“ oder die Anfrage zurückziehen.'
				}
			],
			gutZuWissen: [
				'**Du bekommst einen Hinweis,** sobald der Transport antwortet.',
				`**Fehlt etwas aus ${ein(G, 'dat')}?** Dann erscheint ein Hinweis; „Fehlende hinzufügen“ ergänzt den Rest. Anfragen geht auch so.`,
				'**„Anfrage zurückziehen“** geht, solange der Transport nicht erledigt ist.'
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
				'Unter „Transporte“ siehst du alle Anfragen; neue stehen oben unter „Wartet auf dich“.',
			schritte: [
				'Öffne den Transport aus der Liste oder der Woche.',
				'Wähle unter „Antworten“ „Bestätigen“, „Unter Vorbehalt“, „Anderen Termin vorschlagen“ oder „Erledigt“ und „Antwort senden“.',
				`Unter „Stapler-Aufträge“ holst bzw. bringst du die ${Tr.mehr} per Scan.`
			],
			begriffe: [
				{
					wort: 'Stapler-Auftrag',
					text: `${gross(ein(Tr, 'akk'))} aus dem Regal holen oder hinbringen; sind alle erledigt, ist der Transport erledigt.`
				}
			],
			gutZuWissen: ['**Die anfragende Person bekommt zu jeder Antwort einen Hinweis.**'],
			siehe: ['transport-anfragen', 'scannen']
		},
		{
			id: 'merklisten',
			titel: 'Merklisten, Lieferschein und Warenliste',
			gruppe: 'Sammeln und Belege',
			fuer: OHNE_GAST,
			einleitung: `Mit „Merken“ sammelst du ${T.mehr}, ${Tr.mehr} und Mengenartikel auf einer Liste, etwa für eine Planung oder einen Transport.`,
			schritte: [
				'„Merken“ auf einer Detailseite oder „Neue Liste“ unter „Merklisten“.',
				'In der Liste: „Drucken“, „Transport anfragen“ oder unter „Liste ändern“ mit allen im Bereich teilen.',
				'„Beleg erstellen (PDF)“ erstellt Lieferschein oder Warenliste (Rolle Bearbeiten).'
			],
			gutZuWissen: [
				'**Eigene Listen siehst nur du,** bis du sie teilst; nach 12 Monaten ohne Änderung werden sie gelöscht.',
				'**Empfänger und Zweck eines Belegs** stehen nur im PDF und werden nicht gespeichert.'
			]
		},
		{
			id: 'aenderungen',
			titel: `${A.mehr} anlegen und bearbeiten`,
			gruppe: 'Werkstatt',
			fuer: ['verwaltung', 'bearbeiten', 'werkstatt', 'lesen', 'transport'],
			einleitung: `Mit ${ein(A, 'dat')} sagst du der Werkstatt, was zu tun ist. Unter „${A.mehr}“ siehst du alle offenen.`,
			schritte: [
				`Öffne ${der(T, 'akk')} und wähle „${A.ein} anlegen“ (Rolle Bearbeiten).`,
				'Auf Wunsch ein Foto dazu und darauf Nummern, Kreise oder Pfeile setzen; „Vollbild“ hilft am Handy.',
				'Unter „Was ist zu tun?“ beschreiben und die Dringlichkeit wählen: „Sofort“ heißt heute, „Eilig“ innerhalb einer Woche, „Normal“ ohne Frist. Mit „Fertig bis“ nennst du auf Wunsch einen Tag.',
				'Unter „Empfänger“ wählen, wer eine Mail bekommt, dann „Anlegen und senden“.',
				'„In Arbeit“ und „Erledigt“ setzen Werkstatt, Bearbeiten und Bereichsverwaltung. „Drucken“ geht mit oder ohne Foto.'
			],
			gutZuWissen: [
				'**Die Rolle Werkstatt bekommt immer einen Hinweis** in der App. Empfänger bekommen eine Mail mit Link; die Liste pflegt die Bereichsverwaltung.',
				`**Wer ${der(A, 'akk')} angelegt hat,** erfährt jede Statusänderung.`,
				'**Zeichnen geht auch ohne Ziehen:** die Texte zu den Nummern genügen.'
			]
		},
		{
			id: 'lager-einrichten',
			titel: f.carriers ? `Lager und ${Tr.mehr} einrichten` : 'Das Lager einrichten',
			gruppe: 'Bereich einrichten',
			fuer: ['verwaltung'],
			einleitung:
				'Unter „Lager › Lager einrichten“ legst du Lagerblöcke mit nummerierten Fächern und Flächen mit frei benannten Feldern an.',
			schritte: [
				'„Lagerblock anlegen“: Reihen, Ebenen und Plätze je Ebene, dazu die Bezeichnung der Fächer.',
				'Fassung und Art der Fächer festlegen, „Vorschau“ prüfen, „Lagerblock anlegen“.',
				'Für eine Fläche „Fläche anlegen“ und die Felder untereinander schreiben.',
				...(f.carriers
					? [
							`Unter „${Tr.mehr}“ Typen mit Größe in Plätzen anlegen und ${Tr.mehr} als Serie erzeugen; Etiketten druckst du auf der Seite des Eintrags.`
						]
					: [])
			],
			begriffe: [
				{
					wort: 'Art der Fächer',
					text: f.carriers
						? `Was im Fach stehen darf: ${Tr.mehr}, lose ${T.mehr} oder Mengenartikel; erlaubte Typen unter „Zulässige Typen“.`
						: `Was im Fach stehen darf, zum Beispiel lose ${T.mehr} oder Mengenartikel.`
				}
			],
			gutZuWissen: [
				'**Mehrere Fächer änderst du gemeinsam** auf der Seite des Lagerorts.',
				'**Das Einrichten wird protokolliert.**'
			]
		},
		{
			id: 'einstellungen',
			titel: 'Einstellungen des Bereichs',
			gruppe: 'Bereich einrichten',
			fuer: ['verwaltung'],
			einleitung:
				'Unter „Einstellungen“ legst du fest, was man beim Erfassen auswählt, wohin Dinge gehen und wie sie heißen. Oben steht, was noch fehlt.',
			schritte: [
				'„Erfassen“: Arten mit Kennung, Merkmale mit Werten, Schlagworte und Prüfstatus.',
				'„Wohin es geht“: Orte außerhalb. „Belege und Mails“: Absender und wer bei neuen Aufträgen an die Werkstatt eine Mail bekommt.',
				`„Bezeichnungen“: wie ${T.mehr}, ${Tr.mehr} und ${A.mehr} hier heißen, dazu die Kennfarbe.`,
				'„Personen und Rollen“: Person suchen, Rolle geben, auf Wunsch mit „Gültig bis“; „Entziehen“ nach Rückfrage.',
				`„Gast einladen“: für Personen ohne Microsoft-Konto; sie sehen nur ${T.mehr} ohne Ort, höchstens 6 Monate. Den Link gibst du selbst weiter.`
			],
			gutZuWissen: [
				'**Änderungen gelten sofort für alle im Bereich.**',
				'**Schlagworte** haben eigene Gruppen; Vorschläge übernimmst du dort, doppelte führst du zusammen.',
				'**Gelöscht wird nichts:** Nicht mehr Benötigtes blendest du mit „Zur Auswahl anbieten“ aus.',
				'**Die letzte Bereichsverwaltung** lässt sich nicht entziehen, die eigene auch nicht.'
			]
		},
		{
			id: 'verwaltung',
			titel: 'Bereiche, Rollen und Darstellung verwalten',
			gruppe: 'Verwaltung',
			fuer: ['admin'],
			einleitung: `Unter „Verwaltung“ richten System-Admins ${name} für alle ein. Inhalte eines Bereichs sehen sie nur mit einer eigenen Rolle dort.`,
			schritte: [
				'Die Übersicht zeigt je Seite den Stand und oben unter „Zu tun“, was Aufmerksamkeit braucht.',
				'„Bereiche“: anlegen, Profile wählen, aktiv schalten; die Tabelle zeigt, wer die Bereichsverwaltung hat.',
				'„Personen“: wer wo welche Rolle hat; Person hinzufügen, Rolle geben oder entziehen, sperren, Sitzungen beenden, Konto löschen.',
				`„${P.mehr} und Terminplan“: wie ${P.mehr} überall heißen, Abrufe, Feldzuordnung mit Probeabruf.`,
				'„Darstellung“: Reiter für Name, Farbe, Logo und Anmeldeseite; die Anmeldeseite zeigt beim Tippen eine Vorschau.'
			],
			gutZuWissen: [
				'**Jede Änderung an Rechten und an der Darstellung steht im Protokoll.**',
				'**Konten:** Gäste löscht die App 30 Tage nach Ende des Zugangs, Gesperrte und in Entra Gelöschte nach 6 Monaten. In Entra nur Deaktivierte sperrst du hier.',
				'**Der Notfallzugang** wird auf dem Server eingerichtet; der Link erscheint nur, wenn Microsoft nicht geht.',
				'**Umstieg von Gruppen:** „Rollen übernehmen“ macht Rollen aus Entra-Gruppen einmalig zu Rollen in der App. System-Admins bleiben in der Admin-Gruppe.'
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
				'„Verwaltung › Protokoll“: oben nach Art filtern, darunter Zeitraum, Bereich und Suche; ein Klick auf einen Eintrag zeigt die Einzelheiten.',
				'„Verwaltung › Rückmeldungen“: offene oben, mit Bild und „Technische Angaben“; „Angaben kopieren“ übernimmt sie ohne Namen.',
				'„Als erledigt markieren“, „Wieder öffnen“ oder „Löschen“ nach Rückfrage.'
			],
			gutZuWissen: [
				'**Protokolleinträge werden nach 365 Tagen gelöscht,** erledigte Rückmeldungen nach 90 Tagen.',
				'**„Verwaltung › Betrieb“** zeigt, ob der Worker und seine Aufgaben laufen; Störungen stehen in der Übersicht unter „Zu tun“.'
			]
		},
		{
			id: 'konto',
			titel: 'Benachrichtigungen, Darstellung und Rückmeldung',
			gruppe: 'Konto und Hilfe',
			fuer: ['alle'],
			einleitung:
				'Die Glocke oben rechts zeigt Hinweise, die dich betreffen. Im Menü daneben wählst du die Darstellung und gibst Rückmeldung.',
			schritte: [
				'Glocke öffnen: ein Klick auf einen Hinweis öffnet die Seite dazu; „Alle als gelesen markieren“ leert die Zahl.',
				'Unter „Push auf diesem Gerät“ wählst du, wie lange, und „Push einschalten“.',
				'„Darstellung“ im Menü: „Automatisch“, „Hell“ oder „Dunkel“; die Wahl gilt auf allen deinen Geräten.',
				'„Rückmeldung geben“: Fehler oder Idee beschreiben, auf Wunsch einen Screenshot dazu, „Senden“.'
			],
			begriffe: [
				{
					wort: 'nur bis zum Abmelden',
					text: 'Für geteilte Geräte wie Handscanner: Push endet mit dem Abmelden.'
				}
			],
			gutZuWissen: [
				'**Hinweise enthalten keine Inhalte und keine Namen,** nur einen kurzen Satz mit Link.',
				'**Im Screenshot schwärzt du Felder** durch Antippen, wenn Namen oder Daten anderer zu sehen sind.',
				'**Technische Angaben** wie Browser und Fenstergröße gehen mit, wenn du sie nicht abwählst.',
				'**Unter „Neuigkeiten“** steht, was sich geändert hat; „neu“ am Menü zeigt Ungelesenes.'
			]
		}
	];
}

/** Frühere Kennungen (bis 0.58.0) → heutiges Kapitel, damit alte Links weiter funktionieren */
export const ALTE_KAPITEL: Readonly<Record<string, string>> = {
	handbuch: 'ueberblick',
	traeger: 'lager-einrichten',
	belege: 'merklisten',
	benachrichtigungen: 'konto',
	darstellung: 'konto',
	rueckmeldung: 'konto'
};

/** „Für dich wichtig“ auf der Startseite des Handbuchs, je Rolle (die erste passende Rolle zählt) */
export const WICHTIG: Readonly<Record<Zielgruppe, readonly string[]>> = {
	admin: ['verwaltung', 'protokoll-rueckmeldungen', 'ueberblick'],
	verwaltung: ['einstellungen', 'lager-einrichten', 'teil-erfassen', 'aenderungen'],
	bearbeiten: ['teil-erfassen', 'teile-finden', 'transport-anfragen', 'merklisten'],
	transport: ['transport-antworten', 'scannen', 'einlagern', 'lager'],
	werkstatt: ['aenderungen', 'teile-finden', 'teil-detail'],
	lesen: ['teile-finden', 'teil-detail', 'lager', 'merklisten'],
	gast: ['gast-ansicht'],
	alle: ['ueberblick', 'teile-finden', 'konto']
};

/** Kapitel für „Für dich wichtig“: nach Rollen, nur sichtbare, höchstens fünf. */
export function wichtig(
	liste: readonly Kapitel[],
	rollen: ReadonlySet<AreaRole>,
	admin: boolean,
	funktionen: Record<Feature, boolean> | null
): Kapitel[] {
	const reihe: Zielgruppe[] = [
		...(admin ? (['admin'] as const) : []),
		...(['verwaltung', 'bearbeiten', 'transport', 'werkstatt', 'lesen', 'gast'] as const).filter(
			(r) => rollen.has(r)
		),
		'alle'
	];
	const nachId = new Map(liste.map((k) => [k.id, k]));
	const ids = [...new Set(reihe.flatMap((z) => WICHTIG[z]))];
	return ids
		.map((id) => nachId.get(id))
		.filter((k): k is Kapitel => !!k && sichtbar(k, rollen, admin, funktionen))
		.slice(0, 5);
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
