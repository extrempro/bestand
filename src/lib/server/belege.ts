/**
 * Belege als PDF (Etappe 4c, Spec Kap. 6.5): Lieferschein und Zoll-Warenliste
 * (für ein Carnet: Wert, Gewicht, Ursprungsland je Position) aus einer
 * Merkliste. Träger stehen auf der Warenliste nicht selbst, sondern mit ihrer
 * Ladung (die Teile auf dem Träger). Mengenartikel haben keine Menge in der
 * Liste und keine Zollangaben: auf dem Lieferschein mit leerer Menge, auf der
 * Warenliste nicht (Hinweis vorab). Absender je Bereich als Einstellung.
 */
import { and, eq, inArray, ne } from 'drizzle-orm';
import PDFDocument from 'pdfkit';
import { formatEuro } from '../teile.ts';
import { mehrDativ } from '../begriffe.ts';
import { audit } from './audit.ts';
import { begriffeFuerBereich } from './begriffe.ts';
import { scoped } from './db/index.ts';
import { areaDocuments, items } from './db/schema.ts';
import { pdfText } from './export/notfall.ts';
import type { Who } from './lager.ts';
import type { getList } from './merklisten.ts';

export type BelegArt = 'lieferschein' | 'warenliste';
export const BELEG_ARTEN: Record<BelegArt, string> = {
	lieferschein: 'Lieferschein',
	warenliste: 'Zoll-Warenliste'
};
/** Höchstzahl an Positionen je Beleg (Laufzeit der PDF-Erzeugung in der Anfrage) */
export const MAX_POSITIONS = 1000;
export const SENDER_MAX_LINES = 6;
export const SENDER_MAX_LINE = 60;

type List = NonNullable<Awaited<ReturnType<typeof getList>>>;

// Steuer-, Null- und Richtungszeichen (nicht druckbar, Spoofing)
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;

/** Mehrzeiliger Text: höchstens n Zeilen zu je max Zeichen, ohne Steuerzeichen. */
export function cleanLines(raw: string, lines: number, max: number): string | null {
	const rows = raw
		.replace(/\r\n?/g, '\n')
		.replace(CONTROL, '')
		.split('\n')
		.map((l) => l.trim().replace(/\s+/g, ' '));
	while (rows.length && !rows[rows.length - 1]) rows.pop();
	while (rows.length && !rows[0]) rows.shift();
	if (rows.length > lines || rows.some((l) => l.length > max)) return null;
	return rows.join('\n');
}

export async function loadSender(personId: string, areaId: string): Promise<string> {
	const [r] = await scoped(personId, (tx) =>
		tx
			.select({ sender: areaDocuments.sender })
			.from(areaDocuments)
			.where(eq(areaDocuments.areaId, areaId))
	);
	return r?.sender ?? '';
}

export async function saveSender(who: Who, areaId: string, raw: string) {
	const sender = cleanLines(raw, SENDER_MAX_LINES, SENDER_MAX_LINE);
	if (sender === null)
		return {
			ok: false as const,
			message: `Höchstens ${SENDER_MAX_LINES} Zeilen zu je ${SENDER_MAX_LINE} Zeichen.`
		};
	try {
		const r = await scoped(who.personId, (tx) =>
			tx
				.insert(areaDocuments)
				.values({ areaId, sender })
				.onConflictDoUpdate({
					target: areaDocuments.areaId,
					set: { sender, updatedAt: new Date() }
				})
				.returning({ areaId: areaDocuments.areaId })
		);
		if (!r.length) return { ok: false as const, message: 'Kein Recht.' };
		// Audit ohne den Text selbst (Anschrift), nur der Umfang
		await audit({
			category: 'admin',
			action: 'area.sender',
			actorId: who.personId,
			areaId,
			entityType: 'area',
			entityId: areaId,
			details: { lines: sender ? sender.split('\n').length : 0 },
			ip: who.ip
		});
		return { ok: true as const };
	} catch (e) {
		// RLS: nur die Bereichsverwaltung
		const code =
			(e as { code?: string; cause?: { code?: string } }).cause?.code ??
			(e as { code?: string }).code;
		if (code === '42501') return { ok: false as const, message: 'Kein Recht.' };
		throw e;
	}
}

