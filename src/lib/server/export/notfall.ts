/**
 * Notfall-Export (Spec Kap. 12): täglich je Bereich ein lesbarer Bestand als CSV
 * und PDF (Ort › Fach › Träger › Teil, Träger außerhalb, Mengenartikel), ohne
 * Namen von Personen. Läuft im Worker mit der Besitzer-Rolle (alle Bereiche).
 * Ablage: NOTFALL_DIR/JJJJ-MM-TT/<kurzname>.csv|.pdf, ältere Tage werden nach
 * KEEP_DAYS gelöscht. Getrennt von Datenbank und Sicherung, ohne App lesbar.
 */
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { asc, eq } from 'drizzle-orm';
import PDFDocument from 'pdfkit';
import { toCsv, type Cell } from '../../csv.ts';
import { ITEM_STATUS_LABELS, type ItemStatus } from '../../teile.ts';
import { db } from '../db/index.ts';
import {
	areas,
	carriers,
	catalogEntries,
	items,
	itemTypes,
	locations,
	stockItems,
	stockLevels
} from '../db/schema.ts';

export const KEEP_DAYS = 14;
const HEADER = ['Ort', 'Fach', 'Träger', 'Kennung', 'Bezeichnung', 'Art', 'Status', 'Menge'];
const DAY_DIR = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9-]{1,40}$/;

export interface EmergencyArea {
	slug: string;
	name: string;
	rows: Cell[][];
	counts: { carriers: number; items: number; stock: number };
}

/** Bestand eines Bereichs, sortiert wie im Lager (Ort, Fach, Träger, Teil). */
export async function emergencyRows(areaId: string): Promise<Omit<EmergencyArea, 'slug' | 'name'>> {
	const locs = await db
		.select({
			id: locations.id,
			label: locations.label,
			kind: locations.kind,
			parentId: locations.parentId,
			sort: locations.sort
		})
		.from(locations)
		.where(eq(locations.areaId, areaId));
	const byId = new Map(locs.map((l) => [l.id, l]));
	const parentOf = (slotId: string | null) => {
		const s = slotId ? byId.get(slotId) : undefined;
		const p = s?.parentId ? byId.get(s.parentId) : undefined;
		return {
			ort: p?.label ?? '',
			fach: s?.label ?? '',
			key: [0, p?.label ?? '', s?.sort ?? 0] as const
		};
	};

	const cs = await db
		.select({
			id: carriers.id,
			code: carriers.code,
			slotId: carriers.slotId,
			outside: catalogEntries.label,
			note: carriers.outsideNote,
			active: carriers.active
		})
		.from(carriers)
		.leftJoin(catalogEntries, eq(catalogEntries.id, carriers.outsidePlaceId))
		.where(eq(carriers.areaId, areaId))
		.orderBy(asc(carriers.code));
	const is = await db
		.select({
			code: items.code,
			title: items.title,
			type: itemTypes.name,
			status: items.status,
			carrierId: items.carrierId,
			slotId: items.slotId
		})
		.from(items)
		.innerJoin(itemTypes, eq(itemTypes.id, items.itemTypeId))
		.where(eq(items.areaId, areaId))
		.orderBy(asc(items.code));
	const stock = await db
		.select({
			code: stockItems.code,
			title: stockItems.title,
			unit: stockItems.unit,
			slotId: stockLevels.slotId,
			qty: stockLevels.qty
		})
		.from(stockLevels)
		.innerJoin(stockItems, eq(stockItems.id, stockLevels.stockItemId))
		.where(eq(stockLevels.areaId, areaId))
		.orderBy(asc(stockItems.code));

	type Row = { sort: (string | number)[]; cells: Cell[] };
	const out: Row[] = [];
	const onCarrier = new Map<string, typeof is>();
	for (const i of is) {
		if (i.carrierId) onCarrier.set(i.carrierId, [...(onCarrier.get(i.carrierId) ?? []), i]);
	}
	const itemCells = (i: (typeof is)[number]): Cell[] => [
		i.code,
		i.title,
		i.type,
		ITEM_STATUS_LABELS[i.status as ItemStatus]
	];
	for (const c of cs) {
		const place = c.slotId
			? parentOf(c.slotId)
			: {
					ort: `außerhalb: ${c.outside ?? c.note ?? 'Ort offen'}`,
					fach: '',
					key: [1, '', 0] as const
				};
		const list = onCarrier.get(c.id) ?? [];
		// Ausgemusterte Träger nur, wenn noch Teile darauf liegen
		if (!c.active && !list.length) continue;
		if (!list.length)
			out.push({
				sort: [...place.key, c.code, ''],
				cells: [place.ort, place.fach, c.code, '', '(leer)', '', '', null]
			});
		for (const i of list)
			out.push({
				sort: [...place.key, c.code, i.code],
				cells: [place.ort, place.fach, c.code, ...itemCells(i), null]
			});
	}
	for (const i of is.filter((x) => !x.carrierId)) {
		const place = i.slotId
			? parentOf(i.slotId)
			: { ort: 'ohne Ort', fach: '', key: [2, '', 0] as const };
		out.push({
			sort: [...place.key, '', i.code],
			cells: [place.ort, place.fach, '', ...itemCells(i), null]
		});
	}
	for (const s of stock) {
		const place = parentOf(s.slotId);
		out.push({
			sort: [...place.key, '', s.code],
			cells: [
				place.ort,
				place.fach,
				'',
				s.code,
				s.title,
				s.unit ? `Menge (${s.unit})` : 'Menge',
				'',
				s.qty
			]
		});
	}
	const cmp = (a: Row, b: Row) => {
		for (let k = 0; k < a.sort.length; k++) {
			const x = a.sort[k];
			const y = b.sort[k];
			if (x === y) continue;
			return typeof x === 'number' && typeof y === 'number'
				? x - y
				: String(x).localeCompare(String(y), 'de');
		}
		return 0;
	};
	out.sort(cmp);
	return {
		rows: out.map((r) => r.cells),
		counts: { carriers: cs.length, items: is.length, stock: stock.length }
	};
}

