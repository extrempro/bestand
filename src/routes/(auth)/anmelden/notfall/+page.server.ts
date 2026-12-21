import { fail, redirect } from '@sveltejs/kit';
import { audit, protokollOhneAnmeldung } from '#lib/server/audit.ts';
import { safeReturnTo } from '#lib/server/auth/entra.ts';
import { kennungFuerProtokoll, localLogin, normalizeLoginName } from '#lib/server/auth/local.ts';
import { createSession, setSessionCookie } from '#lib/server/auth/session.ts';
import { ipPrefix } from '#lib/server/net.ts';
import { emergencyAccountLimiter, emergencyIpLimiter } from '#lib/server/rate-limit.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ url, locals }) => {
	const ziel = safeReturnTo(url.searchParams.get('ziel'));
	if (locals.person) redirect(303, ziel);
	return { ziel };
};

const FEHLER = 'Kennung, Passwort oder Code stimmen nicht.';

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		const ip = getClientAddress();
		// Je Adressbereich (/24 bzw. /48), damit wechselnde Adressen im selben Netz nicht helfen
		const absender = ipPrefix(ip) ?? ip;
		const form = await readForm(request);
		const text = (name: string, max: number) => {
			const v = form.get(name);
			return typeof v === 'string' ? v.slice(0, max) : '';
		};
		const eingabe = text('kennung', 60);
		const kennung = normalizeLoginName(eingabe);

		// Gezählt wird vor der Prüfung, für jede Kennung gleich (auch unbekannte):
		// keine Umgehung mit parallelen Anfragen, kein Erraten von Kennungen
		const warten =
			emergencyIpLimiter.acquire(absender) ||
			emergencyAccountLimiter.acquire(`${kennung}|${absender}`);
		if (warten > 0) {
			await protokollOhneAnmeldung(
				absender,
				'login.local.throttled',
				{ kennung: await kennungFuerProtokoll(kennung) },
				ip
			);
			return fail(429, {
				kennung: eingabe,
				fehler: `Zu viele Versuche. Versuch es in ${Math.ceil(warten / 60_000)} Minuten noch einmal.`
			});
		}

		const result = await localLogin({
			loginName: kennung,
			password: text('passwort', 200),
			code: text('code', 20)
		});
		if (!result.ok) {
			await protokollOhneAnmeldung(
				absender,
				'login.local.failed',
				{ kennung: await kennungFuerProtokoll(kennung), grund: result.reason },
				ip
			);
			return fail(400, { kennung: eingabe, fehler: FEHLER });
		}
		emergencyAccountLimiter.reset(`${kennung}|${absender}`);
		const session = await createSession(result.personId, 'local', {
			userAgent: request.headers.get('user-agent'),
			ip
		});
		setSessionCookie(cookies, session.token, session.expiresAt);
		await audit({
			category: 'security',
			action: 'login.local.success',
			actorId: result.personId,
			ip
		});
		redirect(303, safeReturnTo(url.searchParams.get('ziel')));
	}
};
