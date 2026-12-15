/**
 * Bilder verarbeiten (Spec Kap. 9, 11): hochgeladene Fotos neu kodieren (WebP),
 * Ausrichtung übernehmen, alle Metadaten (EXIF, GPS) entfernen, zwei Größen,
 * Ablage nach SHA-256. Die Originaldatei wird danach gelöscht.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { and, eq, lt, notInArray, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { db } from '../src/lib/server/db/index.ts';
import { files } from '../src/lib/server/db/schema.ts';
import { filesDir } from '../src/lib/server/teile.ts';

sharp.cache(false);
sharp.concurrency(1);

/** Größen (lange Seite in Pixeln) */
export const SIZES = { gross: 1600, klein: 400 } as const;
/** Höchstens so viele Bildpunkte im Eingang (gegen Dekompressionsbomben) */
const MAX_PIXELS = 50_000_000;

export function variantPath(sha: string, size: keyof typeof SIZES): string {
	return join(filesDir(), sha.slice(0, 2), `${sha}-${size}.webp`);
}

async function encode(input: Buffer) {
	const base = sharp(input, { limitInputPixels: MAX_PIXELS, failOn: 'error', sequentialRead: true })
		.rotate()
		.toColourspace('srgb');
	const big = await base
		.clone()
		.resize({ width: SIZES.gross, height: SIZES.gross, fit: 'inside', withoutEnlargement: true })
		.webp({ quality: 82 })
		.toBuffer({ resolveWithObject: true });
	const small = await base
		.clone()
		.resize({ width: SIZES.klein, height: SIZES.klein, fit: 'inside', withoutEnlargement: true })
		.webp({ quality: 75 })
		.toBuffer();
	return { big, small };
}

/** Wartende Fotos verarbeiten; gibt die Anzahl verarbeiteter Dateien zurück. */
export async function processPending(limit = 5): Promise<number> {
	let done = 0;
	// Dateien ohne Eingang (Upload noch nicht fertig) in dieser Runde überspringen
	const skip: string[] = [];
	for (let i = 0; i < limit + 20; i++) {
		if (done >= limit) break;
		const handled = await db.transaction(async (tx) => {
			const [f] = await tx
				.select({ id: files.id, createdAt: files.createdAt })
				.from(files)
				.where(
					and(eq(files.status, 'pending'), skip.length ? notInArray(files.id, skip) : undefined)
				)
				.orderBy(files.createdAt)
				.limit(1)
				.for('update', { skipLocked: true });
			if (!f) return false;
			const src = join(filesDir(), 'incoming', f.id);
			let input: Buffer;
			try {
				input = await readFile(src);
			} catch {
				// Upload noch nicht fertig: nach 10 Minuten aufgeben
				if (Date.now() - f.createdAt.getTime() > 10 * 60_000) {
					await tx.update(files).set({ status: 'failed' }).where(eq(files.id, f.id));
					return true;
				}
				skip.push(f.id);
				return 'skip' as const;
			}
			try {
				const { big, small } = await encode(input);
				const sha = createHash('sha256').update(big.data).digest('hex');
				await mkdir(join(filesDir(), sha.slice(0, 2)), { recursive: true, mode: 0o700 });
				await writeFile(variantPath(sha, 'gross'), big.data, { mode: 0o600 });
				await writeFile(variantPath(sha, 'klein'), small, { mode: 0o600 });
				await tx
					.update(files)
					.set({
						status: 'ready',
						sha256: sha,
						mime: 'image/webp',
						size: big.data.byteLength,
						width: big.info.width,
						height: big.info.height
					})
					.where(eq(files.id, f.id));
			} catch (e) {
				console.error(
					'Bild nicht lesbar:',
					f.id,
					e instanceof Error ? e.message.slice(0, 120) : ''
				);
				await tx.update(files).set({ status: 'failed' }).where(eq(files.id, f.id));
			}
			await rm(src, { force: true });
			return true;
		});
		if (!handled) break;
		if (handled === true) done++;
	}
	return done;
}

/** Dateien ohne Verwendung (Foto entfernt) nach einem Tag löschen. */
export async function removeOrphans(): Promise<number> {
	const rows = await db
		.delete(files)
		.where(
			and(
				lt(files.createdAt, sql`now() - interval '1 day'`),
				sql`not exists (select 1 from item_photo p where p.file_id = ${files.id})`,
				// Fotos von Änderungsscheinen (Original und markierte Fassung) bleiben
				sql`not exists (select 1 from repair_order r where r.photo_file_id = ${files.id} or r.marked_file_id = ${files.id})`
			)
		)
		.returning({ sha: files.sha256 });
	for (const r of rows) {
		if (!r.sha) continue;
		const [{ n }] = (await db.execute(
			sql`select count(*)::int as n from file where sha256 = ${r.sha}`
		)) as unknown as { n: number }[];
		if (n > 0) continue;
		for (const s of Object.keys(SIZES) as (keyof typeof SIZES)[]) {
			await rm(variantPath(r.sha, s), { force: true });
		}
	}
	// Reste abgebrochener Uploads
	const incoming = join(filesDir(), 'incoming');
	const { readdir } = await import('node:fs/promises');
	for (const name of await readdir(incoming).catch(() => [] as string[])) {
		const p = join(incoming, name);
		const st = await stat(p).catch(() => null);
		if (st && Date.now() - st.mtimeMs > 24 * 3600_000) await rm(p, { force: true });
	}
	return rows.length;
}
