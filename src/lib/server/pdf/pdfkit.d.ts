// Minimale Typen für pdfkit (das Paket bringt keine mit; @types/pdfkit wäre eine weitere Abhängigkeit).
declare module 'pdfkit' {
	interface PDFDocumentOptions {
		size?: [number, number];
		margin?: number;
		autoFirstPage?: boolean;
		compress?: boolean;
		info?: Record<string, string | Date>;
	}
	class PDFDocument {
		constructor(options?: PDFDocumentOptions);
		addPage(options?: PDFDocumentOptions): this;
		font(name: string): this;
		fontSize(size: number): this;
		text(text: string, x?: number, y?: number, options?: Record<string, unknown>): this;
		widthOfString(text: string): number;
		currentLineHeight(includeGap?: boolean): number;
		save(): this;
		restore(): this;
		translate(x: number, y: number): this;
		scale(x: number, y?: number): this;
		path(d: string): this;
		fill(color?: string): this;
		stroke(color?: string): this;
		lineWidth(w: number): this;
		fillColor(color: string): this;
		strokeColor(color: string): this;
		on(event: 'data', cb: (chunk: Buffer) => void): this;
		on(event: 'end' | 'error', cb: (err?: Error) => void): this;
		end(): void;
	}
	export default PDFDocument;
}
