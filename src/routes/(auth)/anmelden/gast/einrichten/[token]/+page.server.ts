import { error, fail, redirect } from '@sveltejs/kit';
import { toSVG } from 'bwip-js/node';
import { protokollOhneAnmeldung } from '#lib/server/audit.ts';
import { readForm } from '#lib/server/form.ts';
import { einrichtungAbschliessen, einrichtungLaden, PASSWORT_MIN } from '#lib/server/gaeste.ts';
import { ipPrefix } from '#lib/server/net.ts';
import { guestSetupLimiter } from '#lib/server/rate-limit.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * Gastzugang einrichten (seit 0.62.0): einmal gültiger Link aus der Einladung. Ohne
 * Anmeldung erreichbar; der Link selbst ist der Nachweis. Ungültige Links sehen alle gleich
 * aus (kein Erraten, ob es ihn gab).
 */
function bremsen(ip: string) {
	const absender = ipPrefix(ip) ?? ip;
	return guestSetupLimiter.acquire(absender);
}

export const load: PageServerLoad = async ({ params, locals, getClientAddress, setHeaders }) => {
	if (locals.person) redirect(303, '/');
	// Link nicht an andere Seiten weitergeben und nirgends zwischenspeichern
	setHeaders({ 'referrer-policy': 'no-referrer' });
	if (bremsen(getClientAddress()) > 0) error(429, 'Zu viele Versuche. Bitte später noch einmal.');
	const e = await einrichtungLaden(params.token);
	if (!e) {
		await protokollOhneAnmeldung(
			ipPrefix(getClientAddress()) ?? getClientAddress(),
			'guest.setup.invalid',
			{},
			getClientAddress()
		);
		return { gueltig: false as const };
	}
	// QR-Code aus der eigenen otpauth-Adresse (bwip-js, wie bei den Etiketten), als Bild
	const svg = toSVG({ bcid: 'qrcode', text: e.uri, scale: 4, paddingwidth: 4, paddingheight: 4 });
	return {
		gueltig: true as const,
		name: e.name,
		mail: e.mail,
		uri: e.uri,
		schluessel: e.schluessel.match(/.{1,4}/g)?.join(' ') ?? e.schluessel,
		qr: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
		min: PASSWORT_MIN
	};
};

export const actions: Actions = {
	default: async ({ params, request, getClientAddress }) => {
		const ip = getClientAddress();
		const warten = bremsen(ip);
		if (warten > 0) {
			await protokollOhneAnmeldung(ipPrefix(ip) ?? ip, 'guest.setup.throttled', {}, ip);
			return fail(429, {
				fehler: `Zu viele Versuche. Versuch es in ${Math.ceil(warten / 60_000)} Minuten noch einmal.`
			});
		}
		const form = await readForm(request);
		const text = (name: string, max: number) => {
			const v = form.get(name);
			return typeof v === 'string' ? v.slice(0, max) : '';
		};
		const r = await einrichtungAbschliessen({
			token: params.token,
			passwort: text('passwort', 201),
			wiederholung: text('wiederholung', 201),
			code: text('code', 20),
			ip
		});
		if (!r.ok) {
			await protokollOhneAnmeldung(
				ipPrefix(ip) ?? ip,
				'guest.setup.failed',
				{ grund: r.ungueltig ? 'link' : (r.grund ?? 'eingabe') },
				ip
			);
			return fail(r.ungueltig ? 410 : 400, { fehler: r.fehler, feld: r.feld });
		}
		redirect(303, '/anmelden/gast?eingerichtet=1');
	}
};
