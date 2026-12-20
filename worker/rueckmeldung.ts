/**
 * Bilder zu Rückmeldungen (seit 0.57.0): neu kodieren (WebP), Ausrichtung übernehmen, alle
 * Metadaten entfernen, auf höchstens 2560 Pixel verkleinern, Ablage nach SHA-256. Das
 * Original im Eingang wird danach gelöscht. Aufräumen löscht Dateien, zu denen es keine
 * Rückmeldung mehr gibt (gelöscht von Hand oder nach der Frist).
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { eq, inArray } from 'drizzle-orm';
import sharp from 'sharp';
import { db } from '../src/lib/server/db/index.ts';
import { feedbackImages } from '../src/lib/server/db/schema.ts';
import { bildEingang, bildPfad } from '../src/lib/server/rueckmeldung.ts';
import { filesDir } from '../src/lib/server/teile.ts';

const MAX_SEITE = 2560;
const MAX_PIXELS = 50_000_000;
/** Eingangsdateien ohne Zeile (abgebrochenes Speichern) erst nach einer Stunde löschen */
const EINGANG_RESTE_MS = 60 * 60_000;

export async function encodeFeedbackImage(input: Buffer) {
	return sharp(input, { limitInputPixels: MAX_PIXELS, failOn: 'error', pages: 1 })
		.rotate()
		.toColourspace('srgb')
		.resize({ width: MAX_SEITE, height: MAX_SEITE, fit: 'inside', withoutEnlargement: true })
		.webp({ quality: 82 })
		.toBuffer({ resolveWithObject: true });
}

/** Wartende Bilder verarbeiten; gibt die Zahl zurück. */
export async function processFeedbackImages(limit = 3): Promise<number> {
	const offen = await db
		.select({ id: feedbackImages.id })
		.from(feedbackImages)
		.where(eq(feedbackImages.status, 'pending'))
		.limit(limit);
	for (const { id } of offen) {
		const src = bildEingang(id);
		try {
			const { data, info } = await encodeFeedbackImage(await readFile(src));
			const sha = createHash('sha256').update(data).digest('hex');
			await mkdir(join(filesDir(), 'rueckmeldung'), { recursive: true, mode: 0o700 });
			await writeFile(bildPfad(sha), data, { mode: 0o600 });
			await db
				.update(feedbackImages)
				.set({ status: 'ready', sha256: sha, width: info.width, height: info.height })
				.where(eq(feedbackImages.id, id));
		} catch (e) {
			console.error('Bild einer Rückmeldung nicht lesbar:', e instanceof Error ? e.name : '');
			await db.update(feedbackImages).set({ status: 'failed' }).where(eq(feedbackImages.id, id));
		}
		await rm(src, { force: true });
	}
	return offen.length;
}

/** Dateien ohne Rückmeldung löschen; gibt die Zahl zurück. */
export async function aufraeumenFeedbackImages(now = Date.now()): Promise<number> {
	let n = 0;
	const dir = join(filesDir(), 'rueckmeldung');
	const namen = (await readdir(dir).catch(() => [] as string[])).filter((x) => x.endsWith('.webp'));
	const shas = namen.map((x) => x.slice(0, -5)).filter((x) => /^[0-9a-f]{64}$/.test(x));
	const genutzt = new Set(
		shas.length
			? (
					await db
						.select({ sha: feedbackImages.sha256 })
						.from(feedbackImages)
						.where(inArray(feedbackImages.sha256, shas))
				).map((r) => r.sha)
			: []
	);
	for (const sha of shas) {
		if (genutzt.has(sha)) continue;
		await rm(bildPfad(sha), { force: true });
		n++;
	}
	const eingang = await readdir(bildEingang()).catch(() => [] as string[]);
	const ids = eingang.filter((x) => /^[0-9a-f-]{36}$/.test(x));
	const offen = new Set(
		ids.length
			? (
					await db
						.select({ id: feedbackImages.id })
						.from(feedbackImages)
						.where(inArray(feedbackImages.id, ids))
				).map((r) => r.id)
			: []
	);
	for (const id of ids) {
		if (offen.has(id)) continue;
		const alt = await stat(bildEingang(id)).catch(() => null);
		if (alt && now - alt.mtimeMs < EINGANG_RESTE_MS) continue;
		await rm(bildEingang(id), { force: true });
		n++;
	}
	return n;
}
