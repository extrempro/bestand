/**
 * Etiketten als PDF (Spec Kap. 6.2): je Etikett eine Seite im gewählten Format,
 * Bezeichnung groß lesbar, QR-Code und Code 128 als Vektorgrafik.
 * Nur Standardschriften (keine eingebetteten Dateien), keine Metadaten über Personen.
 */
import { toSVG } from 'bwip-js/node';
import PDFDocument from 'pdfkit';
import { barcodeable, LABEL_FORMATS, labelCode, type LabelFormat } from '../../etiketten.ts';

export interface Label {
	/** Bezeichnung, z. B. „07 B 03“ oder „WG-0001“ */
	text: string;
	/** Kleine Zeile, z. B. Lagerblock oder Trägertyp */
	note: string;
}

const MM = 72 / 25.4;

interface Shape {
	d: string;
	width: number | null;
}

/** SVG von bwip-js in Pfade zerlegen (eigene, feste Ausgabe; kein fremdes SVG). */
function svgShapes(svg: string): { w: number; h: number; shapes: Shape[] } {
	const vb = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(svg);
	if (!vb) throw new Error('Barcode ohne viewBox');
	const shapes: Shape[] = [];
	for (const m of svg.matchAll(/<path ([^>]*?)d="([^"]+)"/g)) {
		const width = /stroke-width="(\d+(?:\.\d+)?)"/.exec(m[1]);
		shapes.push({ d: m[2], width: width ? Number(width[1]) : null });
	}
	return { w: Number(vb[1]), h: Number(vb[2]), shapes };
}

function drawCode(doc: PDFDocument, svg: string, x: number, y: number, w: number, h: number): void {
	const s = svgShapes(svg);
	const k = Math.min(w / s.w, h / s.h);
	doc.save();
	doc.translate(x + (w - s.w * k) / 2, y + (h - s.h * k) / 2).scale(k);
	for (const sh of s.shapes) {
		if (sh.width === null) doc.path(sh.d).fill('#000000');
		else doc.path(sh.d).lineWidth(sh.width).stroke('#000000');
	}
	doc.restore();
}

/** Größte Schrift, mit der der Text in die Breite passt (höchstens max). */
function fitFont(doc: PDFDocument, font: string, text: string, width: number, max: number): number {
	doc.font(font).fontSize(max);
	const w = doc.widthOfString(text);
	return w <= width ? max : Math.max(6, Math.floor((max * width) / w));
}

/** Text auf eine Zeile kürzen; mehr als eine Zeile liefe auf eine weitere Seite. */
function oneLine(doc: PDFDocument, text: string, width: number): string {
	if (doc.widthOfString(text) <= width) return text;
	let chars = Array.from(text);
	while (chars.length && doc.widthOfString(`${chars.join('')}...`) > width)
		chars = chars.slice(0, -1);
	return `${chars.join('').trimEnd()}...`;
}

function qr(code: string): string {
	return toSVG({ bcid: 'qrcode', text: code });
}
function code128(code: string): string {
	return toSVG({ bcid: 'code128', text: code, height: 10 });
}

function drawLabel(doc: PDFDocument, format: LabelFormat, label: Label): void {
	const f = LABEL_FORMATS[format];
	const W = f.width * MM;
	const H = f.height * MM;
	const pad = (format === 'gross' ? 6 : 2) * MM;
	const code = labelCode(label.text);
	const withBar = barcodeable(code);

	if (format === 'gross') {
		// Oben: Bezeichnung über die ganze Breite; unten: QR links, Barcode rechts
		const size = fitFont(doc, 'Helvetica-Bold', label.text, W - 2 * pad, 120);
		doc
			.font('Helvetica-Bold')
			.fontSize(size)
			.text(label.text, pad, pad, {
				width: W - 2 * pad,
				align: 'center',
				lineBreak: false
			});
		const top = pad + doc.currentLineHeight() + 2 * MM;
		const qrSize = Math.min(H - top - pad - 8 * MM, 50 * MM);
		drawCode(doc, qr(code), pad, top, qrSize, qrSize);
		if (withBar) {
			const bx = pad + qrSize + 6 * MM;
			drawCode(doc, code128(code), bx, top + 4 * MM, W - bx - pad, qrSize - 8 * MM);
		}
		doc
			.font('Helvetica')
			.fontSize(10)
			.text(oneLine(doc, label.note, W - 2 * pad - 1), pad, H - pad - 10, {
				width: W - 2 * pad,
				lineBreak: false
			});
		return;
	}
	// Klein: QR rechts, links Bezeichnung, Barcode, Hinweis
	const qrSize = H - 2 * pad;
	drawCode(doc, qr(code), W - pad - qrSize, pad, qrSize, qrSize);
	const lw = W - 3 * pad - qrSize;
	const size = fitFont(doc, 'Helvetica-Bold', label.text, lw, 22);
	doc
		.font('Helvetica-Bold')
		.fontSize(size)
		.text(label.text, pad, pad, { width: lw, lineBreak: false });
	const top = pad + doc.currentLineHeight() + 1 * MM;
	if (withBar) drawCode(doc, code128(code), pad, top, lw, H - top - pad - 3 * MM);
	doc
		.font('Helvetica')
		.fontSize(6)
		.text(oneLine(doc, label.note, lw - 1), pad, H - pad - 6, { width: lw, lineBreak: false });
}

export function labelsPdf(labels: Label[], format: LabelFormat): Promise<Buffer> {
	const f = LABEL_FORMATS[format];
	const size: [number, number] = [f.width * MM, f.height * MM];
	const doc = new PDFDocument({
		size,
		margin: 0,
		autoFirstPage: false,
		info: { Title: 'Etiketten', Producer: 'Bestand', Creator: 'Bestand' }
	});
	const chunks: Buffer[] = [];
	return new Promise((ok, fail) => {
		doc.on('data', (c) => chunks.push(c));
		doc.on('end', () => ok(Buffer.concat(chunks)));
		doc.on('error', (e) => fail(e));
		try {
			for (const l of labels) {
				doc.addPage({ size, margin: 0 });
				drawLabel(doc, format, l);
			}
			doc.end();
		} catch (e) {
			fail(e);
		}
	});
}
