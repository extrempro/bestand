/**
 * Technische Angaben zu einer Rückmeldung (seit 0.57.0). Der Browser sammelt sie
 * (lib/diagnose.ts), die Person sieht sie vor dem Senden und kann sie abwählen. Der Server
 * übernimmt nur die festen Schlüssel unten, gekürzt und bereinigt (bereinigeTechnik).
 * Bewusst nicht: Bildschirminhalt, Eingaben, besuchte Seiten, Klicks.
 */
import { cleanLabel } from './lager.ts';

export const MAX_FEHLER = 10;

export type FehlerEintrag = { zeit: string; art: 'js' | 'anfrage'; text: string };

export type Technik = {
	browser?: string;
	system?: string;
	fenster?: string;
	bildschirm?: string;
	zoom?: number;
	darstellung?: 'hell' | 'dunkel';
	sprache?: string;
	zeitzone?: string;
	installiert?: boolean;
	online?: boolean;
	swAktiv?: boolean;
	swWartet?: boolean;
	handscanner?: boolean;
	fehlernummer?: string;
	fehler?: FehlerEintrag[];
};

const TEXT: Record<string, number> = {
	browser: 80,
	system: 80,
	fenster: 40,
	bildschirm: 40,
	sprache: 20,
	zeitzone: 60
};
const BOOL = ['installiert', 'online', 'swAktiv', 'swWartet', 'handscanner'] as const;
const NUMMER = /^F-[0-9A-Z]{6}$/;
/** Etwas unter der Grenze der Datenbank (8192 Byte, Prüfung `feedback_technik`) */
export const TECHNIK_MAX_BYTES = 8000;
const ZEIT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;

/** Nur bekannte Schlüssel mit passendem Typ; alles andere fällt weg. Gibt null zurück, wenn nichts bleibt. */
export function bereinigeTechnik(raw: unknown): Technik | null {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const o = raw as Record<string, unknown>;
	const t: Technik = {};
	for (const [k, max] of Object.entries(TEXT)) {
		const v = o[k];
		if (typeof v === 'string') {
			const c = cleanLabel(v, max);
			if (c) (t as Record<string, unknown>)[k] = c;
		}
	}
	for (const k of BOOL) if (typeof o[k] === 'boolean') t[k] = o[k] as boolean;
	if (typeof o.zoom === 'number' && Number.isFinite(o.zoom) && o.zoom > 0 && o.zoom <= 10)
		t.zoom = Math.round(o.zoom * 100) / 100;
	if (o.darstellung === 'hell' || o.darstellung === 'dunkel') t.darstellung = o.darstellung;
	if (typeof o.fehlernummer === 'string' && NUMMER.test(o.fehlernummer))
		t.fehlernummer = o.fehlernummer;
	if (Array.isArray(o.fehler)) {
		const f: FehlerEintrag[] = [];
		for (const e of o.fehler.slice(-MAX_FEHLER)) {
			if (!e || typeof e !== 'object') continue;
			const x = e as Record<string, unknown>;
			if (typeof x.zeit !== 'string' || !ZEIT.test(x.zeit)) continue;
			if (x.art !== 'js' && x.art !== 'anfrage') continue;
			const text = typeof x.text === 'string' ? cleanLabel(x.text, 300) : '';
			if (text) f.push({ zeit: x.zeit, art: x.art, text });
		}
		if (f.length) t.fehler = f;
	}
	// Grenze der Datenbank zählt Bytes (Mehrbyte-Zeichen): älteste Fehler weglassen, bis es passt
	const bytes = (x: Technik) => new TextEncoder().encode(JSON.stringify(x)).length;
	while (t.fehler?.length && bytes(t) > TECHNIK_MAX_BYTES) {
		t.fehler.shift();
		if (!t.fehler.length) delete t.fehler;
	}
	if (bytes(t) > TECHNIK_MAX_BYTES) return null;
	return Object.keys(t).length ? t : null;
}

/** Für Anzeige und „Angaben kopieren“: eine Zeile je Angabe, ohne Namen. */
export function technikZeilen(t: Technik): [string, string][] {
	const ja = (b: boolean | undefined) => (b === undefined ? undefined : b ? 'ja' : 'nein');
	const z: [string, string | undefined][] = [
		['Browser', t.browser],
		['System', t.system],
		[
			'Fenster',
			[t.fenster, t.zoom ? `Zoom ${Math.round(t.zoom * 100)} %` : undefined, t.darstellung]
				.filter(Boolean)
				.join(' · ') || undefined
		],
		['Bildschirm', t.bildschirm],
		['Sprache, Zeitzone', [t.sprache, t.zeitzone].filter(Boolean).join(' · ') || undefined],
		['Als App installiert', ja(t.installiert)],
		['Online', ja(t.online)],
		[
			'Service Worker',
			t.swAktiv === undefined
				? undefined
				: `${t.swAktiv ? 'aktiv' : 'nicht aktiv'}${t.swWartet ? ', Update wartet' : ''}`
		],
		['Handscanner-Modus', ja(t.handscanner)],
		['Fehlernummer', t.fehlernummer]
	];
	const out = z.filter((x): x is [string, string] => !!x[1]);
	for (const f of t.fehler ?? [])
		out.push([
			f.art === 'js' ? 'Fehler im Browser' : 'Anfrage fehlgeschlagen',
			`${f.zeit.slice(11, 19)} ${f.text}`
		]);
	return out;
}
