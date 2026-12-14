/** Ohne Anmeldung erreichbar. Alles andere nur mit gültiger Sitzung (hooks.server.ts). */
const PUBLIC_PATHS = ['/anmelden', '/health'];

export function isPublic(pathname: string): boolean {
	return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Dateien aus static/ und dem Build (ohne Daten). */
export function isAsset(pathname: string): boolean {
	return pathname.startsWith('/_app/') || pathname === '/favicon.svg' || pathname === '/robots.txt';
}
