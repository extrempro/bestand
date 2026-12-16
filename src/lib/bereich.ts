/**
 * Bereichseinstellungen ohne Datenbank (Spec Kap. 6.10, 8): Profile, Arten
 * mit Größenart und Kennungsaufbau, Merkmale, Kataloge (Schlagworte, Prüfstatus, Orte außerhalb).
 * Gilt auf dem Server und im Browser.
 */
import type { Begriffe } from './begriffe.ts';
import { cleanLabel } from './lager.ts';

export const PROFILES = ['carrier', 'textile', 'care'] as const;
export type Profile = (typeof PROFILES)[number];
export const PROFILE_LABELS: Record<Profile, string> = {
	carrier: 'Träger',
	textile: 'Textil',
	care: 'Pflege'
};

/**
 * Funktionen, die ein Profil einschaltet (Spec Kap. 6.10). Alles andere
 * (Teile, Mengenartikel, Lager, Merklisten, Lieferschein, Änderungsscheine,
 * Etiketten, Export, Scan „Status setzen“) hat jeder Bereich.
 */
export const FEATURES = ['carriers', 'transports', 'customs'] as const;
export type Feature = (typeof FEATURES)[number];
const PROFILE_FEATURES: Record<Profile, readonly Feature[]> = {
	carrier: ['carriers', 'transports', 'customs'],
	textile: [],
	care: []
};

/** Eingeschaltete Funktionen aus den Profilen eines Bereichs. */
export function featuresOf(profiles: readonly string[]): Record<Feature, boolean> {
	const on = new Set<Feature>();
	for (const p of profiles)
		if (Object.hasOwn(PROFILE_FEATURES, p))
			for (const f of PROFILE_FEATURES[p as Profile]) on.add(f);
	return {
		carriers: on.has('carriers'),
		transports: on.has('transports'),
		customs: on.has('customs')
	};
}

export const SIZE_KINDS = ['none', 'clothing', 'head', 'shoe'] as const;
export type SizeKind = (typeof SIZE_KINDS)[number];
export const SIZE_KIND_LABELS: Record<SizeKind, string> = {
	none: 'keine',
	clothing: 'Konfektionsgröße mit Maßen',
	head: 'Kopfumfang in cm',
	shoe: 'Schuhgröße'
};

export const ATTRIBUTE_TYPES = ['select', 'number', 'text', 'color', 'measure', 'bool'] as const;
export type AttributeType = (typeof ATTRIBUTE_TYPES)[number];
export const ATTRIBUTE_TYPE_LABELS: Record<AttributeType, string> = {
	select: 'Auswahl',
	number: 'Zahl',
	text: 'Text',
	color: 'Farbe',
	measure: 'Maß (cm)',
	bool: 'Ja/Nein'
};

export const CATALOGS = ['tag', 'check', 'place'] as const;
export type Catalog = (typeof CATALOGS)[number];
export const CATALOG_LABELS: Record<
	Catalog,
	{ titel: string; eintrag: string; hilfe: (B: Begriffe) => string }
> = {
	tag: {
		titel: 'Schlagworte',
		eintrag: 'Schlagwort',
		hilfe: (B) => `Mehrere je ${B.teil.ein} möglich, vor allem zum Filtern, z. B. „empfindlich“.`
	},
	check: {
		titel: 'Prüfstatus',
		eintrag: 'Prüfstatus',
		hilfe: (B) => `Genau ein Zustand je ${B.teil.ein}, z. B. „geprüft“ oder „Prüfung fällig“.`
	},
	place: {
		titel: 'Orte außerhalb',
		eintrag: 'Ort',
		hilfe: () =>
			'Stehen als Ziel zur Auswahl, wenn etwas aus dem Lager gebracht wird, z. B. „Außenlager“.'
	}
};

/** Eine Auswahlmöglichkeit; Farben mit optionalem Farbcode. */
export interface Choice {
	label: string;
	hex?: string;
}

export type Problem = string;

/**
 * Auswahlwerte aus einem Textfeld: eine je Zeile. Bei Farben optional mit
 * Farbcode am Ende, z. B. „Dunkelrot #8b0000“.
 */
export function parseChoices(
	text: string,
	withColor: boolean
): { choices: Choice[]; problems: Problem[] } {
	const problems: Problem[] = [];
	const choices: Choice[] = [];
	const seen = new Set<string>();
	for (const raw of text.split(/\r?\n/)) {
		let line = cleanLabel(raw, 60);
		if (!line) continue;
		let hex: string | undefined;
		if (withColor) {
			const m = /\s*(#[0-9a-f]{6})$/i.exec(line);
			if (m) {
				hex = m[1].toLowerCase();
				line = line.slice(0, m.index).trim();
			} else if (/#\S*$/.test(line)) {
				problems.push(`„${line}“: Farbcode bitte als #rrggbb, z. B. #8b0000.`);
				continue;
			}
		}
		if (!line) {
			problems.push('Jeder Wert braucht einen Namen.');
			continue;
		}
		const key = line.toLowerCase();
		if (seen.has(key)) {
			problems.push(`„${line}“ kommt doppelt vor.`);
			continue;
		}
		seen.add(key);
		choices.push(hex ? { label: line, hex } : { label: line });
	}
	if (choices.length > 200) problems.push('Höchstens 200 Werte.');
	return { choices, problems };
}

export function choicesToText(choices: Choice[]): string {
	return choices.map((c) => (c.hex ? `${c.label} ${c.hex}` : c.label)).join('\n');
}

export const CODE_PREFIX = /^[A-Z]{1,4}$/;

/** Kennung eines Teils: Vorsilbe, Trennzeichen, Nummer mit Stellen, z. B. „PD-0001“. */
export function itemCode(prefix: string, separator: '' | '-', digits: number, n: number): string {
	return prefix + separator + String(n).padStart(digits, '0');
}
