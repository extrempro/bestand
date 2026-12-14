/**
 * CSV für Excel (Spec Kap. 6.1, Export): UTF-8 mit BOM, Semikolon, CRLF.
 * Schutz vor Formel-Injektion (OWASP „CSV Injection“): Zellen, die mit
 * =, +, -, @, Tab oder Wagenrücklauf beginnen, bekommen ein führendes '.
 */
export type Cell = string | number | null | undefined;

const FORMULA_START = /^[=+\-@\t\r]/;

/** Steuerzeichen außer Tab und Zeilenumbruch entfernen; Formeln entschärfen. */
export function csvCell(value: Cell): string {
	if (value === null || value === undefined) return '';
	let s = typeof value === 'number' ? String(value).replace('.', ',') : value;
	// eslint-disable-next-line no-control-regex
	s = s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
	if (typeof value === 'string' && FORMULA_START.test(s)) s = `'${s}`;
	return /[";\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Eine Zeile mit CRLF. */
export function csvLine(cells: Cell[]): string {
	return `${cells.map(csvCell).join(';')}\r\n`;
}

export const CSV_BOM = '\ufeff';

export function toCsv(header: string[], rows: Cell[][]): string {
	const lines = [header, ...rows].map((r) => r.map(csvCell).join(';'));
	return `\ufeff${lines.join('\r\n')}\r\n`;
}

/** Dateiname ohne Sonderzeichen: Liste, Bereich (Kurzname), Datum. */
export function csvFilename(list: string, areaSlug: string, date = new Date()): string {
	const day = date.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
	return `${list}-${areaSlug}-${day}.csv`.replace(/[^a-z0-9._-]/gi, '_');
}
