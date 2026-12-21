import { json, type RequestHandler } from '@sveltejs/kit';
import { createHash, timingSafeEqual } from 'node:crypto';
import { betriebStand, betriebZugang } from '#lib/server/betrieb.ts';

const HEADERS = { 'Cache-Control': 'no-store' };

function erwartet(): Buffer | null {
	const t = betriebZugang();
	return t ? createHash('sha256').update(t).digest() : null;
}

/**
 * Für die Überwachung (z. B. Zabbix, seit 0.65.0): 200, wenn Worker und Aufgaben laufen,
 * sonst 503. Nur mit `Authorization: Bearer <BETRIEB_TOKEN>`; ohne eingerichteten Zugang 404.
 * Antwort nur mit Zuständen je Aufgabe – keine Zeiten, Inhalte oder Namen.
 */
export const GET: RequestHandler = async ({ request }) => {
	const soll = erwartet();
	if (!soll) return new Response(null, { status: 404, headers: HEADERS });
	const m = /^Bearer +(\S+) *$/i.exec(request.headers.get('authorization') ?? '');
	const ist = createHash('sha256')
		.update(m?.[1] ?? '')
		.digest();
	if (!m || !timingSafeEqual(ist, soll))
		return new Response(null, {
			status: 401,
			headers: { ...HEADERS, 'WWW-Authenticate': 'Bearer' }
		});
	try {
		const s = await betriebStand();
		return json(
			{
				status: s.ok ? 'ok' : 'fehler',
				worker: s.worker.zustand,
				aufgaben: Object.fromEntries(s.aufgaben.map((a) => [a.aufgabe, a.zustand]))
			},
			{ status: s.ok ? 200 : 503, headers: HEADERS }
		);
	} catch {
		return json({ status: 'fehler' }, { status: 503, headers: HEADERS });
	}
};
