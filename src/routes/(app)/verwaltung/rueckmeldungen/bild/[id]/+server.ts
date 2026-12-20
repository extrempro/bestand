import { error } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { bildFuerAuslieferung, bildPfad } from '#lib/server/rueckmeldung.ts';
import type { RequestHandler } from './$types';

/**
 * Bild einer Rückmeldung (seit 0.57.0): nur für System-Admins, nur die neu kodierte Fassung.
 * Der Pfad entsteht aus dem SHA-256 in der Datenbank, nie aus der Anfrage.
 */
export const GET: RequestHandler = async ({ locals, params }) => {
	requireSystemAdmin(locals);
	const bild = await bildFuerAuslieferung(params.id);
	if (!bild) error(404, 'Nicht gefunden.');
	const data = await readFile(bildPfad(bild.sha)).catch(() => null);
	if (!data) error(404, 'Nicht gefunden.');
	return new Response(new Uint8Array(data), {
		headers: {
			'content-type': 'image/webp',
			'content-disposition': 'inline',
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff',
			'content-security-policy': "default-src 'none'; sandbox",
			'cross-origin-resource-policy': 'same-origin'
		}
	});
};
