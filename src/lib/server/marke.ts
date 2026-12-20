/**
 * Branding des Betreibers (seit 0.46.0): Akzentfarbe für die ganze App (Verwaltung) und
 * Kennfarbe je Bereich (Bereichseinstellungen). Gespeichert werden nur Farben, die den
 * Kontrast erfüllen; sonst kommt ein Vorschlag zurück (lib/farbe.ts).
 * Seit 0.47.0 dazu ein eigenes Logo: Typ am Inhalt geprüft, der Worker kodiert neu
 * (worker/marke.ts); ausgeliefert wird nur die neu kodierte Fassung.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { eq, inArray } from 'drizzle-orm';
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
import { AttemptLimiter } from './rate-limit.ts';
import type { Who } from './lager.ts';
import { filesDir } from './teile.ts';
import { sniffImage } from '../teile.ts';
import { cleanLabel } from '../lager.ts';

const AKZENT_KEY = 'branding.accent';
export const LOGO_KEY = 'branding.logo';
/** Höchstgröße eines Logos beim Hochladen */
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
/** Obergrenze für die ganze Anfrage (Logo plus Formular), vor dem Einlesen geprüft */
export const LOGO_MAX_ANFRAGE = LOGO_MAX_BYTES + 64 * 1024;
/** Je Prozess zwischengespeichert: bei mehreren Instanzen wirkt eine Änderung spätestens nach einer Minute. */
const CACHE_MS = 60_000;
/** Nach einem Fehler der Datenbank kurz nicht erneut fragen */
const FEHLER_MS = 10_000;
/** Während der Worker ein Logo aufbereitet */
const WARTET_MS = 3_000;

export type Logo = { sha: string; breite: number; hoehe: number };

/**
 * Stand des Logos in app_setting (vom Worker auf ready/failed gesetzt). Bis ein neues Logo
 * fertig ist, gilt das vorige weiter (`vorher`); scheitert die Aufbereitung, bleibt es.
 */
export type LogoStand =
	| { status: 'pending' | 'failed'; id: string; vorher: Logo | null }
	| ({ status: 'ready'; id: string } & Logo);

/**
 * Texte der Anmeldeseite (seit 0.56.0): Überschrift und Satz links, Kontakt für Fragen zum
 * Zugang. Ohne Eintrag gelten neutrale Vorgaben; die Seite ist ohne Anmeldung sichtbar,
 * also nur Text, der ohnehin öffentlich sein darf.
 */
