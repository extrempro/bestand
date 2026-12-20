/** Ohne Anmeldung erreichbar. Alles andere nur mit gültiger Sitzung (hooks.server.ts). */
const PUBLIC_PATHS = ['/anmelden', '/health'];

export function isPublic(pathname: string): boolean {
	return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Dateien aus static/ und dem Build (ohne Daten). */
const STATIC_FILES = new Set([
	'/favicon.svg',
	'/robots.txt',
	// vom Server (Name aus der Darstellung), seit 0.58.0
	'/manifest.webmanifest',
	'/offline.html',
	'/offline.css',
	'/service-worker.js'
]);

export function isAsset(pathname: string): boolean {
	return (
		// Nur Build-Dateien; andere Pfade unter /_app/ (z. B. Remote Functions) brauchen eine Sitzung
		pathname.startsWith('/_app/immutable/') ||
		pathname === '/_app/version.json' ||
		pathname === '/_app/env.js' ||
		/^\/icons\/[a-z0-9-]+\.png$/.test(pathname) ||
		STATIC_FILES.has(pathname)
	);
}

/** Größte Anfrage an öffentliche Pfade (Anmeldung): kleine Formulare. */
export const PUBLIC_BODY_LIMIT = 8 * 1024;

/**
 * Anfragen mit Inhalt an öffentliche Pfade nur mit angegebener, kleiner Länge –
 * sonst würde der Server vor jeder Mengenbremse große Inhalte einlesen.
 * Gibt den Status zurück, mit dem abgewiesen wird, oder null.
 */
export function publicBodyRejection(
	method: string,
	pathname: string,
	length: string | null
): number | null {
	if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return null;
	if (!isPublic(pathname)) return null;
	if (length === null || !/^\d{1,12}$/.test(length)) return 411;
	return Number(length) > PUBLIC_BODY_LIMIT ? 413 : null;
}
