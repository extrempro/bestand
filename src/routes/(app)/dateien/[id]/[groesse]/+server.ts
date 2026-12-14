import { error } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { requirePrincipal } from '#lib/server/auth/access.ts';
import { fileForServe, filesDir } from '#lib/server/teile.ts';
import type { RequestHandler } from './$types';

const SIZES = new Set(['gross', 'klein']);

/**
 * Fotos ausliefern (Spec Kap. 9): nur nach Anmeldung und nur, wenn die Person
 * das Teil lesen darf (RLS). Der Pfad entsteht aus dem SHA-256 in der Datenbank,
 * nie aus der Anfrage.
 */
export const GET: RequestHandler = async ({ locals, params }) => {
	const p = requirePrincipal(locals);
	if (!SIZES.has(params.groesse)) error(404, 'Nicht gefunden.');
	const f = await fileForServe(p.personId, params.id);
	if (!f) error(404, 'Nicht gefunden.');
	const path = join(filesDir(), f.sha256.slice(0, 2), `${f.sha256}-${params.groesse}.webp`);
	const data = await readFile(path).catch(() => null);
	if (!data) error(404, 'Nicht gefunden.');
	return new Response(new Uint8Array(data), {
		headers: {
			'content-type': 'image/webp',
			'content-disposition': 'inline',
			'cache-control': 'private, max-age=3600',
			'x-content-type-options': 'nosniff',
			'content-security-policy': "default-src 'none'; sandbox",
			'cross-origin-resource-policy': 'same-origin'
		}
	});
};
