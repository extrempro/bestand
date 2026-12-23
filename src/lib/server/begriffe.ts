/**
 * Begriffe je Bereich und der globale Projektbegriff (lib/begriffe.ts).
 * Bereich: Tabelle area_document (RLS, ändern nur Bereichsverwaltung).
 * Projekt: app_setting (nur Besitzer-Verbindung, ändern nur System-Admin über
 * die Verwaltung).
 */
import { eq } from 'drizzle-orm';
import {
	BEREICHS_BEGRIFFE,
	begriffe,
	GENERA,
	parseBegriff,
	parseDatumWort,
	type Begriff,
	type Begriffe
} from '../begriffe.ts';
import { audit } from './audit.ts';
import { db, scoped } from './db/index.ts';
import { appSettings, areaDocuments } from './db/schema.ts';
import type { Who } from './lager.ts';

const PROJEKT_KEY = 'begriffe.projekt';
let projektCache: { at: number; v: unknown } | null = null;

/** Globaler Projektbegriff (roh, wird in begriffe() geprüft); kurz zwischengespeichert. */
export async function loadProjektBegriff(): Promise<unknown> {
	if (projektCache && Date.now() - projektCache.at < 30_000) return projektCache.v;
	const [row] = await db
		.select({ value: appSettings.value })
		.from(appSettings)
		.where(eq(appSettings.key, PROJEKT_KEY));
	projektCache = { at: Date.now(), v: row?.value ?? null };
	return projektCache.v;
}

/** Begriffe eines Bereichs für eine Person (RLS). */
export async function loadBegriffe(personId: string, areaId: string): Promise<Begriffe> {
	const [[row], projekt] = await Promise.all([
		scoped(personId, (tx) =>
			tx
				.select({ terms: areaDocuments.terms })
				.from(areaDocuments)
				.where(eq(areaDocuments.areaId, areaId))
		),
		loadProjektBegriff()
	]);
	return begriffe(row?.terms, projekt);
}

/** Begriffe eines Bereichs für Worker, PDF und Hinweise (Besitzer-Verbindung). */
export async function begriffeFuerBereich(areaId: string): Promise<Begriffe> {
	const [[row], projekt] = await Promise.all([
		db
			.select({ terms: areaDocuments.terms })
			.from(areaDocuments)
			.where(eq(areaDocuments.areaId, areaId)),
		loadProjektBegriff()
	]);
	return begriffe(row?.terms, projekt);
}

/** Begriff aus einem Formular: `<praefix>-ein`, `-mehr`, `-genus`. */
export function begriffAusFormular(f: FormData, praefix: string): Begriff | null {
	const t = (k: string) => {
		const v = f.get(`${praefix}-${k}`);
		return typeof v === 'string' ? v.slice(0, 60) : '';
	};
	const genus = t('genus');
	return parseBegriff({
		ein: t('ein'),
		mehr: t('mehr'),
		genus: (GENERA as readonly string[]).includes(genus) ? genus : ''
	});
}

export type BegriffeErgebnis =
	{ ok: true } | { ok: false; errors: Record<string, string>; message?: string };

const FEHLER =
	'Bitte Einzahl und Mehrzahl mit 2–30 Zeichen (Buchstaben, Ziffern, Leerzeichen, Bindestrich) und das Geschlecht angeben.';

/** Begriffe des Bereichs speichern (Bereichsverwaltung). */
export async function saveBegriffe(
	who: Who,
	areaId: string,
	f: FormData
): Promise<BegriffeErgebnis> {
	const errors: Record<string, string> = {};
	const terms: Record<string, Begriff> = {};
	for (const k of BEREICHS_BEGRIFFE) {
		const b = begriffAusFormular(f, k);
		if (b) terms[k] = b;
		else errors[k] = FEHLER;
	}
	if (Object.keys(errors).length) return { ok: false, errors };
	try {
		const r = await scoped(who.personId, (tx) =>
			tx
				.insert(areaDocuments)
				.values({ areaId, terms })
				.onConflictDoUpdate({
					target: areaDocuments.areaId,
					set: { terms, updatedAt: new Date() }
				})
				.returning({ areaId: areaDocuments.areaId })
		);
		if (!r.length) return { ok: false, errors: {}, message: 'Kein Recht.' };
	} catch (e) {
		const code =
			(e as { code?: string; cause?: { code?: string } }).cause?.code ??
			(e as { code?: string }).code;
		if (code === '42501') return { ok: false, errors: {}, message: 'Kein Recht.' };
		throw e;
	}
	await audit({
		category: 'admin',
		action: 'area.terms',
		actorId: who.personId,
		areaId,
		entityType: 'area',
		entityId: areaId,
		details: { terms },
		ip: who.ip
	});
	return { ok: true };
}

/** Globalen Projektbegriff speichern (nur System-Admin; die Route prüft). */
export async function saveProjektBegriff(who: Who, f: FormData): Promise<BegriffeErgebnis> {
	const wort = begriffAusFormular(f, 'projekt');
	if (!wort) return { ok: false, errors: { projekt: FEHLER } };
	const datum = parseDatumWort(String(f.get('projekt-datum') ?? '').slice(0, 60));
	if (datum === null)
		return {
			ok: false,
			errors: {
				datum: 'Bitte 2–30 Zeichen (Buchstaben, Ziffern, Leerzeichen, Bindestrich) oder leer.'
			}
		};
	const b: Begriff = datum ? { ...wort, datum } : wort;
	await db
		.insert(appSettings)
		.values({ key: PROJEKT_KEY, value: b, updatedBy: who.personId })
		.onConflictDoUpdate({
			target: appSettings.key,
			set: { value: b, updatedAt: new Date(), updatedBy: who.personId }
		});
	projektCache = null;
	await audit({
		category: 'admin',
		action: 'settings.project_term',
		actorId: who.personId,
		entityType: 'setting',
		entityId: PROJEKT_KEY,
		details: { term: b },
		ip: who.ip
	});
	return { ok: true };
}
