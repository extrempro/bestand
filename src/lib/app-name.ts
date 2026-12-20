import { page } from '$app/state';

/** Name der Anwendung aus den Seitendaten (Vorgabe „Bestand“), für Titel und Texte. */
export function appName(): string {
	const n = (page.data as { appName?: { name?: unknown } }).appName?.name;
	return typeof n === 'string' && n ? n : 'Bestand';
}
