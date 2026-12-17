/**
 * Teile und Mengenartikel (Spec Kap. 6.1, 9): Zustand, Status, Prüfungen,
 * die Server und Oberfläche gemeinsam nutzen. Fachliche Namen der Arten und
 * Merkmale stehen nur in den Daten.
 */
import type { AttributeType, Choice, SizeKind } from './bereich.ts';
import { cleanLabel } from './lager.ts';

export const CONDITIONS = ['good', 'worn', 'repair', 'broken'] as const;
export type Condition = (typeof CONDITIONS)[number];
export const CONDITION_LABELS: Record<Condition, string> = {
	good: 'gut',
	worn: 'Gebrauchsspuren',
	repair: 'muss repariert werden',
	broken: 'defekt'
};

export const ITEM_STATUSES = ['stock', 'out', 'retired'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];
export const ITEM_STATUS_LABELS: Record<ItemStatus, string> = {
	stock: 'im Bestand',
	out: 'außer Haus',
	retired: 'ausgesondert'
};

/** Farbe der Status-Pille (Richtlinien: Grün = in Ordnung, Blau = in Bewegung, Grau = abgeschlossen) */
export const ITEM_STATUS_PILLE: Record<ItemStatus, string> = {
	stock: 'ok',
	out: 'info',
	retired: ''
};

/** Einträge je Seite in Listen (Spec 6.1), dann „Weitere N anzeigen“ */
export const PAGE_SIZE = 20;
/** Fotos je Teil */
export const MAX_PHOTOS = 8;
/** Größte Bilddatei beim Hochladen */
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export interface AttributeDef {
	id: string;
	name: string;
	type: AttributeType;
	choices: Choice[];
	required: boolean;
	active: boolean;
}
export type AttributeValue = string | number | boolean;

/**
 * Merkmale aus dem Formular (`m_<id>`) gegen die Definitionen prüfen.
 * Unbekannte oder ausgeblendete Merkmale werden nicht übernommen.
 */
export function checkAttributes(
	defs: AttributeDef[],
	read: (id: string) => string
): { values: Record<string, AttributeValue>; errors: Record<string, string> } {
	const values: Record<string, AttributeValue> = {};
	const errors: Record<string, string> = {};
	for (const d of defs) {
		if (!d.active) continue;
		const raw = read(d.id).trim();
		if (raw === '') {
			if (d.required && d.type !== 'bool') errors[d.id] = `„${d.name}“ ist Pflicht.`;
			if (d.type === 'bool') values[d.id] = false;
			continue;
		}
		switch (d.type) {
			case 'select':
			case 'color': {
				const c = d.choices.find((x) => x.label === raw);
				if (!c) errors[d.id] = `„${d.name}“: bitte einen Wert aus der Liste wählen.`;
				else values[d.id] = c.label;
				break;
			}
			case 'number':
			case 'measure': {
				const n = Number(raw.replace(',', '.'));
				if (!/^-?\d{1,9}([.,]\d{1,3})?$/.test(raw) || !Number.isFinite(n)) {
					errors[d.id] = `„${d.name}“: bitte eine Zahl.`;
				} else values[d.id] = n;
				break;
			}
			case 'bool':
				values[d.id] = raw === '1';
				break;
			case 'text':
				// wie Bezeichnungen: NFKC, keine unsichtbaren Zeichen, höchstens 200 Zeichen
				values[d.id] = cleanLabel(raw, 200);
				break;
		}
	}
	return { values, errors };
}

/** Größe nach der Größenart der Art prüfen; leer erlaubt. */
export function checkSize(kind: SizeKind, raw: string): { size: string | null; error?: string } {
	const v = raw.trim();
	if (!v || kind === 'none') return { size: null };
	if (kind === 'head') {
		return /^\d{2}$/.test(v) && Number(v) >= 40 && Number(v) <= 70
			? { size: v }
			: { size: null, error: 'Kopfumfang in cm, 40 bis 70.' };
	}
	if (kind === 'shoe') {
		return /^\d{2}(,5)?$/.test(v) &&
			Number(v.replace(',', '.')) >= 15 &&
			Number(v.replace(',', '.')) <= 55
			? { size: v }
			: { size: null, error: 'Schuhgröße 15 bis 55, auch halbe (z. B. 42,5).' };
	}
	return /^[A-Za-z0-9/ -]{1,10}$/.test(v)
		? { size: v.toUpperCase() }
		: { size: null, error: 'Größe: höchstens 10 Zeichen, z. B. 48 oder XL.' };
}

/** Höchster Wert (20 Mio. Euro) und höchstes Gewicht (100 t) */
export const MAX_VALUE_CENTS = 2_000_000_000;
export const MAX_WEIGHT_GRAMS = 100_000_000;

/** ISO-3166-1-Alpha-2-Codes (offiziell vergeben). */
export const COUNTRIES = new Set(
	(
		'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
		'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
		'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
		'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT ' +
		'MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
		'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG ' +
		'UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
	).split(' ')
);

/** Wert in Euro (Text mit Komma) → Cent. */
export function parseEuro(raw: string): number | null | 'invalid' {
	const v = raw.trim().replace(/\s|€/g, '');
	if (!v) return null;
	const m = /^(\d{1,8})(?:[.,](\d{1,2}))?$/.exec(v);
	if (!m) return 'invalid';
	const cents = Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0'));
	// Spalte integer: höchstens 20 Mio. Euro
	return cents <= MAX_VALUE_CENTS ? cents : 'invalid';
}

export function formatEuro(cents: number | null): string {
	if (cents === null) return '';
	return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

/** Gewicht in kg (Text) → Gramm. */
export function parseKg(raw: string): number | null | 'invalid' {
	const v = raw.trim();
	if (!v) return null;
	if (!/^\d{1,6}([.,]\d{1,3})?$/.test(v)) return 'invalid';
	const g = Math.round(Number(v.replace(',', '.')) * 1000);
	return g <= MAX_WEIGHT_GRAMS ? g : 'invalid';
}

/** Ursprungsland als ISO-3166-Code (zwei Buchstaben). */
export function parseCountry(raw: string): string | null | 'invalid' {
	const v = raw.trim().toUpperCase();
	if (!v) return null;
	return COUNTRIES.has(v) ? v : 'invalid';
}

/** Bildtyp am Inhalt erkennen (nur JPEG, PNG, WebP). */
export function sniffImage(head: Uint8Array): 'jpeg' | 'png' | 'webp' | null {
	if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpeg';
	if (
		head.length >= 8 &&
		[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => head[i] === b)
	)
		return 'png';
	if (
		head.length >= 12 &&
		String.fromCharCode(...head.subarray(0, 4)) === 'RIFF' &&
		String.fromCharCode(...head.subarray(8, 12)) === 'WEBP'
	)
		return 'webp';
	return null;
}
