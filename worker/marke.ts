/**
 * Eigenes Logo (Spec Kap. Branding, seit 0.47.0): hochgeladenes Bild neu kodieren (WebP mit
 * Transparenz), Ausrichtung übernehmen, alle Metadaten entfernen, auf höchstens 640 × 160
 * verkleinern, Ablage nach SHA-256. Das Original wird danach gelöscht.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { db } from '../src/lib/server/db/index.ts';
import { appSettings } from '../src/lib/server/db/schema.ts';
import {
	geltendesLogo,
	LOGO_KEY,
	logoEingang,
	logoPfad,
	logoStandAus,
	type LogoStand
} from '../src/lib/server/marke.ts';
import { filesDir } from '../src/lib/server/teile.ts';

/** Größe im Kopf und auf Etiketten reicht; lange Seite höchstens 640, Höhe höchstens 160 */
export const LOGO_GROESSE = { breite: 640, hoehe: 160 } as const;
/** Gegen Dekompressionsbomben; ein Logo braucht weit weniger */
const MAX_PIXELS = 25_000_000;
/** Kleiner ist im Kopf nicht erkennbar */
const MIN_SEITE = 16;

export async function encodeLogo(input: Buffer) {
	const out = await sharp(input, { limitInputPixels: MAX_PIXELS, failOn: 'error', pages: 1 })
		.rotate()
		.toColourspace('srgb')
		.resize({
			width: LOGO_GROESSE.breite,
			height: LOGO_GROESSE.hoehe,
			fit: 'inside',
			withoutEnlargement: true
		})
		.webp({ quality: 90, alphaQuality: 100 })
		.toBuffer({ resolveWithObject: true });
	if (out.info.width < MIN_SEITE || out.info.height < MIN_SEITE) throw new Error('zu klein');
	return out;
}

/** Aufbereiten und Aufräumen nie gleichzeitig (beide im Worker-Prozess) */
let sperre: Promise<unknown> = Promise.resolve();
function nacheinander<T>(f: () => Promise<T>): Promise<T> {
	const lauf = sperre.then(f, f);
	sperre = lauf.catch(() => undefined);
	return lauf;
}

/** Wartendes Logo verarbeiten; true, wenn eins verarbeitet wurde. */
export function processLogo(): Promise<boolean> {
	return nacheinander(aufbereiten);
}

/** Nicht mehr verwendete Logos und Reste abgebrochener Uploads löschen. */
export function aufraeumenLogo(): Promise<number> {
	return nacheinander(aufraeumen);
}

async function aufbereiten(): Promise<boolean> {
	const [row] = await db
		.select({ value: appSettings.value })
		.from(appSettings)
		.where(eq(appSettings.key, LOGO_KEY));
	const stand = logoStandAus(row?.value);
	if (stand?.status !== 'pending') return false;
	const src = logoEingang(stand.id);
	let ergebnis: LogoStand;
	try {
		const { data, info } = await encodeLogo(await readFile(src));
		const sha = createHash('sha256').update(data).digest('hex');
		await mkdir(join(filesDir(), 'marke'), { recursive: true, mode: 0o700 });
		await writeFile(logoPfad(sha), data, { mode: 0o600 });
		ergebnis = { status: 'ready', id: stand.id, sha, breite: info.width, hoehe: info.height };
	} catch (e) {
		console.error('Logo nicht lesbar:', e instanceof Error ? e.message.slice(0, 120) : '');
		// das bisher geltende Logo bleibt
		ergebnis = { status: 'failed', id: stand.id, vorher: stand.vorher };
	}
	// nur, wenn inzwischen kein anderes Logo hochgeladen oder das Logo entfernt wurde
	await db
		.update(appSettings)
		.set({ value: ergebnis, updatedAt: new Date() })
		.where(
			and(
				eq(appSettings.key, LOGO_KEY),
				sql`${appSettings.value}->>'id' = ${stand.id}`,
				sql`${appSettings.value}->>'status' = 'pending'`
			)
		);
	await rm(src, { force: true });
	await aufraeumen();
	return true;
}

async function aufraeumen(): Promise<number> {
	const [row] = await db
		.select({ value: appSettings.value })
		.from(appSettings)
		.where(eq(appSettings.key, LOGO_KEY));
	const stand = logoStandAus(row?.value);
	const behalten = new Set(
		[geltendesLogo(stand), stand && stand.status !== 'ready' ? stand.vorher : null]
			.filter((l) => l !== null)
			.map((l) => `${l.sha}.webp`)
	);
	let n = 0;
	const dir = join(filesDir(), 'marke');
	for (const name of await readdir(dir).catch(() => [] as string[])) {
		if (!name.endsWith('.webp') || behalten.has(name)) continue;
		await rm(join(dir, name), { force: true });
		n++;
	}
	const wartet = stand?.status === 'pending' ? stand.id : null;
	for (const name of await readdir(logoEingang()).catch(() => [] as string[])) {
		if (name === wartet) continue;
		const p = join(logoEingang(), name);
		const st = await stat(p).catch(() => null);
		// erst nach zehn Minuten: zwischen Ablage und Eintrag läuft der Upload noch
		if (st && Date.now() - st.mtimeMs > 10 * 60_000) {
			await rm(p, { force: true });
			n++;
		}
	}
	return n;
}
