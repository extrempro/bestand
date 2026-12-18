import { error, json } from '@sveltejs/kit';
import { areaFor } from '#lib/server/bereich.ts';
import { AttemptLimiter } from '#lib/server/rate-limit.ts';
import { lookupCode } from '#lib/server/transporte.ts';
import type { RequestHandler } from './$types';

/** Je Person höchstens 300 Prüfungen in 10 Minuten (Scannen und Tippen). */
const limiter = new AttemptLimiter({ limit: 300, windowMs: 10 * 60_000 });

/**
 * Kennung für „Transport anfragen“ prüfen (Spec Kap. 6.4): wie die Anfrage selbst nur
 * Bearbeiten und Bereichsverwaltung, nur im eigenen Bereich (RLS). Antwort ohne Namen.
 */
export const GET: RequestHandler = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'bearbeiten');
	if (limiter.acquire(who.personId) > 0) error(429, 'Zu viele Prüfungen. Bitte kurz warten.');
	const k = (url.searchParams.get('k') ?? '').trim();
	if (!k || k.length > 40) error(400, 'Ungültige Kennung.');
	const info = await lookupCode(who.personId, area.id, k);
	return json(info ? { gefunden: true, ...info } : { gefunden: false });
};
