/**
 * Neuigkeiten für die Menschen, die mit Bestand arbeiten (Seite „Neuigkeiten“).
 *
 * Nur, was man in der Anwendung bemerkt: neue Funktionen, geänderte Bedienung, behobene
 * Fehler. Technisches (CI, Abhängigkeiten, Doku, Tests) steht nur in CHANGELOG.md.
 * Einfache Sprache, „du“, keine Fachbegriffe eines Bereichs (die benennt jeder Bereich selbst).
 *
 * Neueste Version zuerst. Jede Version steht auch in CHANGELOG.md (Test).
 * Bilder: Screenshot aus der Testumgebung mit erfundenen Daten, WebP in
 * static/neuigkeiten, höchstens 150 KB, Alternativtext Pflicht; bei geänderter Bedienung
 * vorher und nachher.
 */

export interface NeuigkeitBild {
	/** Dateiname in static/neuigkeiten, z. B. „0.32.0-neuigkeiten.webp“ */
	datei: string;
	/** Was das Bild zeigt (Pflicht, für Screenreader) */
	alt: string;
	/** z. B. „Vorher“ oder „Nachher“ */
	beschriftung?: string;
}

export interface NeuigkeitAbschnitt {
	/** Teil der Anwendung, z. B. „Lager“ */
	bereich: string;
	eintraege: string[];
	bilder?: NeuigkeitBild[];
}

export interface Neuigkeit {
	version: string;
	/** JJJJ-MM-TT */
	datum: string;
	/** Ein Satz: das Wichtigste der Version */
	kurz: string;
	abschnitte: NeuigkeitAbschnitt[];
}

