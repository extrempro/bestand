import { error } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import { aktuellesLogo, logoPfad } from '#lib/server/marke.ts';
import type { RequestHandler } from './$types';

/**
 * Logo für die Anmeldeseite (seit 0.56.0), ohne Anmeldung: nur das aktuelle, vom Worker
 * neu kodierte Logo (WebP). Keine Parameter aus der Anfrage; der Pfad kommt aus dem
 * SHA-256 in der Datenbank. Das Logo ist ohnehin auf der Anmeldeseite sichtbar.
 */
export const GET: RequestHandler = async () => {
	const logo = await aktuellesLogo();
	if (!logo) error(404, 'Nicht gefunden.');
	const data = await readFile(logoPfad(logo.sha)).catch(() => null);
	if (!data) error(404, 'Nicht gefunden.');
	return new Response(new Uint8Array(data), {
		headers: {
			'content-type': 'image/webp',
			'content-disposition': 'inline',
			'cache-control': 'no-cache',
			'x-content-type-options': 'nosniff',
			'content-security-policy': "default-src 'none'; sandbox",
			'cross-origin-resource-policy': 'same-origin'
		}
	});
};