export type Anmeldung = { titel: string; text: string; kontakt: string | null };
export const ANMELDUNG_KEY = 'branding.login';
export const ANMELDUNG_VORGABE: Anmeldung = {
	titel: 'Alles an seinem Platz.',
	text: 'Finden, erfassen, bewegen: Hier siehst du, was wo steht, wohin es unterwegs ist und was als Nächstes ansteht.',
	kontakt: null
};
export const ANMELDUNG_GRENZEN = { titel: 60, text: 240, kontakt: 254 } as const;
// Nur ASCII im Lokalteil, keine mailto-Parameter (?cc=, &body=), keine Unicode-Tricks
const MAIL =
	/^[A-Za-z0-9._+-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

/** Gespeicherten Wert lesen; Unbrauchbares fällt auf die Vorgabe zurück. */
export function anmeldungAus(v: unknown): Anmeldung {
	if (!v || typeof v !== 'object') return ANMELDUNG_VORGABE;
	const o = v as Record<string, unknown>;
	const titel = typeof o.titel === 'string' ? cleanLabel(o.titel, ANMELDUNG_GRENZEN.titel) : '';
	const text = typeof o.text === 'string' ? cleanLabel(o.text, ANMELDUNG_GRENZEN.text) : '';
	const kontakt =
		typeof o.kontakt === 'string' &&
		o.kontakt.length <= ANMELDUNG_GRENZEN.kontakt &&
		MAIL.test(o.kontakt)
			? o.kontakt
			: null;
	return {
		titel: titel || ANMELDUNG_VORGABE.titel,
		text: text || (titel ? '' : ANMELDUNG_VORGABE.text),
		kontakt
	};
}

/**
 * Name der Anwendung (seit 0.58.0): im Kopf, auf der Anmeldeseite, im Browser-Tab, in Mails,
 * Benachrichtigungen und im Manifest. `kurz` für den Startbildschirm; ohne Eintrag gilt der Name.
 * Vorgabe „Bestand“; der Name des Betreibers steht nur in der Datenbank.
 */
export type AppName = { name: string; kurz: string };
export const APPNAME_KEY = 'branding.name';
export const APPNAME_VORGABE: AppName = { name: 'Bestand', kurz: 'Bestand' };
export const APPNAME_GRENZEN = { name: 30, kurz: 12 } as const;

/** Höchstens zwei kombinierende Zeichen je Grundzeichen (sonst ragt der Name über den Rand). */
const nameText = (v: string, max: number) =>
	cleanLabel(v.normalize('NFKC').replace(/(\p{M}{2})\p{M}+/gu, '$1'), max);

/** Nach Zeichengruppen kürzen, nicht mitten in einem Buchstaben mit Akzent. */
function kuerzen(t: string, max: number): string {
	const g = [...new Intl.Segmenter('de', { granularity: 'grapheme' }).segment(t)].map(
		(x) => x.segment
	);
	return g.length <= max ? t : g.slice(0, max).join('').trim();
}

/** Gespeicherten Wert streng lesen; ungültige Teile fallen auf die Vorgabe zurück. */
export function appNameAus(v: unknown): AppName {
	if (!v || typeof v !== 'object' || Array.isArray(v)) return APPNAME_VORGABE;
	const o = v as Record<string, unknown>;
	const name =
		typeof o.name === 'string' ? kuerzen(nameText(o.name, 400), APPNAME_GRENZEN.name) : '';
	if (!name) return APPNAME_VORGABE;
	const kurzRoh =
		typeof o.kurz === 'string' ? kuerzen(nameText(o.kurz, 400), APPNAME_GRENZEN.kurz) : '';
	const kurz = kurzRoh || kuerzen(name, APPNAME_GRENZEN.kurz);
	return { name, kurz };
}

type Marke = {
	farbe: string | null;
	logo: Logo | null;
	wartet: boolean;
	anmeldung: Anmeldung;
	appName: AppName;
};
let cache: { bis: number; marke: Marke } | null = null;
/** Steigt bei jeder Änderung; ein Laden, das davor begann, schreibt nicht in den Zwischenspeicher */
let generation = 0;
let laufend: Promise<Marke> | null = null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SHA = /^[0-9a-f]{64}$/;
const ganz = (x: unknown) => typeof x === 'number' && Number.isInteger(x) && x > 0 && x <= 4096;

function logoAus(o: Record<string, unknown>): Logo | null {
	return typeof o.sha === 'string' && SHA.test(o.sha) && ganz(o.breite) && ganz(o.hoehe)
		? { sha: o.sha, breite: o.breite as number, hoehe: o.hoehe as number }
		: null;
}

/** Logo, das gerade gilt (fertig oder das vorige während bzw. nach einer gescheiterten Aufbereitung) */
export function geltendesLogo(s: LogoStand | null): Logo | null {
	if (!s) return null;
	if (s.status === 'ready') return { sha: s.sha, breite: s.breite, hoehe: s.hoehe };
	return s.vorher;
}

/** Gespeicherten Wert streng lesen; alles Unerwartete gilt als kein Logo. */
export function logoStandAus(v: unknown): LogoStand | null {
	if (!v || typeof v !== 'object') return null;
	const o = v as Record<string, unknown>;
	if (typeof o.id !== 'string' || !UUID.test(o.id)) return null;
	if (o.status === 'pending' || o.status === 'failed') {
		const vorher =
			o.vorher && typeof o.vorher === 'object'
				? logoAus(o.vorher as Record<string, unknown>)
				: null;
		return { status: o.status, id: o.id, vorher };
	}
	if (
		o.status === 'ready' &&
		typeof o.sha === 'string' &&
		SHA.test(o.sha) &&
		ganz(o.breite) &&
		ganz(o.hoehe)
	)
		return {
			status: 'ready',
			id: o.id,
			sha: o.sha,
			breite: o.breite as number,
			hoehe: o.hoehe as number
		};
	return null;
}

async function loadMarke(): Promise<Marke> {
	const rows = await db
		.select({ key: appSettings.key, value: appSettings.value })
		.from(appSettings)
		.where(inArray(appSettings.key, [AKZENT_KEY, LOGO_KEY, ANMELDUNG_KEY, APPNAME_KEY]));
	const wert = (k: string) => rows.find((r) => r.key === k)?.value;
	const l = logoStandAus(wert(LOGO_KEY));
	return {
		farbe: hexOderNull((wert(AKZENT_KEY) as { farbe?: unknown } | undefined)?.farbe),
		logo: geltendesLogo(l),
		wartet: l?.status === 'pending',
		anmeldung: anmeldungAus(wert(ANMELDUNG_KEY)),
		appName: appNameAus(wert(APPNAME_KEY))
	};
}

export async function loadAkzent(): Promise<string | null> {
	return (await loadMarke()).farbe;
}

export async function loadLogoStand(): Promise<LogoStand | null> {
	const [row] = await db
		.select({ value: appSettings.value })
		.from(appSettings)
		.where(eq(appSettings.key, LOGO_KEY));
	return logoStandAus(row?.value);
}

/** Zwischengespeichert, eine Abfrage für gleichzeitige Anfragen; Fehler ergeben neutrales Blau ohne Logo. */
async function markeGespeichert(): Promise<Marke> {
	if (cache && Date.now() < cache.bis) return cache.marke;
	const begonnen = generation;
	laufend ??= loadMarke()
		.then((marke) => {
			if (begonnen !== generation) return marke;
			// wartet ein Logo auf den Worker (anderer Prozess): nur kurz zwischenspeichern
			cache = { bis: Date.now() + (marke.wartet ? WARTET_MS : CACHE_MS), marke };
			return marke;
		})
		.catch((e) => {
			console.error('Branding nicht lesbar, neutral:', (e as Error).message);
			const marke = {
				farbe: null,
				logo: null,
				wartet: false,
				anmeldung: ANMELDUNG_VORGABE,
				appName: APPNAME_VORGABE
			};
			cache = { bis: Date.now() + FEHLER_MS, marke };
			return marke;
		})
		.finally(() => (laufend = null));
	return laufend;
}

/** CSS für den Kopf der Seite oder leer (neutrales Blau aus app.css); wirft nie. */
export async function akzentStyle(): Promise<string> {
	const { farbe } = await markeGespeichert();
	const a = farbe ? akzentAus(farbe) : null;
	return a ? akzentCss(a) : '';
}

/** Texte der Anmeldeseite (zwischengespeichert); wirft nie. */
export async function anmeldeTexte(): Promise<Anmeldung> {
	return (await markeGespeichert()).anmeldung;
}

/** Für die Verwaltung: ohne Zwischenspeicher. */
export async function loadAnmeldung(): Promise<Anmeldung> {
	return (await loadMarke()).anmeldung;
}

export type AnmeldungErgebnis =
	{ ok: true } | { ok: false; errors: Partial<Record<keyof Anmeldung, string>> };

/** Texte der Anmeldeseite speichern (nur System-Admins, Prüfung in der Route); leer = Vorgabe. */
export async function saveAnmeldung(
	who: Who,
	raw: { titel: string; text: string; kontakt: string }
): Promise<AnmeldungErgebnis> {
	const errors: Partial<Record<keyof Anmeldung, string>> = {};
	const titel = cleanLabel(raw.titel, ANMELDUNG_GRENZEN.titel + 1);
	const text = cleanLabel(raw.text, ANMELDUNG_GRENZEN.text + 1);
	const kontakt = raw.kontakt.trim();
	if ([...titel].length > ANMELDUNG_GRENZEN.titel)
		errors.titel = `Höchstens ${ANMELDUNG_GRENZEN.titel} Zeichen.`;
	if ([...text].length > ANMELDUNG_GRENZEN.text)
		errors.text = `Höchstens ${ANMELDUNG_GRENZEN.text} Zeichen.`;
	if (kontakt && (kontakt.length > ANMELDUNG_GRENZEN.kontakt || !MAIL.test(kontakt)))
		errors.kontakt = 'Bitte eine Mailadresse, z. B. it@example.com.';
	if (Object.keys(errors).length) return { ok: false, errors };
	const leer = !titel && !text && !kontakt;
	if (leer) {
		await db.delete(appSettings).where(eq(appSettings.key, ANMELDUNG_KEY));
	} else {
		const value = { titel, text, kontakt: kontakt || null };
		await db
			.insert(appSettings)
			.values({ key: ANMELDUNG_KEY, value, updatedBy: who.personId })
			.onConflictDoUpdate({
				target: appSettings.key,
				set: { value, updatedAt: new Date(), updatedBy: who.personId }
			});
	}
	cache = null;
	generation++;
	laufend = null;
	await audit({
		category: 'admin',
		action: 'settings.login_texts',
		actorId: who.personId,
		entityType: 'setting',
		entityId: ANMELDUNG_KEY,
		details: { leer, kontakt: !!kontakt },
		ip: who.ip
	});
	return { ok: true };
}

/** Name der Anwendung (zwischengespeichert); wirft nie. */
export async function appName(): Promise<AppName> {
	return (await markeGespeichert()).appName;
}

/** Ungepuffert, für die Verwaltung. */
export async function loadAppName(): Promise<AppName & { gesetzt: boolean }> {
	const [r] = await db
		.select({ value: appSettings.value })
		.from(appSettings)
		.where(eq(appSettings.key, APPNAME_KEY));
	return { ...appNameAus(r?.value), gesetzt: !!r };
}

export type AppNameErgebnis =
	{ ok: true } | { ok: false; errors: Partial<Record<keyof AppName, string>> };

/** Name speichern (nur System-Admins, Prüfung in der Route); leerer Name = Vorgabe. */
export async function saveAppName(
	who: Who,
	raw: { name: string; kurz: string }
): Promise<AppNameErgebnis> {
	const errors: Partial<Record<keyof AppName, string>> = {};
	const name = nameText(raw.name, 400);
	const kurz = nameText(raw.kurz, 400);
	if ([...name].length > APPNAME_GRENZEN.name)
		errors.name = `Höchstens ${APPNAME_GRENZEN.name} Zeichen.`;
	if ([...kurz].length > APPNAME_GRENZEN.kurz)
		errors.kurz = `Höchstens ${APPNAME_GRENZEN.kurz} Zeichen.`;
	if (kurz && !name) errors.name = 'Bitte zuerst den Namen eintragen.';
	if (Object.keys(errors).length) return { ok: false, errors };
	if (!name) {
		await db.delete(appSettings).where(eq(appSettings.key, APPNAME_KEY));
	} else {
		const value = { name, kurz: kurz || null };
		await db
			.insert(appSettings)
			.values({ key: APPNAME_KEY, value, updatedBy: who.personId })
			.onConflictDoUpdate({
				target: appSettings.key,
				set: { value, updatedAt: new Date(), updatedBy: who.personId }
			});
	}
	cache = null;
	generation++;
	laufend = null;
	await audit({
		category: 'admin',
		action: 'settings.app_name',
		actorId: who.personId,
		entityType: 'setting',
		entityId: APPNAME_KEY,
		// der Name ist öffentlich sichtbar: nachvollziehbar, welcher wann galt (keine Personendaten)
		details: { vorgabe: !name, name: name || null, kurz: kurz || null },
		ip: who.ip
	});
	return { ok: true };
}

/** Fertiges Logo für den Kopf oder null; wirft nie. */
export async function aktuellesLogo(): Promise<Logo | null> {
	return (await markeGespeichert()).logo;
}

/** Für die Auslieferung: ohne Zwischenspeicher, damit ein eben fertiges Logo sofort geht. */
export async function logoFuerAuslieferung(sha: string): Promise<Logo | null> {
	if (!SHA.test(sha)) return null;
	const s = await loadLogoStand().catch(() => null);
	if (!s) return null;
	const kandidaten = [geltendesLogo(s), s.status === 'ready' ? null : s.vorher];
	return kandidaten.find((l) => l?.sha === sha) ?? null;
}

/** Pfad des neu kodierten Logos (nur aus dem SHA-256 der Datenbank) */
export function logoPfad(sha: string): string {
	if (!SHA.test(sha)) throw new Error('sha');
	return join(filesDir(), 'marke', `${sha}.webp`);
}

export function logoEingang(id?: string): string {
	const dir = join(filesDir(), 'marke', 'incoming');
	return id ? join(dir, id) : dir;
}

const logoLimiter = new AttemptLimiter({ limit: 10, windowMs: 10 * 60_000 });
let logoLaeuft = false;

/** Logo hochladen (nur System-Admins, prüft die Route); der Worker kodiert neu. */
export async function saveLogo(
	who: Who,
	bytes: Uint8Array
): Promise<{ ok: true } | { ok: false; message: string }> {
	// jeder Versuch zählt, auch abgelehnte
	if (logoLimiter.acquire(who.personId) > 0)
		return { ok: false, message: 'Zu viele Versuche in kurzer Zeit. Bitte später noch einmal.' };
	if (bytes.byteLength === 0) return { ok: false, message: 'Bitte ein Bild wählen.' };
	if (bytes.byteLength > LOGO_MAX_BYTES)
		return { ok: false, message: 'Bild zu groß (höchstens 2 MB).' };
	const kind = sniffImage(bytes.subarray(0, 16));
	if (!kind) return { ok: false, message: 'Nur JPEG, PNG oder WebP (kein SVG).' };
	if (logoLaeuft) return { ok: false, message: 'Es läuft schon ein Upload. Bitte kurz warten.' };
	logoLaeuft = true;
	const id = randomUUID();
	const dir = logoEingang();
	const tmp = join(dir, `${id}.part`);
	try {
		await mkdir(dir, { recursive: true, mode: 0o700 });
		await writeFile(tmp, bytes, { mode: 0o600, flag: 'wx' });
		// erst die Datei, dann der Eintrag: der Worker findet nie einen Eintrag ohne Datei
		await rename(tmp, join(dir, id));
		// das bisher geltende Logo bleibt, bis das neue fertig ist
		const value = {
			status: 'pending',
			id,
			vorher: geltendesLogo(await loadLogoStand())
		} satisfies LogoStand;
		await db
			.insert(appSettings)
			.values({ key: LOGO_KEY, value, updatedBy: who.personId })
			.onConflictDoUpdate({
				target: appSettings.key,
				set: { value, updatedAt: new Date(), updatedBy: who.personId }
			});
	} catch (e) {
		await rm(tmp, { force: true });
		await rm(join(dir, id), { force: true });
		throw e;
	} finally {
		logoLaeuft = false;
	}
	cache = null;
	generation++;
	laufend = null;
	await audit({
		category: 'admin',
		action: 'settings.logo',
		actorId: who.personId,
		entityType: 'setting',
		entityId: LOGO_KEY,
		details: { id, bytes: bytes.byteLength, typ: kind },
		ip: who.ip
	});
	return { ok: true };
}

/** Logo entfernen: Kopf zeigt wieder die Bildmarke; Dateien räumt der Worker auf. */
export async function removeLogo(who: Who): Promise<void> {
	await db.delete(appSettings).where(eq(appSettings.key, LOGO_KEY));
	cache = null;
	generation++;
	laufend = null;
	await audit({
		category: 'admin',
		action: 'settings.logo_removed',
		actorId: who.personId,
		entityType: 'setting',
		entityId: LOGO_KEY,
		details: {},
		ip: who.ip
	});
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
	generation++;
	laufend = null;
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
