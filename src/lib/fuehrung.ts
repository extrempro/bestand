/**
 * Führung beim ersten Anmelden (Baukasten „Hilfe in der App“): wenige Stationen, jede hebt
 * ein echtes Element der Oberfläche hervor. Welche Stationen vorkommen, ergibt sich aus dem,
 * was die Person sieht: Fehlt das Ziel (andere Rolle, Funktion des Bereichs), entfällt die Station.
 * Liegt ein Menüpunkt am Handy unter „Mehr“, zeigt die Station auf „Mehr“.
 */
import type { Begriffe } from './begriffe.ts';

export interface Station {
	id: string;
	titel: string;
	text: string;
	/** Werte von data-fuehrung, das erste sichtbare Element gewinnt; ohne Ziel: Station ohne Hervorhebung */
	ziel?: string[];
	/** Station entfällt, wenn keins der Ziele vorhanden ist */
	nurMitZiel?: boolean;
}

export function stationen(B: Begriffe): Station[] {
	return [
		{
			id: 'willkommen',
			titel: 'Willkommen bei Bestand',
			text: 'In ein paar Schritten zeige ich dir, wo du was findest. Mit „Beenden“ oder Esc hörst du jederzeit auf.'
		},
		{
			id: 'bereich',
			titel: 'Dein Bereich',
			text: 'Hier wählst du den Bereich. Jeder Bereich hat eigene Bestände, ein eigenes Lager und eigene Rollen.',
			ziel: ['bereich'],
			nurMitZiel: true
		},
		{
			id: 'bestand',
			titel: 'Bestand',
			text: `Hier findest du alle ${B.teil.mehr} und Mengenartikel: suchen, filtern, öffnen.`,
			ziel: ['bestand'],
			nurMitZiel: true
		},
		{
			id: 'lager',
			titel: 'Lager',
			text: 'Wo etwas steht und wie viel Platz noch frei ist.',
			ziel: ['lager', 'mehr'],
			nurMitZiel: true
		},
		{
			id: 'scannen',
			titel: 'Scannen',
			text: 'Ein- und auslagern, beladen oder den Status setzen – mit Handscanner, Kamera oder Tastatur.',
			ziel: ['scannen'],
			nurMitZiel: true
		},
		{
			id: 'transporte',
			titel: 'Transporte',
			text: 'Hier fragst du Transporte an bzw. beantwortest sie. Über jede Antwort bekommst du einen Hinweis.',
			ziel: ['transporte', 'mehr'],
			nurMitZiel: true
		},
		{
			id: 'stapler',
			titel: 'Stapler-Aufträge',
			text: `Aus bestätigten Transporten: ${B.traeger.mehr} holen und bringen, Schritt für Schritt per Scan.`,
			ziel: ['stapler'],
			nurMitZiel: true
		},
		{
			id: 'aenderungen',
			titel: B.aenderung.mehr,
			text: `Hier stehen die offenen ${B.aenderung.mehr}. Den Status setzt du auf der Seite des Scheins.`,
			ziel: ['aenderungen', 'mehr'],
			nurMitZiel: true
		},
		{
			id: 'einstellungen',
			titel: 'Einstellungen',
			text: 'Als Bereichsverwaltung legst du hier fest, was man erfassen kann, wohin Dinge gehen und wie sie heißen.',
			ziel: ['einstellungen', 'mehr'],
			nurMitZiel: true
		},
		{
			id: 'verwaltung',
			titel: 'Verwaltung',
			text: 'Bereiche, Rollen, Begriffe, Terminplan, Rückmeldungen und Protokoll – nur für System-Admins.',
			ziel: ['verwaltung', 'mehr'],
			nurMitZiel: true
		},
		{
			id: 'glocke',
			titel: 'Was gibt es Neues?',
			text: 'Die Glocke zeigt Hinweise, die dich betreffen. Die Zahl sagt, wie viele ungelesen sind.',
			ziel: ['glocke'],
			nurMitZiel: true
		},
		{
			id: 'konto',
			titel: 'Hilfe und Einstellungen',
			text: 'Hier findest du das Handbuch, die Neuigkeiten, „Rückmeldung geben“, die Darstellung und diese Führung. Viel Erfolg!',
			ziel: ['konto']
		}
	];
}