export interface Position {
	code: string;
	title: string;
	/** Stückzahl; null = nicht bekannt (Mengenartikel) */
	qty: number | null;
	unit: string;
	valueCents: number | null;
	weightGrams: number | null;
	origin: string | null;
	/** nur Lieferschein: Träger mit Anzahl der Teile */
	note?: string;
}

export interface Positions {
	positions: Position[];
	/** nur Warenliste: Mengenartikel, die nicht aufgenommen werden */
	skippedStock: number;
	/** Positionen ohne Wert, Gewicht bzw. Ursprungsland */
	missing: number;
}

/** Positionen eines Belegs aus einer Merkliste (Teile auf Trägern in Ortsreihenfolge). */
export async function positions(
	personId: string,
	areaId: string,
	list: List,
	art: BelegArt
): Promise<Positions> {
	const B = await begriffeFuerBereich(areaId);
	const itemIds = list.entries.filter((e) => e.kind === 'teil').map((e) => e.targetId);
	const carrierIds = list.entries.filter((e) => e.kind === 'traeger').map((e) => e.targetId);
	const rows = await scoped(personId, async (tx) => {
		const sel = {
			id: items.id,
			code: items.code,
			title: items.title,
			size: items.size,
			carrierId: items.carrierId,
			valueCents: items.valueCents,
			weightGrams: items.weightGrams,
			origin: items.originCountry
		};
		const direct = itemIds.length
			? await tx
					.select(sel)
					.from(items)
					.where(
						and(eq(items.areaId, areaId), inArray(items.id, itemIds), ne(items.status, 'retired'))
					)
			: [];
		const loaded = carrierIds.length
			? await tx
					.select(sel)
					.from(items)
					.where(
						and(
							eq(items.areaId, areaId),
							inArray(items.carrierId, carrierIds),
							ne(items.status, 'retired')
						)
					)
			: [];
		return { direct, loaded };
	});
	const byId = new Map([...rows.direct, ...rows.loaded].map((r) => [r.id, r]));
	const toPos = (r: (typeof rows.direct)[number]): Position => ({
		code: r.code,
		// Bezeichnung für die Zelle begrenzen (Laufzeit, Lesbarkeit)
		title: (r.size ? `${r.title}, Größe ${r.size}` : r.title).slice(0, 200),
		qty: 1,
		unit: 'Stück',
		valueCents: r.valueCents,
		weightGrams: r.weightGrams,
		origin: r.origin
	});
	const out: Position[] = [];
	const seen = new Set<string>();
	let skippedStock = 0;
	for (const e of list.entries) {
		if (e.kind === 'teil') {
			const r = byId.get(e.targetId);
			if (r && !seen.has(r.id)) {
				seen.add(r.id);
				out.push(toPos(r));
			}
		} else if (e.kind === 'traeger') {
			const load = rows.loaded
				.filter((r) => r.carrierId === e.targetId)
				.sort((a, b) => a.code.localeCompare(b.code, 'de'));
			if (art === 'lieferschein')
				out.push({
					code: e.code,
					title: B.traeger.ein,
					qty: 1,
					unit: 'Stück',
					valueCents: null,
					weightGrams: null,
					origin: null,
					note: load.length
						? `mit ${load.length} ${load.length === 1 ? B.teil.ein : mehrDativ(B.teil)}`
						: 'leer'
				});
			for (const r of load)
				if (!seen.has(r.id)) {
					seen.add(r.id);
					out.push(toPos(r));
				}
		} else if (art === 'lieferschein') {
			out.push({
				code: e.code,
				title: e.title,
				qty: null,
				unit: e.place.replace(/^Bestand \d+ ?/, '') || 'Stück',
				valueCents: null,
				weightGrams: null,
				origin: null
			});
		} else skippedStock++;
	}
	const missing =
		art === 'warenliste'
			? out.filter((p) => p.valueCents === null || p.weightGrams === null || !p.origin).length
			: 0;
	return { positions: out, skippedStock, missing };
}

export interface BelegKopf {
	art: BelegArt;
	sender: string;
	recipient: string;
	purpose: string;
	/** JJJJ-MM-TT */
	date: string;
	listName: string;
}

/** Mehrzeilig: Zeilen einzeln für die PDF-Schrift bereinigt */
const lines = (v: string) =>
	v
		.split('\n')
		.map((l) => pdfText(l))
		.join('\n');
