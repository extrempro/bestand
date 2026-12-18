/**
 * Branding des Betreibers (seit 0.46.0): Akzentfarbe für die ganze App (Verwaltung) und
 * Kennfarbe je Bereich (Bereichseinstellungen). Gespeichert werden nur Farben, die den
 * Kontrast erfüllen; sonst kommt ein Vorschlag zurück (lib/farbe.ts).
 */
import { eq } from 'drizzle-orm';
import {
	akzentAus,
	akzentCss,
	hexOderNull,
	kennfarbeAus,
	pruefeAkzent,
	pruefeKennfarbe
} from '../farbe.ts';
import { audit } from './audit.ts';
import { db, scoped } from './db/index.ts';
import { appSettings, areaDocuments } from './db/schema.ts';
import type { Who } from './lager.ts';

const AKZENT_KEY = 'branding.accent';
const CACHE_MS = 60_000;
let cache: { at: number; farbe: string | null } | null = null;

export async function loadAkzent(): Promise<string | null> {
	if (cache && Date.now() - cache.at < CACHE_MS) return cache.farbe;
	const [row] = await db
		.select({ value: appSettings.value })
		.from(appSettings)
		.where(eq(appSettings.key, AKZENT_KEY));
	const farbe = hexOderNull((row?.value as { farbe?: unknown } | undefined)?.farbe);
	cache = { at: Date.now(), farbe };
	return farbe;
}

/** CSS für den Kopf der Seite oder leer (neutrales Blau aus app.css). */
export async function akzentStyle(): Promise<string> {
	const farbe = await loadAkzent();
	const a = farbe ? akzentAus(farbe) : null;
	return a ? akzentCss(a) : '';
}

export type FarbErgebnis =
	| { ok: true }
	| { ok: false; message: string; vorschlag?: string; werte?: { karte: number; seite: number } };

/** Akzentfarbe speichern; leer setzt auf das neutrale Blau zurück. */
export async function saveAkzent(who: Who, raw: string): Promise<FarbErgebnis> {
	const leer = raw.trim() === '';
	const farbe = leer ? null : hexOderNull(raw);
	if (!leer && !farbe) return { ok: false, message: 'Bitte eine Farbe als #rrggbb.' };
	if (farbe) {
		const p = pruefeAkzent(farbe);
		if (!p.ok)
			return {
				ok: false,
				message: `Zu wenig Kontrast für Text und Knöpfe (${zahl(p.karte)} : 1 zur Karte, ${zahl(p.seite)} : 1 zur Seite; nötig 4,5 : 1).`,
				vorschlag: akzentAus(farbe)!.hell,
				werte: { karte: p.karte, seite: p.seite }
			};
	}
	if (farbe) {
		await db
			.insert(appSettings)
			.values({ key: AKZENT_KEY, value: { farbe }, updatedBy: who.personId })
			.onConflictDoUpdate({
				target: appSettings.key,
				set: { value: { farbe }, updatedAt: new Date(), updatedBy: who.personId }
			});
	} else {
		await db.delete(appSettings).where(eq(appSettings.key, AKZENT_KEY));
	}
	cache = null;
	await audit({
		category: 'admin',
		action: 'settings.accent_color',
		actorId: who.personId,
		entityType: 'setting',
		entityId: AKZENT_KEY,
		details: { farbe },
		ip: who.ip
	});
	return { ok: true };
}

/** Kennfarbe eines Bereichs speichern (nur Bereichsverwaltung, RLS); leer entfernt sie. */
export async function saveKennfarbe(who: Who, areaId: string, raw: string): Promise<FarbErgebnis> {
	const leer = raw.trim() === '';
	const farbe = leer ? '' : hexOderNull(raw);
	if (farbe === null) return { ok: false, message: 'Bitte eine Farbe als #rrggbb.' };
	if (farbe) {
		const p = pruefeKennfarbe(farbe);
		if (!p.ok)
			return {
				ok: false,
				message: `Zu wenig Kontrast für Punkt und Streifen (${zahl(p.karte)} : 1 zur Karte, ${zahl(p.seite)} : 1 zur Seite; nötig 3 : 1).`,
				vorschlag: kennfarbeAus(farbe)!.hell,
				werte: { karte: p.karte, seite: p.seite }
			};
	}
	try {
		const r = await scoped(who.personId, (tx) =>
			tx
				.insert(areaDocuments)
				.values({ areaId, color: farbe })
				.onConflictDoUpdate({
					target: areaDocuments.areaId,
					set: { color: farbe, updatedAt: new Date() }
				})
				.returning({ areaId: areaDocuments.areaId })
		);
		if (!r.length) return { ok: false, message: 'Kein Recht.' };
	} catch (e) {
		const code =
			(e as { code?: string; cause?: { code?: string } }).cause?.code ??
			(e as { code?: string }).code;
		if (code === '42501') return { ok: false, message: 'Kein Recht.' };
		throw e;
	}
	await audit({
		category: 'admin',
		action: 'area.color',
		actorId: who.personId,
		areaId,
		entityType: 'area',
		entityId: areaId,
		details: { farbe: farbe || null },
		ip: who.ip
	});
	return { ok: true };
}

const zahl = (x: number) => x.toLocaleString('de-DE', { maximumFractionDigits: 1 });
