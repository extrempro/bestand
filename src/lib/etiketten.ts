/** Etikettenformate (Spec Kap. 6.2): Maße in Millimetern. */
export const LABEL_FORMATS = {
	gross: { label: 'Groß 150 × 100 mm (Fächer in der Höhe)', width: 150, height: 100 },
	klein: { label: 'Klein 62 × 29 mm', width: 62, height: 29 }
} as const;
export type LabelFormat = keyof typeof LABEL_FORMATS;
/** Nur eigene Schlüssel (nicht „__proto__“, „toString“ …). */
export const isLabelFormat = (v: string): v is LabelFormat => Object.hasOwn(LABEL_FORMATS, v);

/** Höchstzahl Etiketten je Druck (größter Lagerblock bzw. Serie). */
export const MAX_LABELS = 2000;

/**
 * Inhalt von QR-Code und Barcode: die Bezeichnung ohne Leerraum, z. B. „07B03“.
 * Die Suche findet sie in jeder Schreibweise; manche Handscanner geben
 * Leerzeichen falsch weiter.
 */
export function labelCode(text: string): string {
	return text.replace(/\s+/g, '');
}

/** Code 128 kann nur druckbares ASCII. */
export function barcodeable(code: string): boolean {
	return /^[\x21-\x7e]{1,40}$/.test(code);
}
