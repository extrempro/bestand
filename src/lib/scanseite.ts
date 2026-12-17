/** Scan-Abläufe zeigen eigene Rückmeldungen („Letzter Scan“); „Neue Version“ steht dort in der Kopfzeile. */
export function istScanSeite(routeId: string | null | undefined): boolean {
	return /\/(scannen\/\[aufgabe\]|stapler\/\[auftrag\])$/.test(routeId ?? '');
}