const kg = (g: number | null) =>
	g === null ? '' : new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(g / 1000);
const datum = (iso: string) => {
	const [y, m, d] = iso.split('-');
	return `${d}.${m}.${y}`;
};

/** PDF A4 hoch; Zeilen werden selbst gesetzt, lange Bezeichnungen umbrechen. */
export function belegPdf(kopf: BelegKopf, pos: Position[]): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		const W = 595.28;
		const H = 841.89;
		const M = 42;
		const titel = BELEG_ARTEN[kopf.art];
		// unterer Rand klein, damit die Fußzeile keine neue Seite auslöst (Umbruch selbst gesetzt)
		const doc = new PDFDocument({
			size: 'A4',
			margins: { top: M, left: M, right: M, bottom: 12 },
			info: { Title: pdfText(`${titel} ${datum(kopf.date)}`), Producer: 'Bestand' }
		});
		const chunks: Buffer[] = [];
		doc.on('data', (c: Buffer) => chunks.push(c));
		doc.on('end', () => resolve(Buffer.concat(chunks)));
		doc.on('error', reject);

		const zoll = kopf.art === 'warenliste';
		// Spalten: Nr, Kennung, Bezeichnung, Menge, (Gewicht, Wert, Land)
		const cols = zoll
			? [
					{ t: 'Nr.', w: 28, r: true },
					{ t: 'Kennung', w: 72 },
					{ t: 'Bezeichnung', w: 155 },
					{ t: 'Stück', w: 40, r: true },
					{ t: 'Gewicht kg', w: 60, r: true },
					{ t: 'Wert EUR', w: 95, r: true },
					{ t: 'Ursprung', w: 61 }
				]
			: [
					{ t: 'Nr.', w: 28, r: true },
					{ t: 'Kennung', w: 80 },
					{ t: 'Bezeichnung', w: 230 },
					{ t: 'Menge', w: 60, r: true },
					{ t: 'Einheit', w: 50 },
					{ t: 'zurück', w: 63 }
				];
		let y = M;
		let seite = 1;
		const fuss = () => {
			doc
				.font('Helvetica')
				.fontSize(7)
				.fillColor('#444444')
				.text(pdfText(`${titel} · ${datum(kopf.date)} · Seite ${seite}`), M, H - M + 8, {
					width: W - 2 * M,
					align: 'right',
					lineBreak: false
				})
				.fillColor('black');
		};
		const row = (cells: string[], bold = false) => {
			doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5);
			const h = Math.max(
				12,
				...cells.map((c, k) => doc.heightOfString(pdfText(c), { width: cols[k].w - 6 }) + 3)
			);
			if (y + h > H - M - 10) {
				fuss();
				doc.addPage();
				seite++;
				y = M;
				head();
				doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5);
			}
			let x = M;
			cells.forEach((c, k) => {
				doc.text(pdfText(c), x + 2, y + 2, {
					width: cols[k].w - 6,
					align: cols[k].r ? 'right' : 'left'
				});
				x += cols[k].w;
			});
			y += h;
			doc
				.moveTo(M, y)
				.lineTo(W - M, y)
				.lineWidth(0.3)
				.strokeColor('#999999')
				.stroke();
		};
		const head = () =>
			row(
				cols.map((c) => c.t),
				true
			);

		// Kopf: Absender links, Titel, Empfänger und Angaben
		doc.font('Helvetica').fontSize(8).fillColor('#444444');
		if (kopf.sender) doc.text(lines(kopf.sender), M, y, { width: 260 });
		doc.fillColor('black');
		doc
			.font('Helvetica-Bold')
			.fontSize(16)
			.text(pdfText(titel), W / 2, M, { width: W / 2 - M, align: 'right' });
		doc
			.font('Helvetica')
			.fontSize(9)
			.text(pdfText(`Datum: ${datum(kopf.date)}`), W / 2, M + 24, {
				width: W / 2 - M,
				align: 'right'
			});
		y = Math.max(doc.y, M + 50) + 14;
		if (kopf.recipient) {
			doc.font('Helvetica-Bold').fontSize(9).text('Empfänger', M, y);
			doc.font('Helvetica').text(lines(kopf.recipient), M, doc.y + 2, { width: 260 });
			y = doc.y + 10;
		}
		if (kopf.purpose) {
			doc.font('Helvetica-Bold').fontSize(9).text('Zweck', M, y);
			doc.font('Helvetica').text(lines(kopf.purpose), M, doc.y + 2, { width: W - 2 * M });
			y = doc.y + 10;
		}
		if (zoll) {
			doc
				.font('Helvetica')
				.fontSize(8)
				.text(
					pdfText(
						'Allgemeine Liste zum Carnet Nr. ______________________ (vom Carnet-Inhaber auszufüllen)'
					),
					M,
					y,
					{ width: W - 2 * M }
				);
			y = doc.y + 10;
		}
		head();
		pos.forEach((p, i) => {
			const title = p.note ? `${p.title} (${p.note})` : p.title;
			row(
				zoll
					? [
							String(i + 1),
							p.code,
							title,
							p.qty === null ? '' : String(p.qty),
							p.weightGrams === null ? 'fehlt' : kg(p.weightGrams),
							p.valueCents === null ? 'fehlt' : formatEuro(p.valueCents).replace(/\s?€$/, ''),
							p.origin ?? 'fehlt'
						]
					: [String(i + 1), p.code, title, p.qty === null ? '' : String(p.qty), p.unit, '']
			);
		});
		// Summen
		if (zoll) {
			const g = pos.reduce((a, p) => a + (p.weightGrams ?? 0), 0);
			const v = pos.reduce((a, p) => a + (p.valueCents ?? 0), 0);
			const fehlt = pos.some((p) => p.valueCents === null || p.weightGrams === null);
			row(
				[
					'',
					'',
					`Summe (${pos.length} Positionen)${fehlt ? ', unvollständig' : ''}`,
					String(pos.reduce((a, p) => a + (p.qty ?? 0), 0)),
					kg(g),
					formatEuro(v).replace(/\s?€$/, ''),
					''
				],
				true
			);
		} else row(['', '', `${pos.length} Positionen`, '', '', ''], true);

		// Übergabe
		y += 28;
		if (y > H - M - 70) {
			fuss();
			doc.addPage();
			seite++;
			y = M;
		}
		const feld = (x: number, label: string) => {
			doc
				.moveTo(x, y + 30)
				.lineTo(x + 230, y + 30)
				.lineWidth(0.5)
				.strokeColor('black')
				.stroke();
			doc
				.font('Helvetica')
				.fontSize(8)
				.text(pdfText(label), x, y + 34, { width: 230 });
		};
		feld(
			M,
			zoll ? 'Ort, Datum, Unterschrift Carnet-Inhaber' : 'Übergeben: Name, Datum, Unterschrift'
		);
		if (!zoll) feld(W - M - 230, 'Übernommen: Name, Datum, Unterschrift');
		fuss();
		doc.end();
	});
}

