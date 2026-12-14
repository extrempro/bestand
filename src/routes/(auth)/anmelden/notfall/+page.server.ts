import { fail, redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/audit.ts';
import { safeReturnTo } from '#lib/server/auth/entra.ts';
import { localLogin } from '#lib/server/auth/local.ts';
import { createSession, setSessionCookie } from '#lib/server/auth/session.ts';
import { ipPrefix } from '#lib/server/net.ts';
import { emergencyLoginLimiter } from '#lib/server/rate-limit.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const ziel = safeReturnTo(url.searchParams.get('ziel'));
	if (locals.person) redirect(303, ziel);
	return { ziel };
};

const FEHLER = 'Kennung, Passwort oder Code stimmen nicht.';

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		const ip = getClientAddress();
		// Je Adressbereich (/24 bzw. /48), damit wechselnde Adressen nicht helfen
		const absender = ipPrefix(ip) ?? ip;
		const gesperrt = emergencyLoginLimiter.blockedForMs(absender);
		if (gesperrt > 0) {
			await audit({ category: 'security', action: 'login.local.ip_throttled', ip });
			return fail(429, {
				kennung: '',
				fehler: `Zu viele Fehlversuche. Versuch es in ${Math.ceil(gesperrt / 60_000)} Minuten noch einmal.`
			});
		}
		const form = await request.formData();
		const text = (name: string, max: number) => {
			const v = form.get(name);
			return typeof v === 'string' ? v.slice(0, max) : '';
		};
		const loginName = text('kennung', 60);
		const result = await localLogin({
			loginName,
			password: text('passwort', 200),
			code: text('code', 20)
		});
		if (!result.ok) {
			emergencyLoginLimiter.fail(absender);
			await audit({
				category: 'security',
				action: result.reason === 'wait' ? 'login.local.throttled' : 'login.local.failed',
				details: { kennung: loginName.trim().toLowerCase().slice(0, 40) },
				ip
			});
			if (result.reason === 'wait') {
				const sekunden = Math.ceil(result.waitMs / 1000);
				return fail(429, {
					kennung: loginName,
					fehler: `Zu viele Fehlversuche. Versuch es in ${sekunden} Sekunden noch einmal.`
				});
			}
			return fail(400, { kennung: loginName, fehler: FEHLER });
		}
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