/** Nur Zeichen, die die Standardschrift im PDF darstellen kann (WinAnsi). */
export function pdfText(v: Cell): string {
	if (v === null || v === undefined) return '';
	return String(v).replace(
		/[^\x20-\x7e\xa0-\xff\u20ac\u2013\u2014\u201e\u201c\u201d\u201a\u2018\u2019\u2022\u2026]/g,
		'?'
	);
}

export function emergencyPdf(a: EmergencyArea, stand: string): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		// A4 quer in Punkten; Zeilen werden selbst gesetzt (kein Fließtext)
		const W = 841.89;
		const H = 595.28;
		const M = 36;
		const doc = new PDFDocument({
			size: [W, H],
			margin: M,
			info: { Title: `Notfall-Bestand ${pdfText(a.name)} ${stand}`, Producer: 'Bestand' }
		});
		const chunks: Buffer[] = [];
		doc.on('data', (c: Buffer) => chunks.push(c));
		doc.on('end', () => resolve(Buffer.concat(chunks)));
		doc.on('error', reject);
		const widths = [130, 70, 70, 70, 210, 90, 70, 60];
		let y = M;
		let seite = 1;
		const fuss = () => {
			doc
				.font('Helvetica')
				.fontSize(7)
				.text(pdfText(`${a.name} · Stand ${stand} · Seite ${seite}`), M, H - M - 12, {
					width: W - 2 * M,
					lineBreak: false
				});
		};
		const line = (cells: Cell[]) => {
			let x = M;
			cells.forEach((c, k) => {
				doc.text(pdfText(c), x, y, {
					width: widths[k] - 4,
					height: 10,
					lineBreak: false,
					ellipsis: true
				});
				x += widths[k];
			});
			y += 11;
		};
		const head = () => {
			doc.font('Helvetica-Bold').fontSize(8);
			line(HEADER);
			doc.font('Helvetica').fontSize(8);
		};
		doc
			.font('Helvetica-Bold')
			.fontSize(14)
			.text(pdfText(`Notfall-Bestand: ${a.name}`), M, y);
		y += 20;
		doc
			.font('Helvetica')
			.fontSize(9)
			.text(
				pdfText(
					`Stand ${stand} · ${a.counts.carriers} Träger · ${a.counts.items} Teile · ${a.counts.stock} Bestände (Mengenartikel je Fach)`
				),
				M,
				y
			);
		y += 20;
		head();
		for (const r of a.rows) {
			if (y > H - M - 26) {
				fuss();
				doc.addPage();
				seite += 1;
				y = M;
				head();
			}
			line(r);
		}
		fuss();
		doc.end();
	});
}

async function writeAtomic(path: string, data: string | Buffer): Promise<void> {
	const tmp = `${path}.tmp`;
	await writeFile(tmp, data, { mode: 0o640 });
	await rename(tmp, path);
}

/** Alle aktiven Bereiche exportieren und alte Tage löschen. */
export async function runEmergencyExport(dir: string, now = new Date()) {
	const day = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
	const stand = now.toLocaleString('de-DE', { timeZone: 'Europe/Berlin' });
	const target = join(dir, day);
	await mkdir(target, { recursive: true, mode: 0o750 });
	const list = await db
		.select({ id: areas.id, slug: areas.slug, name: areas.name })
		.from(areas)
		.where(eq(areas.active, true))
		.orderBy(asc(areas.slug));
	const done: { slug: string; rows: number }[] = [];
	for (const a of list) {
		if (!SLUG.test(a.slug)) continue;
		const data = { slug: a.slug, name: a.name, ...(await emergencyRows(a.id)) };
		await writeAtomic(join(target, `${a.slug}.csv`), toCsv(HEADER, data.rows));
		await writeAtomic(join(target, `${a.slug}.pdf`), await emergencyPdf(data, stand));
		done.push({ slug: a.slug, rows: data.rows.length });
	}
	// Ältere Tage löschen (nur Ordner im Datumsformat)
	const days = (await readdir(dir, { withFileTypes: true }))
		.filter((e) => e.isDirectory() && DAY_DIR.test(e.name))
		.map((e) => e.name)
		.sort();
	const removed = days.slice(0, Math.max(0, days.length - KEEP_DAYS));
	for (const d of removed) await rm(join(dir, d), { recursive: true, force: true });
	return { day, areas: done, removed: removed.length };
}