/** Eingaben des Formulars prüfen. */
export function parseBelegForm(f: {
	art: string;
	empfaenger: string;
	zweck: string;
	datum: string;
}) {
	const errors: Record<string, string> = {};
	// nur eigene Schlüssel (nicht „constructor“, „__proto__“ …)
	const art = (Object.hasOwn(BELEG_ARTEN, f.art) ? f.art : null) as BelegArt | null;
	if (!art) errors.art = 'Bitte die Art wählen.';
	const recipient = cleanLines(f.empfaenger, 6, 80);
	if (recipient === null) errors.empfaenger = 'Höchstens 6 Zeilen zu je 80 Zeichen.';
	const purpose = cleanLines(f.zweck, 2, 120);
	if (purpose === null) errors.zweck = 'Höchstens 2 Zeilen zu je 120 Zeichen.';
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f.datum);
	const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
	const ok =
		d &&
		d.getUTCFullYear() === +m![1] &&
		d.getUTCMonth() === +m![2] - 1 &&
		d.getUTCDate() === +m![3] &&
		+m![1] >= 2000 &&
		+m![1] <= 2100;
	if (!ok) errors.datum = 'Bitte ein gültiges Datum.';
	if (Object.keys(errors).length) return { ok: false as const, errors };
	return {
		ok: true as const,
		art: art!,
		recipient: recipient!,
		purpose: purpose!,
		date: f.datum
	};
}
