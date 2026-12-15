/**
 * Markierte Fassung eines Änderungsscheins zeichnen (Etappe 4d, Spec Kap. 6.8):
 * aus dem neu kodierten Original und den gespeicherten Markierungen (nicht aus
 * einem Bild des Geräts). Ziffern als Pfade (Sieben-Segment), damit keine
 * Schriftart im Container nötig ist. Ergebnis wie andere Fotos: WebP in zwei
 * Größen, ohne Metadaten, Ablage nach SHA-256.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { db } from '../src/lib/server/db/index.ts';
import { files, repairOrders, type RepairMark } from '../src/lib/server/db/schema.ts';
import { filesDir } from '../src/lib/server/teile.ts';
import { SIZES, variantPath } from './bilder.ts';

const COLORS = { rot: '#d32f2f', gelb: '#fbc02d' } as const;

// Segmente a–g je Ziffer
const SEGMENTS: Record<string, string> = {
	'0': 'abcdef',
	'1': 'bc',
	'2': 'abdeg',
	'3': 'abcdg',
	'4': 'bcfg',
	'5': 'acdfg',
	'6': 'acdefg',
	'7': 'abc',
	'8': 'abcdefg',
	'9': 'abcdfg'
};

/** Eine Ziffer als Rechtecke in einem Feld w × h (links oben x, y). */
function digit(d: string, x: number, y: number, w: number, h: number, t: number): string {
	const half = h / 2;
	const seg: Record<string, [number, number, number, number]> = {
		a: [x + t, y, w - 2 * t, t],
		// senkrechte Segmente überlappen leicht, damit keine Lücken entstehen
		b: [x + w - t, y, t, half + t / 2],
		c: [x + w - t, y + half - t / 2, t, half + t / 2],
		d: [x + t, y + h - t, w - 2 * t, t],
		e: [x, y + half - t / 2, t, half + t / 2],
		f: [x, y, t, half + t / 2],
		g: [x + t, y + half - t / 2, w - 2 * t, t]
	};
	return [...(SEGMENTS[d] ?? '')]
		.map((s) => {
			const [rx, ry, rw, rh] = seg[s];
			return `<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}"/>`;
		})
		.join('');
}

