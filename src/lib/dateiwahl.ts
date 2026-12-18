/**
 * Prüfung einer gewählten Datei schon auf dem Gerät (Baustein Dateiwahl).
 * Der Server prüft unabhängig davon noch einmal am Inhalt.
 */
import { MAX_UPLOAD_BYTES } from './teile.ts';

/** Erlaubte Bildtypen, wie in der Datenbank (file_mime) */
export const FOTO_TYPEN = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const FOTO_ACCEPT = FOTO_TYPEN.join(',');
export const FOTO_MAX_BYTES = MAX_UPLOAD_BYTES;

/** Fehlertext für eine gewählte Datei oder null, wenn sie passt. */
export function fotoFehler(
	datei: { type: string; size: number },
	max: number = FOTO_MAX_BYTES,
	wort = 'Foto'
): string | null {
	// ohne Typ (manche Dateianbieter liefern keinen): der Server prüft am Inhalt
	if (datei.type && !(FOTO_TYPEN as readonly string[]).includes(datei.type))
		return `Das ist kein ${wort} im passenden Format. Wähle ein JPEG, PNG oder WebP.`;
	if (datei.size === 0) return `Die Datei ist leer. Wähle ein anderes ${wort}.`;
	if (datei.size > max)
		return `Das ${wort} ist zu groß (${groesse(datei.size, true)}). Höchstens ${groesse(max)}.`;
	return null;
}

/**
 * Dateigröße lesbar, deutsch: „3,2 MB“, „850 KB“. aufrunden: für „zu groß“, damit knapp über
 * der Grenze nicht dieselbe Zahl wie die Grenze erscheint („15,1 MB“).
 */
export function groesse(bytes: number, aufrunden = false): string {
	if (bytes >= 1023.5 * 1024) {
		const mb = bytes / (1024 * 1024);
		const stellen = mb < 10 || aufrunden ? 1 : 0;
		const f = 10 ** stellen;
		const wert = aufrunden ? Math.ceil(mb * f) / f : mb;
		return `${wert.toLocaleString('de-DE', { maximumFractionDigits: stellen })} MB`;
	}
	return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('de-DE')} KB`;
}