export const NEUIGKEITEN: readonly Neuigkeit[] = [
	{
		version: '0.72.0',
		datum: '2026-12-23',
		kurz: 'Im Lager siehst du sofort, was in einem Fach liegt.',
		abschnitte: [
			{
				bereich: 'Lager',
				eintraege: [
					'Klickst du auf ein belegtes Fach, steht unten gleich die Liste mit dem Inhalt.',
					'Unter der Übersicht der Fächer steht die Summe aller freien Plätze.'
				]
			}
		]
	},
	{
		version: '0.71.0',
		datum: '2026-12-23',
		kurz: 'Was zusammengehört, bleibt beim Transport zusammen.',
		abschnitte: [
			{
				bereich: 'Bestand',
				eintraege: [
					'Unter „Zusammenstellungen“ fasst du zusammen, was zusammengehört. Jedes Stück bekommt eine Nummer wie „1/8“.'
				]
			},
			{
				bereich: 'Transporte',
				eintraege: [
					'Fehlt beim Anfragen etwas aus einer Zusammenstellung, siehst du einen Hinweis und fügst das Fehlende mit einem Klick hinzu.'
				]
			},
			{
				bereich: 'Für die Bereichsverwaltung',
				eintraege: [
					'Unter „Einstellungen › Begriffe“ gibst du „Zusammenstellung“ einen eigenen Namen.'
				]
			}
		]
	},
	{
		version: '0.70.0',
		datum: '2026-12-23',
		kurz: 'Du wählst selbst, wer von einer Änderung erfährt.',
		abschnitte: [
			{
				bereich: 'Änderungen',
				eintraege: [
					'Beim Anlegen wählst du, wer eine Mail bekommt. Die Mail enthält nur einen Link.',
					'Auf Wunsch gibst du an, bis wann etwas fertig sein soll. Überfälliges ist in der Liste markiert.',
					'Neu ist auch „Drucken“, mit oder ohne Foto.'
				]
			},
			{
				bereich: 'Merklisten',
				eintraege: ['„Mit Fotos“ zeigt und druckt zu jedem Eintrag ein Bild, wenn es eins gibt.']
			},
			{
				bereich: 'Für die Bereichsverwaltung',
				eintraege: [
					'Unter „Einstellungen › Absender und Empfänger“ legst du fest, wer zur Wahl steht und wer vorausgewählt ist.'
				]
			}
		]
	},
	{
		version: '0.69.0',
		datum: '2026-12-23',
		kurz: 'Im Bestand steht jetzt, wofür etwas gehört.',
		abschnitte: [
			{
				bereich: 'Bestand',
				eintraege: [
					'Beim Erfassen und Ändern wählst du, für welche Vorhaben etwas gehört. Mehrere sind möglich.',
					'Du kannst danach filtern und suchen, auch mit dem Kürzel. Das Kürzel steht in der Liste und auf dem Etikett.'
				]
			},
			{
				bereich: 'Für die Bereichsverwaltung',
				eintraege: [
					'Auf der Seite eines Vorhabens legst du Kürzel und Datum fest.',
					'Beim Zusammenführen gehen die Zuordnungen mit über.'
				]
			}
		]
	},
	{
		version: '0.68.0',
		datum: '2026-12-23',
		kurz: 'Die Suche findet mehr.',
		abschnitte: [
			{
				bereich: 'Bestand',
				eintraege: [
					'Die Suche findet jetzt auch Art, Schlagworte und Merkmale, zum Beispiel das Material.',
					'Du kannst mehrere Wörter eingeben, die Reihenfolge ist egal.',
					'Beim Ort steht jetzt genauer, worauf etwas liegt.'
				]
			},
			{
				bereich: 'Lager',
				eintraege: [
					'Am PC nutzt die Regalansicht die ganze Breite. Was in einem Fach steht, zeigt eine Leiste am unteren Rand.'
				]
			},
			{
				bereich: 'Für die Bereichsverwaltung',
				eintraege: [
					'Unter „Einstellungen › Merkmale“ legst du mit ↑ und ↓ die Reihenfolge fest. Sie gilt beim Erfassen und auf der Detailseite.'
				]
			}
		]
	},
	{
		version: '0.67.0',
		datum: '2026-12-23',
		kurz: 'Nicht mehr gebrauchte Konten werden gelöscht.',
		abschnitte: [
			{
				bereich: 'Für alle',
				eintraege: [
					'Im Verlauf steht „Gelöschte Person“, wenn das Konto dazu nicht mehr besteht. Der Eintrag selbst bleibt.',
					'Die zuletzt genutzten Orte beim Erfassen verschwinden nach dem Abmelden vom Gerät.'
				]
			},
			{
				bereich: 'Für die Bereichsverwaltung',
				eintraege: ['Gastkonten werden 30 Tage nach dem Ende ihres Zugangs gelöscht.']
			},
			{
				bereich: 'Für System-Admins',
				eintraege: [
					'Gesperrte Personen und Personen, die es in Entra nicht mehr gibt, werden nach 6 Monaten gelöscht. Auf der Seite der Person steht, ab wann.',
					'Mit „Konto löschen“ geht das auch früher, sobald die Person gesperrt oder der Gastzugang beendet ist.'
				]
			}
		]
	},
	{
		version: '0.66.6',
		datum: '2026-12-22',
		kurz: 'Kürzere Filterzeilen, aufgeräumte Darstellung.',
		abschnitte: [
			{
				bereich: 'Für alle',
				eintraege: [
					'In den Filtern fehlen Auswahlmöglichkeiten ohne Treffer; die Zeile ist dadurch kürzer.',
					'Auf Handy und Handscanner laufen einige Tabellen und Formulare nicht mehr über den Rand, lange Bezeichnungen brechen um.'
				]
			},
			{
				bereich: 'Für die Bereichsverwaltung',
				eintraege: ['Gäste sehen keinen Wert und kein Änderungsdatum mehr.']
			},
			{
				bereich: 'Für System-Admins',
				eintraege: [
					'Ein Terminplan, der noch nicht eingerichtet ist, erscheint nicht mehr als Fehler, sondern mit einem Hinweis, was fehlt.'
				]
			}
		]
	},
	{
		version: '0.66.0',
		datum: '2026-12-21',
		kurz: 'Gäste sehen weniger.',
		abschnitte: [
			{
				bereich: 'Für die Bereichsverwaltung',
				eintraege: [
					'Gäste sehen nur noch den Bestand mit Angaben und Fotos, ohne Ort und Verlauf. Lager, Transporte und alles Übrige bleiben ihnen verborgen.'
				]
			}
		]
	},
	{
		version: '0.65.0',
		datum: '2026-12-21',
		kurz: 'Betrieb auf einen Blick.',
		abschnitte: [
			{
				bereich: 'Für System-Admins',
				eintraege: [
					'„Verwaltung › Betrieb“ zeigt, ob alle Aufgaben im Hintergrund laufen, wann zuletzt und mit welchem Ergebnis.',
					'Läuft etwas nicht, steht es in der Übersicht unter „Zu tun“.'
				]
			}
		]
	},
	{
		version: '0.64.0',
		datum: '2026-12-21',
		kurz: 'Protokoll in Klartext mit Filtern.',
		abschnitte: [
			{
				bereich: 'Für System-Admins',
				eintraege: [
					'Das Protokoll beschreibt jeden Eintrag in Worten und gruppiert nach Tagen.',
					'Oben filterst du nach Art, zum Beispiel nur fehlgeschlagene Anmeldungen, darunter nach Zeitraum, Bereich oder Person.'
				]
			}
		]
	},
	{
		version: '0.63.0',
		datum: '2026-12-21',
		kurz: 'Verwaltung mit Übersicht und Seitenmenü.',
		abschnitte: [
			{
				bereich: 'Für System-Admins',
				eintraege: [
					'Die Verwaltung zeigt je Seite den Stand und oben, was zu tun ist, zum Beispiel einen Bereich ohne Bereichsverwaltung.',
					'Der Terminplan hat einen Probeabruf: Er zeigt vor dem Speichern, wie die Daten mit der Zuordnung aussähen.',
					'Bereiche erscheinen als Tabelle, die Darstellung hat Reiter.'
				]
			}
		]
	},
	{
		version: '0.62.0',
		datum: '2026-12-21',
		kurz: 'Gäste ohne Microsoft-Konto.',
		abschnitte: [
			{
				bereich: 'Für die Bereichsverwaltung',
				eintraege: [
					'Unter „Einstellungen › Personen und Rollen“ lädst du Gäste ein, die kein Microsoft-Konto haben. Sie dürfen nur lesen, höchstens 6 Monate. Den Link zum Einrichten gibst du selbst weiter.'
				]
			},
			{
				bereich: 'Anmeldung',
				eintraege: ['Gäste melden sich unter „Als Gast anmelden“ mit Mail, Passwort und Code an.']
			}
		]
	},
	{
		version: '0.61.0',
		datum: '2026-12-21',
		kurz: 'Rollen aus Gruppen werden in die App übernommen.',
		abschnitte: [
			{
				bereich: 'Für alle',
				eintraege: [
					'Rollen vergibt die Bereichsverwaltung deines Bereichs. Fehlt dir etwas, frag sie.'
				]
			},
			{
				bereich: 'Für System-Admins',
				eintraege: [
					'„Verwaltung › Umstieg von Gruppen“ übernimmt die Rollen aus Entra-Gruppen einmalig in die App. Neue Gruppenzuordnungen gibt es nicht mehr.'
				]
			}
		]
	},
	{
		version: '0.60.0',
		datum: '2026-12-21',
		kurz: 'Rollen werden jetzt in der App vergeben.',
		abschnitte: [
			{
				bereich: 'Für die Bereichsverwaltung',
				eintraege: [
					'Unter „Einstellungen › Personen und Rollen“ suchst du Personen und gibst ihnen eine Rolle in deinem Bereich, auf Wunsch nur bis zu einem Datum.'
				]
			},
			{
				bereich: 'Für System-Admins',
				eintraege: [
					'„Verwaltung › Personen“ zeigt, wer in welchem Bereich welche Rolle hat; dort sperrst du Personen oder beendest ihre Sitzungen.'
				]
			}
		]
	},
	{
		version: '0.59.2',
		datum: '2026-12-21',
		kurz: 'Neuigkeiten sind übersichtlicher.',
		abschnitte: [
			{
				bereich: 'Neuigkeiten',
				eintraege: [
					'Hier stehen zuerst die neuesten fünf Versionen; „Ältere anzeigen“ lädt weitere nach.'
				]
			}
		]
	},
	{
		version: '0.59.1',
		datum: '2026-12-20',
		kurz: 'Suche im Lager auch nur mit der Nummer.',
		abschnitte: [
			{
				bereich: 'Lager',
				eintraege: [
					'Die Suche im Lager findet Einträge jetzt auch, wenn du nur die Nummer eingibst, mit oder ohne führende Nullen.'
				]
			}
		]
	},
	{
		version: '0.59.0',
		datum: '2026-12-20',
		kurz: 'Das Handbuch ist kürzer und übersichtlicher.',
		abschnitte: [
			{
				bereich: 'Handbuch',
				eintraege: [
					'Die Startseite zeigt oben, was für deine Rolle wichtig ist, darunter alle Kapitel als Liste.',
					'Jedes Kapitel öffnet sich auf einer eigenen Seite; unten blätterst du zum nächsten.',
					'Die Texte sind kürzer, kleine Kapitel sind zusammengelegt.'
				]
			}
		]
	},
	{
		version: '0.58.0',
		datum: '2026-12-20',
		kurz: 'Der Name der Anwendung lässt sich ändern.',
		abschnitte: [
			{
				bereich: 'Anmeldung',
				eintraege: [
					'Die Anmeldeseite ist aufgeräumt: Der Notfallzugang für die IT erscheint nur noch, wenn die Anmeldung mit Microsoft nicht geht.'
				]
			},
			{
				bereich: 'Für System-Admins',
				eintraege: [
					'Unter „Verwaltung › Darstellung“ legst du den Namen der Anwendung fest; er steht im Kopf, auf der Anmeldeseite, im Browser-Tab, in Mails und unter dem App-Symbol.'
				]
			}
		]
	},
	{
		version: '0.57.0',
		datum: '2026-12-20',
		kurz: 'Rückmeldungen gehen jetzt mit Screenshot.',
		abschnitte: [
			{
				bereich: 'Rückmeldung',
				eintraege: [
					'„Rückmeldung geben“ öffnet sich direkt über der Seite, du verlierst nichts.',
					'Du kannst einen Screenshot mitschicken und vorher Stellen schwärzen.',
					'Technische Angaben helfen der IT; du siehst sie vorher und kannst sie abwählen.'
				]
			},
			{
				bereich: 'Für System-Admins',
				eintraege: [
					'Rückmeldungen zeigen Bild und technische Angaben, die du für ein Ticket kopieren kannst.'
				]
			}
		]
	},
	{
		version: '0.56.0',
		datum: '2026-12-20',
		kurz: 'Die Anmeldeseite ist neu.',
		abschnitte: [
			{
				bereich: 'Anmeldung',
				eintraege: [
					'Die Anmeldeseite zeigt Logo und Farbe eures Betriebs und einen großen Knopf für die Anmeldung mit Microsoft.',
					'Nach dem Klick siehst du, dass es weitergeht.'
				]
			},
			{
				bereich: 'Für System-Admins',
				eintraege: [
					'Unter „Verwaltung › Darstellung“ legst du Überschrift, Satz und eine Mailadresse für Fragen zum Zugang fest.'
				]
			}
		]
	},
	{
		version: '0.55.0',
		datum: '2026-12-19',
		kurz: 'Die Einstellungen des Bereichs sind neu geordnet.',
		abschnitte: [
			{
				bereich: 'Für die Bereichsverwaltung',
				eintraege: [
					'Die Übersicht zeigt, was noch nicht eingerichtet ist, und je Thema eine Kachel.',
					'Jedes Thema hat eine eigene Seite; am PC wechselst du links im Menü.',
					'Ein Klick auf eine Zeile öffnet „Ändern“ direkt daneben.',
					'Werte eines Merkmals ordnest du mit Pfeilen und siehst gleich, wie sie beim Erfassen aussehen.'
				]
			}
		]
	},
	{
		version: '0.54.0',
		datum: '2026-12-19',
		kurz: 'Die Detailseite ist übersichtlicher.',
		abschnitte: [
			{
				bereich: 'Detailseite',
				eintraege: [
					'Fotos stehen links: eines groß, die anderen darunter zum Wechseln.',
					'Daneben die Karten „Wo“, „Eigenschaften“ und „Weitere Angaben“. „Ändern“ springt direkt zum passenden Feld.',
					'Ein Klick auf ein Schlagwort zeigt alle mit demselben Schlagwort; der Ort führt zum Fach.',
					'„Etikett“ steht jetzt oben bei den Aktionen.'
				]
			}
		]
	},
	{
		version: '0.53.0',
		datum: '2026-12-19',
		kurz: 'Schlagworte lassen sich ordnen und vorschlagen.',
		abschnitte: [
			{
				bereich: 'Schlagworte',
				eintraege: [
					'Fehlt ein Schlagwort, schlägst du es beim Erfassen direkt vor. Es gilt sofort.',
					'In der Liste gibt es je Gruppe von Schlagworten eine eigene Auswahl; mehrere wirken zusammen.'
				]
			},
			{
				bereich: 'Für die Bereichsverwaltung',
				eintraege: [
					'Schlagworte haben eine eigene Seite: Gruppen anlegen, Vorschläge übernehmen, doppelte zusammenführen.',
					'Zu jedem Schlagwort siehst du, wie oft es verwendet wird.'
				]
			}
		]
	},
	{
		version: '0.52.0',
		datum: '2026-12-19',
		kurz: 'Erfassen geht jetzt schneller.',
		abschnitte: [
			{
				bereich: 'Erfassen',
				eintraege: [
					'Das Formular folgt der Arbeit: erst Etikett und Foto, dann „Was ist es?“, dann „Wo steht es?“.',
					'Schlagworte suchst du beim Tippen; „Häufig“ zeigt die meistgenutzten.',
					'Merkmale mit wenigen Werten wählst du mit einem Klick.',
					'Etikett und Ort lassen sich mit der Kamera scannen.',
					'„Erfassen und nächstes“: Art, Ort und Schlagworte bleiben für das nächste stehen.'
				]
			}
		]
	},
	{
		version: '0.51.0',
		datum: '2026-12-19',
		kurz: 'Der Kopf ist neu.',
		abschnitte: [
			{
				bereich: 'Kopf',
				eintraege: [
					'Oben steht dein Bereich mit seiner Farbe und deiner Rolle.',
					'Hast du Rollen in mehreren Bereichen, wechselst du dort – die geöffnete Liste bleibt dabei offen.',
					'Das „?“ oben öffnet das Handbuch.'
				]
			}
		]
	},
	{
		version: '0.50.0',
		datum: '2026-12-19',
		kurz: 'Alle Listen funktionieren jetzt gleich.',
		abschnitte: [
			{
				bereich: 'Listen',
				eintraege: [
					'Wie im Bestand wirkt die Suche jetzt in allen Listen schon beim Tippen.',
					'Filter wählst du mit einem Klick; die Zahl zeigt, wie viele es sind. Der Export steht unter „⋯“.',
					'Mengenartikel zeigen den Bestand als Balken mit dem Mindestbestand als Strich.',
					'Werkstatt-Aufträge: Status mit einem Klick wählen, „nur meine“ zeigt, was du angelegt hast.'
				]
			},
			{
				bereich: 'Lager',
				eintraege: [
					'Ein Klick auf eine Typ-Karte filtert die Liste; „Außerhalb“ und „Bereit zum Einlagern“ sind getrennte Filter mit Zahl.'
				]
			},
			{
				bereich: 'Behoben',
				eintraege: ['Die Liste aus dem Terminplan zeigt wieder den nächsten Termin.']
			}
		]
	},
	{
		version: '0.49.0',
		datum: '2026-12-19',
		kurz: 'Den Bestand schneller durchsuchen.',
		abschnitte: [
			{
				bereich: 'Bestand',
				eintraege: [
					'Die Suche wirkt schon beim Tippen, ohne „Anzeigen“.',
					'Status und „Reparatur nötig“ wählst du mit einem Klick; die Zahl zeigt, wie viele es sind.',
					'Gesetzte Filter stehen über der Liste und lassen sich einzeln entfernen.',
					'Neu: Sortieren nach Bezeichnung oder zuletzt geändert. Der CSV-Export steht unter „⋯“.'
				]
			},
			{ bereich: 'Allgemein', eintraege: ['Listen laden in großen Bereichen deutlich schneller.'] }
		]
	},
	{
		version: '0.48.0',
		datum: '2026-12-18',
		kurz: 'Transporte übersichtlicher.',
		abschnitte: [
			{
				bereich: 'Transporte',
				eintraege: [
					'Oben steht, was auf dich wartet: neue Anfragen bzw. Vorschläge zu deinen Anfragen.',
					'Filter wie „Wartet auf Antwort“ wirken sofort; die Transporte stehen nach Tagen.',
					'Beim Anfragen scannst du Kennungen nacheinander; Bestand prüft jede sofort und zeigt, wo sie gerade ist.',
					'Am Handy wählst du in der Woche den Tag oben im Streifen.'
				]
			},
			{
				bereich: 'Formulare',
				eintraege: ['Auswahlknöpfe (Radios) sehen wieder richtig aus.']
			}
		]
	},
	{
		version: '0.47.0',
		datum: '2026-12-18',
		kurz: 'Eigenes Logo im Kopf.',
		abschnitte: [
			{
				bereich: 'Darstellung',
				eintraege: [
					'Die Verwaltung kann ein eigenes Logo hochladen. Es steht dann oben links statt des Zeichens.'
				]
			}
		]
	},
	{
		version: '0.46.0',
		datum: '2026-12-18',
		kurz: 'Neues Zeichen und eigene Farben.',
		abschnitte: [
			{
				bereich: 'Darstellung',
				eintraege: [
					'Bestand hat ein neues Zeichen: vier Fächer, eins frei.',
					'Die Verwaltung kann eine eigene Akzentfarbe wählen; Bestand prüft den Kontrast und schlägt bei Bedarf eine passende Farbe vor.',
					'Jeder Bereich kann eine Kennfarbe bekommen. Sie steht als Punkt in der Bereichsauswahl und als Streifen unter dem Kopf.'
				]
			}
		]
	},
	{
		version: '0.45.0',
		datum: '2026-12-18',
		kurz: 'Die Auslastung steht jetzt direkt im Lager.',
		abschnitte: [
			{
				bereich: 'Lager',
				eintraege: [
					'Wie viel frei ist, siehst du oben im Lager und je Lagerort.',
					'Die Übersicht je Typ steht als Tabelle unten im Lager; der Menüpunkt „Auslastung“ entfällt.'
				]
			}
		]
	},
	{
		version: '0.44.0',
		datum: '2026-12-18',
		kurz: 'Fächer, Ladungsträger und Mengenartikel haben übersichtlichere Seiten.',
		abschnitte: [
			{
				bereich: 'Lager',
				eintraege: [
					'Oben steht, in welchem Zustand etwas ist; rechts der Verlauf als Zeitleiste.',
					'Auslagern und Einlagern gehen in einer Zeile, Einlagern auch per Scan.',
					'Ein Ladungsträger zeigt jetzt, was auf ihm liegt.',
					'Ein Mengenartikel zeigt den Bestand groß, mit Balken gegen den Mindestbestand.'
				]
			}
		]
	},
	{
		version: '0.43.0',
		datum: '2026-12-18',
		kurz: 'Die Regalansicht am Handy ist aufgeräumter.',
		abschnitte: [
			{
				bereich: 'Lager',
				eintraege: [
					'Oben steht nur noch, wie viel frei ist; die Reihen kommen sofort.',
					'Jede Reihe zeigt schon zugeklappt, welche Fächer frei, belegt oder gesperrt sind.',
					'Die Suche öffnest du mit der Lupe, die Farben stehen unter der Liste.'
				]
			}
		]
	},
	{
		version: '0.42.0',
		datum: '2026-12-18',
		kurz: 'Ruhigere Links und klarer abgegrenzte Bereiche.',
		abschnitte: [
			{
				bereich: 'Darstellung',
				eintraege: [
					'Karten, Listen und Tabellen heben sich deutlicher von der Seite ab.',
					'Angaben stehen in einem Raster: Bezeichnung links, Wert rechts.',
					'Links im Text sind dezenter unterstrichen; der Pfad oben ist ohne Linie.'
				]
			}
		]
	},
	{
		version: '0.41.0',
		datum: '2026-12-18',
		kurz: 'Ein Lagerort zeigt alle Fächer auf einen Blick.',
		abschnitte: [
			{
				bereich: 'Lager',
				eintraege: [
					'Jedes Fach ist ein Kästchen in der Farbe seines Zustands – je Reihe eine Zeile, die Ebenen nebeneinander.',
					'Ein Klick zeigt das Fach daneben, am Handy unten: Inhalt, letzte Bewegungen, Auslagern oder Einlagern.',
					'Filter und das Feld „hervorheben“ helfen beim Suchen; mit der Tastatur wechselst du mit den Pfeiltasten.',
					'Am Handy und Tablet klappst du eine Reihe auf und tippst auf große Kästchen.'
				]
			}
		]
	},
	{
		version: '0.40.0',
		datum: '2026-12-18',
		kurz: 'Die Lager-Übersicht ist kompakter und zeigt mehr auf einen Blick.',
		abschnitte: [
			{
				bereich: 'Lager',
				eintraege: [
					'Die Suche steht oben; der Handscanner schreibt direkt hinein.',
					'Jeder Lagerort zeigt groß, wie viele Plätze frei sind, und einen Balken für belegt, frei und gesperrt.',
					'Was außerhalb des Lagers steht, ist nach Ort zusammengefasst. Ein Klick zeigt die Liste dieses Orts.',
					'Bei „Bereit zum Einlagern“ kommst du mit „Einlagern“ direkt zum Einlagern.'
				]
			}
		]
	},
	{
		version: '0.39.0',
		datum: '2026-12-18',
		kurz: 'Aufträge an die Werkstatt mit Foto sind übersichtlicher.',
		abschnitte: [
			{
				bereich: 'Werkstatt',
				eintraege: [
					'Zuerst kommt das Foto, darunter die Werkzeuge zum Markieren – mit kurzer Hilfe zu jedem Werkzeug.',
					'„Alles entfernen“ löscht alle Markierungen auf einmal (nach Rückfrage); das Foto bleibt.',
					'Bei einem Fehler bleiben deine Eingaben und das Foto stehen.'
				]
			}
		]
	},
	{
		version: '0.38.0',
		datum: '2026-12-18',
		kurz: 'Fotos wählst du jetzt überall gleich – mit Kamera oder aus der Galerie.',
		abschnitte: [
			{
				bereich: 'Fotos',
				eintraege: [
					'„Foto aufnehmen“ öffnet am Handy und Tablet die Kamera, „Foto wählen“ deine Galerie oder Dateien. Am PC kannst du ein Foto auch hineinziehen.',
					'Danach siehst du eine Vorschau mit Name und Größe und kannst „Anderes Foto“ wählen oder es entfernen.',
					'Passt eine Datei nicht (kein Foto oder größer als 15 MB), sagt Bestand das sofort.'
				]
			}
		]
	},
	{
		version: '0.37.0',
		datum: '2026-12-17',
		kurz: 'Eine kurze Führung zeigt dir, wo was ist.',
		abschnitte: [
			{
				bereich: 'Führung',
				eintraege: [
					'Beim ersten Anmelden zeigt dir Bestand in wenigen Schritten die wichtigsten Stellen – passend zu deinen Rollen.',
					'Du kannst sie jederzeit beenden und über „Führung starten“ im Menü oben rechts noch einmal ansehen.'
				]
			}
		]
	},
	{
		version: '0.36.0',
		datum: '2026-12-17',
		kurz: 'Meldungen wie „Gespeichert“ siehst du jetzt immer.',
		abschnitte: [
			{
				bereich: 'Alle Seiten',
				eintraege: [
					'Nach dem Speichern erscheint die Meldung unten in der Mitte, am Handy über der unteren Leiste – auch wenn du weit nach unten gescrollt hast.',
					'Erfolgsmeldungen verschwinden nach ein paar Sekunden. Fehler bleiben stehen, bis du sie schließt oder weiter tippst.',
					'Gibt es eine neue Version, kannst du „Neu laden“ oder „Später“ wählen.'
				]
			}
		]
	},
	{
		version: '0.35.0',
		datum: '2026-12-17',
		kurz: 'Hell, dunkel oder automatisch – du hast die Wahl.',
		abschnitte: [
			{
				bereich: 'Darstellung',
				eintraege: [
					'Im Menü oben rechts wählst du unter „Darstellung“ „Automatisch“, „Hell“ oder „Dunkel“. „Automatisch“ folgt der Einstellung deines Geräts.',
					'Deine Wahl gilt auf allen Geräten, auf denen du angemeldet bist.'
				]
			}
		]
	},
	{
		version: '0.34.0',
		datum: '2026-12-17',
		kurz: 'Das Handbuch ist da.',
		abschnitte: [
			{
				bereich: 'Handbuch',
				eintraege: [
					'Im Menü oben rechts findest du das Handbuch. Es zeigt die Kapitel für deine Rollen, mit den Wörtern deines Bereichs.',
					'Über das Suchfeld findest du ein Kapitel schnell. Mit „Alle Kapitel zeigen“ siehst du auch die für andere Rollen.',
					'Wo ein „i“ steht, führt „Mehr im Handbuch“ direkt zum passenden Kapitel.'
				]
			}
		]
	},
	{
		version: '0.33.0',
		datum: '2026-12-17',
		kurz: 'Fehler und Ideen kannst du direkt an die IT schicken.',
		abschnitte: [
			{
				bereich: 'Rückmeldung geben',
				eintraege: [
					'Im Menü oben rechts findest du „Rückmeldung geben“. Schreib, was nicht funktioniert oder was du dir wünschst. Die Seite, von der du kommst, geht mit.',
					'Die IT sieht deine Rückmeldung mit deinem Namen und kann bei dir nachfragen.'
				]
			}
		]
	},
	{
		version: '0.32.0',
		datum: '2026-12-17',
		kurz: 'Hier stehen ab jetzt die Neuigkeiten.',
		abschnitte: [
			{
				bereich: 'Neuigkeiten',
				eintraege: [
					'Was sich in Bestand ändert, steht auf dieser Seite, das Neueste zuerst. Du findest sie über das Menü oben rechts.',
					'Gibt es etwas Neues, das du noch nicht gesehen hast, steht im Menü „neu“ daneben.'
				]
			}
		]
	},
	{
		version: '0.31.2',
		datum: '2026-12-17',
		kurz: 'Was du eingibst, während die Seite noch lädt, bleibt stehen.',
		abschnitte: [
			{
				bereich: 'Formulare',
				eintraege: [
					'Tippst, scannst oder wählst du etwas, bevor eine Seite fertig geladen ist, ging es bisher manchmal verloren, zum Beispiel Datum und Uhrzeit beim Anfragen eines Transports. Jetzt bleibt es stehen.',
					'Verlässt du danach die Seite, fragt Bestand wie gewohnt nach, ob du die Eingaben verwerfen willst.'
				]
			}
		]
	},
	{
		version: '0.31.1',
		datum: '2026-12-17',
		kurz: 'Mehrzeilige Felder verlieren keine Eingaben mehr.',
		abschnitte: [
			{
				bereich: 'Formulare',
				eintraege: [
					'Mehrzeilige Felder, zum Beispiel die Kennungen beim Anfragen eines Transports, behalten, was du eingibst oder scannst, auch wenn die Seite noch lädt.'
				]
			},
			{
				bereich: 'Einstellungen',
				eintraege: [
					'Nach dem Speichern eines Merkmals stehen seine Werte wieder im Feld. Bisher war das Feld danach leer.'
				]
			}
		]
	},
	{
		version: '0.31.0',
		datum: '2026-12-17',
		kurz: 'Jede Seite sagt unter der Überschrift, wofür sie da ist.',
		abschnitte: [
			{
				bereich: 'Alle Seiten',
				eintraege: [
					'Auch Startseite, Benachrichtigungen, Erfassen und die Verwaltung haben jetzt einen Satz unter der Überschrift, der sagt, was du dort tust.'
				]
			}
		]
	},
	{
		version: '0.30.0',
		datum: '2026-12-17',
		kurz: 'Handy und Handscanner im ruhigeren Aussehen.',
		abschnitte: [
			{
				bereich: 'Scannen',
				eintraege: [
					'Am Handy stehen die Scan-Aufgaben als eine Liste untereinander. Der aktuelle Schritt ist hervorgehoben.'
				]
			}
		]
	},
	{
		version: '0.29.0',
		datum: '2026-12-17',
		kurz: 'Einstellungen übersichtlicher.',
		abschnitte: [
			{
				bereich: 'Einstellungen',
				eintraege: [
					'Auf großen Bildschirmen steht links, worum es in einer Gruppe geht, rechts stehen die Einstellungen dazu.'
				]
			}
		]
	},
	{
		version: '0.28.0',
		datum: '2026-12-17',
		kurz: 'Fächer zeigen ihren Zustand mit Punkt und Wort.',
		abschnitte: [
			{
				bereich: 'Lager',
				eintraege: [
					'Jedes Fach zeigt mit einem Punkt und einem Wort, ob es frei, belegt, gesperrt oder überbelegt ist. Eine Legende erklärt die Punkte.'
				]
			}
		]
	},
	{
		version: '0.27.0',
		datum: '2026-12-17',
		kurz: 'Das Lager zeigt oben die wichtigsten Zahlen.',
		abschnitte: [
			{
				bereich: 'Lager',
				eintraege: [
					'Oben siehst du auf einen Blick, wie viele Plätze frei sind, was bereitsteht und was außerhalb des Lagers wartet.'
				]
			}
		]
	},
	{
		version: '0.26.0',
		datum: '2026-12-17',
		kurz: 'Die Detailseite ist aufgeräumter.',
		abschnitte: [
			{
				bereich: 'Detailseite',
				eintraege: [
					'Auf der Detailseite steht die Kennung über dem Namen, der Ort ganz oben in den Angaben. Auf großen Bildschirmen steht der Verlauf rechts daneben.',
					'Der Status hat eine feste Farbe: im Bestand grün, außer Haus blau, ausgesondert grau.'
				]
			}
		]
	},
	{
		version: '0.25.0',
		datum: '2026-12-16',
		kurz: 'Bestand sieht ruhiger aus.',
		abschnitte: [
			{
				bereich: 'Alle Seiten',
				eintraege: [
					'Listen und Abschnitte liegen auf einer gemeinsamen Fläche, zwischen den Gruppen ist mehr Platz, Farben sind gedämpfter.'
				]
			}
		]
	},
	{
		version: '0.24.0',
		datum: '2026-12-16',
		kurz: 'Lager, Scannen und Transporte erklären sich selbst.',
		abschnitte: [
			{
				bereich: 'Scannen',
				eintraege: ['Jede Scan-Aufgabe sagt, wofür sie da ist und wie sie abläuft.']
			},
			{
				bereich: 'Lager einrichten',
				eintraege: ['Das „i“ neben Fassung und Art der Fächer erklärt, was die Angaben bewirken.']
			}
		]
	},
	{
		version: '0.23.0',
		datum: '2026-12-16',
		kurz: 'Einstellungen nach Zweck geordnet, Erklärungen über das „i“.',
		abschnitte: [
			{
				bereich: 'Einstellungen',
				eintraege: [
					'Die Einstellungen eines Bereichs sind nach Zweck gegliedert: Erfassen, Wohin es geht, Belege und Mails, Bezeichnungen.',
					'Beim Anlegen einer Art zeigt eine Vorschau die erste Kennung.'
				]
			},
			{
				bereich: 'Hilfe',
				eintraege: ['Ein Klick auf das „i“ öffnet eine kurze Erklärung in einer Blase.']
			}
		]
	},
	{
		version: '0.22.0',
		datum: '2026-12-16',
		kurz: 'Jeder Bereich benennt seine Dinge selbst.',
		abschnitte: [
			{
				bereich: 'Einstellungen',
				eintraege: [
					'Unter „Einstellungen › Begriffe“ legt die Bereichsverwaltung fest, wie die Dinge im Bereich heißen. Die Wörter erscheinen dann überall: in Menüs, Knöpfen, Meldungen, Belegen und Exporten.'
				]
			}
		]
	}
];
