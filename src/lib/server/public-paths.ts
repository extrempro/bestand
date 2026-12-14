/** Ohne Anmeldung erreichbar. Alles andere nur mit gültiger Sitzung (hooks.server.ts). */
const PUBLIC_PATHS = ['/anmelden', '/health'];

export function isPublic(pathname: string): boolean {
	return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Dateien aus static/ und dem Build (ohne Daten). */
const STATIC_FILES = new Set([
	'/favicon.svg',
	'/robots.txt',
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
