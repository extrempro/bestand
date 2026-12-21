import { fail, redirect } from '@sveltejs/kit';
import { audit, protokollOhneAnmeldung } from '#lib/server/audit.ts';
import { safeReturnTo } from '#lib/server/auth/entra.ts';
import { createSession, setSessionCookie } from '#lib/server/auth/session.ts';
import { readForm } from '#lib/server/form.ts';
import { gastLogin, gastMail } from '#lib/server/gaeste.ts';
import { ipPrefix } from '#lib/server/net.ts';
import { guestAccountLimiter, guestIpLimiter } from '#lib/server/rate-limit.ts';
import type { Actions, PageServerLoad } from './$types';

/** Anmeldung für Gäste (seit 0.62.0): Mail, Passwort, Code aus der Authenticator-App. */
export const load: PageServerLoad = async ({ url, locals }) => {
	const ziel = safeReturnTo(url.searchParams.get('ziel'));
	if (locals.person) redirect(303, ziel);
	return { ziel, eingerichtet: url.searchParams.get('eingerichtet') === '1' };
};

const FEHLER = 'Mail, Passwort oder Code stimmen nicht, oder der Zugang ist beendet.';

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		const ip = getClientAddress();
		const absender = ipPrefix(ip) ?? ip;
		const form = await readForm(request);
		const text = (name: string, max: number) => {
			const v = form.get(name);
			return typeof v === 'string' ? v.slice(0, max) : '';
		};
		const eingabe = text('mail', 254);
		const gueltig = gastMail(eingabe);
		const mail = gueltig ?? eingabe.trim().toLowerCase().slice(0, 254);
		// ins Protokoll nur eine gültige Adresse (keine versehentlich eingetippten Passwörter)
		const fuerProtokoll = gueltig ?? null;
		// vor der Prüfung gezählt, auch für unbekannte Adressen
		const warten =
			guestIpLimiter.acquire(absender) || guestAccountLimiter.acquire(`${mail}|${absender}`);
		if (warten > 0) {
			await protokollOhneAnmeldung(absender, 'login.guest.throttled', { mail: fuerProtokoll }, ip);
			return fail(429, {
				mail: eingabe,
				fehler: `Zu viele Versuche. Versuch es in ${Math.ceil(warten / 60_000)} Minuten noch einmal.`
			});
		}
		const r = await gastLogin({ mail, passwort: text('passwort', 200), code: text('code', 20) });
		if (!r.ok) {
			await protokollOhneAnmeldung(
				absender,
				'login.guest.failed',
				{ mail: fuerProtokoll, grund: r.reason },
				ip
			);
			return fail(400, { mail: eingabe, fehler: FEHLER });
		}
		guestAccountLimiter.reset(`${mail}|${absender}`);
		const session = await createSession(r.personId, 'gast', {
			userAgent: request.headers.get('user-agent'),
			ip
		});
		setSessionCookie(cookies, session.token, session.expiresAt);
		await audit({ category: 'security', action: 'login.guest.success', actorId: r.personId, ip });
		redirect(303, safeReturnTo(url.searchParams.get('ziel')));
	}
};
