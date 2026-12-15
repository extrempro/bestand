import { error, fail, redirect } from '@sveltejs/kit';
import { requirePrincipal } from '#lib/server/auth/access.ts';
import { formInt, formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import {
	listNotifications,
	markAllRead,
	notify,
	openNotification
} from '#lib/server/benachrichtigungen.ts';
import { devices, subscribe, unsubscribe, unsubscribeAll, vapidKeys } from '#lib/server/push.ts';
import { AttemptLimiter } from '#lib/server/rate-limit.ts';
import type { Actions, PageServerLoad } from './$types';

/** Anmelden und Testhinweise je Person begrenzen */
const pushLimiter = new AttemptLimiter({ limit: 10, windowMs: 15 * 60_000 });

/** Eigene Benachrichtigungen und Push (Spec Kap. 7); nur die Person selbst. */
export const load: PageServerLoad = async ({ locals }) => {
	const p = requirePrincipal(locals);
	return {
		liste: await listNotifications(p.personId),
		push: {
			// Fehlt der Schlüssel (z. B. falscher ENCRYPTION_KEY), nur Push nicht anbieten
			publicKey: await vapidKeys()
				.then((v) => v.publicKey)
				.catch(() => null),
			geraete: (await devices(p.personId)).count
		}
	};
};

function who(locals: App.Locals, ip: string) {
	const p = requirePrincipal(locals);
	return { personId: p.personId, ip };
}

export const actions: Actions = {
	oeffnen: async ({ request, locals }) => {
		const p = requirePrincipal(locals);
		const f = await readForm(request);
		const link = await openNotification(p.personId, formInt(f, 'id'));
		if (!link) error(404, 'Nicht gefunden.');
		redirect(303, link);
	},
	gelesen: async ({ locals }) => {
		const p = requirePrincipal(locals);
		await markAllRead(p.personId);
		return { meldung: 'Alle als gelesen markiert.' };
	},
	push_an: async ({ request, locals, getClientAddress }) => {
		const w = who(locals, getClientAddress());
		if (pushLimiter.acquire(w.personId) > 0)
			return fail(429, { fehler: 'Zu viele Versuche. Bitte später noch einmal.' });
		const f = await readForm(request);
		const dauer = formText(f, 'dauer', 20);
		if (dauer !== 'sitzung' && dauer !== 'dauerhaft')
			return fail(400, { fehler: 'Bitte die Dauer wählen.' });
		// „nur bis zum Abmelden“: an die Sitzung binden (geteilte Geräte)
		const sessionId = dauer === 'sitzung' ? (locals.session?.id ?? null) : null;
		if (dauer === 'sitzung' && !sessionId) return fail(400, { fehler: 'Keine Sitzung.' });
		const r = await subscribe(w, sessionId, {
			endpoint: formText(f, 'endpoint', 1001),
			p256dh: formText(f, 'p256dh', 200),
			auth: formText(f, 'auth', 100)
		});
		if (r === 'ungueltig')
			return fail(400, { fehler: 'Dieses Gerät bzw. dieser Push-Dienst wird nicht unterstützt.' });
		if (r === 'fremd')
			return fail(409, {
				fehler:
					'Push ließ sich auf diesem Gerät nicht einschalten. Bitte im Browser Push für diese Seite zurücksetzen.'
			});
		return {
			meldung:
				dauer === 'sitzung'
					? 'Push ist bis zum Abmelden eingeschaltet.'
					: 'Push ist auf diesem Gerät eingeschaltet.'
		};
	},
	/** Ist dieses Gerät (Adresse) für die angemeldete Person eingeschaltet? */
	push_status: async ({ request, locals }) => {
		const p = requirePrincipal(locals);
		const f = await readForm(request);
		const d = await devices(p.personId, formText(f, 'endpoint', 1001));
		return { aktiv: d.thisDevice };
	},
	push_aus: async ({ request, locals, getClientAddress }) => {
		const f = await readForm(request);
		await unsubscribe(who(locals, getClientAddress()), formText(f, 'endpoint', 1001));
		return { meldung: 'Push ist auf diesem Gerät ausgeschaltet.' };
	},
	push_alle_aus: async ({ locals, getClientAddress }) => {
		const n = await unsubscribeAll(who(locals, getClientAddress()));
		return { meldung: `Push ist auf ${n === 1 ? 'einem Gerät' : `${n} Geräten`} ausgeschaltet.` };
	},
	push_test: async ({ locals, getClientAddress }) => {
		const w = who(locals, getClientAddress());
		if (pushLimiter.acquire(w.personId) > 0)
			return fail(429, { fehler: 'Zu viele Versuche. Bitte später noch einmal.' });
		await notify([w.personId], {
			areaId: null,
			kind: 'push.test',
			label: 'Testhinweis',
			link: '/benachrichtigungen'
		});
		return { meldung: 'Testhinweis ist unterwegs (kann einige Sekunden dauern).' };
	}
};