/** SVG der Markierungen für ein Bild w × h (nur Zahlen aus der Datenbank, kein Text). */
export function marksSvg(marks: RepairMark[], w: number, h: number): string {
	const s = Math.max(3, Math.round(Math.min(w, h) / 150));
	const parts: string[] = [];
	const px = (p: [number, number]) => [p[0] * w, p[1] * h] as const;
	for (const m of marks) {
		const c = COLORS[m.color];
		// dunkler Rand für Sichtbarkeit auf hellem und dunklem Grund
		const line = (d: string) =>
			`<path d="${d}" fill="none" stroke="#000" stroke-opacity="0.45" stroke-width="${s + 3}" stroke-linecap="round" stroke-linejoin="round"/>` +
			`<path d="${d}" fill="none" stroke="${c}" stroke-width="${s}" stroke-linecap="round" stroke-linejoin="round"/>`;
		if (m.kind === 'stift') {
			parts.push(
				line(
					m.points
						.map((p, i) => `${i ? 'L' : 'M'}${px(p)[0].toFixed(1)} ${px(p)[1].toFixed(1)}`)
						.join(' ')
				)
			);
		} else if (m.kind === 'pfeil') {
			const [x1, y1] = px(m.points[0]);
			const [x2, y2] = px(m.points[1]);
			const a = Math.atan2(y2 - y1, x2 - x1);
			const k = s * 5;
			const l = [x2 - k * Math.cos(a - 0.45), y2 - k * Math.sin(a - 0.45)];
			const r = [x2 - k * Math.cos(a + 0.45), y2 - k * Math.sin(a + 0.45)];
			parts.push(
				line(
					`M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} M${l[0].toFixed(1)} ${l[1].toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} L${r[0].toFixed(1)} ${r[1].toFixed(1)}`
				)
			);
		} else if (m.kind === 'kreis') {
			const [cx, cy] = px(m.points[0]);
			const [ex, ey] = px(m.points[1]);
			const rad = Math.max(s * 2, Math.hypot(ex - cx, ey - cy));
			parts.push(
				line(
					`M${(cx - rad).toFixed(1)} ${cy.toFixed(1)} a${rad.toFixed(1)} ${rad.toFixed(1)} 0 1 0 ${(2 * rad).toFixed(1)} 0 a${rad.toFixed(1)} ${rad.toFixed(1)} 0 1 0 ${(-2 * rad).toFixed(1)} 0`
				)
			);
		} else if (m.kind === 'nummer' && m.n) {
			const [cx, cy] = px(m.points[0]);
			const r = Math.max(14, Math.round(Math.min(w, h) / 28));
			const txt = String(m.n);
			const dh = r * 1.1;
			const dw = dh * 0.55;
			const gap = dw * 0.25;
			const total = txt.length * dw + (txt.length - 1) * gap;
			const t = Math.max(2, dh / 6);
			const fill = m.color === 'gelb' ? '#000' : '#fff';
			parts.push(
				`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${c}" stroke="#000" stroke-opacity="0.6" stroke-width="2"/>` +
					`<g fill="${fill}">${[...txt]
						.map((d, i) => digit(d, cx - total / 2 + i * (dw + gap), cy - dh / 2, dw, dh, t))
						.join('')}</g>`
			);
		}
	}
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${parts.join('')}</svg>`;
}

/** Ausstehende markierte Fassungen zeichnen; gibt die Anzahl zurück. */
export async function renderPendingMarks(limit = 3): Promise<number> {
	let done = 0;
	for (let i = 0; i < limit; i++) {
		const handled = await db.transaction(async (tx) => {
			const [r] = await tx
				.select({
					id: repairOrders.id,
					areaId: repairOrders.areaId,
					marks: repairOrders.marks,
					fileStatus: files.status,
					sha: files.sha256
				})
				.from(repairOrders)
				.leftJoin(files, eq(files.id, repairOrders.photoFileId))
				.where(
					sql`${repairOrders.renderPending} and (${files.status} is null or ${files.status} <> 'pending')`
				)
				.limit(1)
				.for('update', { of: repairOrders, skipLocked: true });
			if (!r) return false;
			if (r.fileStatus !== 'ready' || !r.sha || !r.marks.length) {
				// Foto nicht lesbar oder keine Markierungen: nichts zu zeichnen
				await tx
					.update(repairOrders)
					.set({ renderPending: false })
					.where(eq(repairOrders.id, r.id));
				return true;
			}
			try {
				const base = await readFile(variantPath(r.sha, 'gross'));
				const meta = await sharp(base).metadata();
				const w = meta.width ?? 0;
				const h = meta.height ?? 0;
				const overlay = Buffer.from(marksSvg(r.marks, w, h));
				const marked = await sharp(base)
					.composite([{ input: overlay, top: 0, left: 0 }])
					.png()
					.toBuffer();
				const big = await sharp(marked).webp({ quality: 85 }).toBuffer({ resolveWithObject: true });
				const small = await sharp(marked)
					.resize({
						width: SIZES.klein,
						height: SIZES.klein,
						fit: 'inside',
						withoutEnlargement: true
					})
					.webp({ quality: 75 })
					.toBuffer();
				const sha = createHash('sha256').update(big.data).digest('hex');
				await mkdir(join(filesDir(), sha.slice(0, 2)), { recursive: true, mode: 0o700 });
				await writeFile(variantPath(sha, 'gross'), big.data, { mode: 0o600 });
				await writeFile(variantPath(sha, 'klein'), small, { mode: 0o600 });
				const fileId = randomUUID();
				await tx.insert(files).values({
					id: fileId,
					areaId: r.areaId,
					sha256: sha,
					mime: 'image/webp',
					size: big.data.byteLength,
					width: big.info.width,
					height: big.info.height,
					status: 'ready'
				});
				await tx
					.update(repairOrders)
					.set({ markedFileId: fileId, renderPending: false })
					.where(eq(repairOrders.id, r.id));
			} catch (e) {
				console.error('Markierung nicht gezeichnet:', r.id, e instanceof Error ? e.name : '');
				await tx
					.update(repairOrders)
					.set({ renderPending: false })
					.where(eq(repairOrders.id, r.id));
			}
			return true;
		});
		if (!handled) break;
		done++;
	}
	return done;
}
