import { error } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import { requirePrincipal } from '#lib/server/auth/access.ts';
import { aktuellesLogo, logoPfad } from '#lib/server/marke.ts';
import type { RequestHandler } from './$types';

/**
 * Eigenes Logo ausliefern (seit 0.47.0): nur nach Anmeldung und nur das aktuelle, neu
 * kodierte Logo. Der Pfad entsteht aus dem SHA-256 in der Datenbank, nie aus der Anfrage.
 */
export const GET: RequestHandler = async ({ locals, params }) => {
	requirePrincipal(locals);
	const logo = await aktuellesLogo();
	if (!logo || logo.sha !== params.sha) error(404, 'Nicht gefunden.');
	const data = await readFile(logoPfad(logo.sha)).catch(() => null);
	if (!data) error(404, 'Nicht gefunden.');
	return new Response(new Uint8Array(data), {
		headers: {
			'content-type': 'image/webp',
			'content-disposition': 'inline',
			// Adresse ändert sich mit dem Inhalt; nur im eigenen Browser, eine Stunde
			'cache-control': 'private, max-age=3600',
			'x-content-type-options': 'nosniff',
			'content-security-policy': "default-src 'none'; sandbox",
			'cross-origin-resource-policy': 'same-origin'
		}
	});
};
