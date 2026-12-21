import { error, fail } from '@sveltejs/kit';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import {
	acceptProposal,
	answerTransport,
	changeLimiter,
	getTransport,
	withdrawTransport
} from '#lib/server/transporte.ts';
import { rolesAllow } from '#lib/roles.ts';
import { ANSWERS, type Answer } from '#lib/transporte.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einsehen');
	const roles = locals.principal!.roles.get(area.id);
	const t = await getTransport(who.personId, area.id, params.id, rolesAllow(roles, 'lagern'));
	if (!t) error(404, 'Nicht gefunden.');
	return {
		t,
		mayAnswer: rolesAllow(roles, 'transport'),
		// Zurückziehen: die anfragende Person oder die Bereichsverwaltung
		mayWithdraw: t.mine || rolesAllow(roles, 'einrichten'),
		mayAccept: t.mine
	};
};

export const actions: Actions = {
	antworten: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'transport', getClientAddress());
		if (changeLimiter.acquire(who.personId) > 0)
			return fail(429, { fehler: 'Zu viele Antworten. Bitte später noch einmal.' });
		const f = await readForm(request);
		const answer = formText(f, 'antwort', 10);
		if (!(ANSWERS as readonly string[]).includes(answer))
			return fail(400, { fehler: 'Unbekannte Antwort.' });
		const r = await answerTransport(who, area, params.id, {
			answer: answer as Answer,
			note: formText(f, 'notiz', 600),
			date: formText(f, 'datum', 10),
			time: formText(f, 'zeit', 5),
			endDate: formText(f, 'bis_datum', 10),
			endTime: formText(f, 'bis_zeit', 5)
		});
		if (!r.ok) return fail(400, { fehler: Object.values(r.errors).join(' '), errors: r.errors });
		return { meldung: 'Antwort gespeichert.' };
	},
	annehmen: async ({ locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einsehen', getClientAddress());
		const r = await acceptProposal(who, area, params.id);
		if (!r.ok) return fail(400, { fehler: Object.values(r.errors).join(' ') });
		return { meldung: 'Termin angenommen.' };
	},
	zurueckziehen: async ({ locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einsehen', getClientAddress());
		const admin = rolesAllow(locals.principal!.roles.get(area.id), 'einrichten');
		const r = await withdrawTransport(who, area, params.id, admin);
		if (!r.ok) return fail(400, { fehler: Object.values(r.errors).join(' ') });
		return { meldung: 'Zurückgezogen.' };
	}
};
