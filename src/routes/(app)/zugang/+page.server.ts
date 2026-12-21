import { error, fail } from '@sveltejs/kit';
import { requirePrincipal } from '#lib/server/auth/access.ts';
import { readForm } from '#lib/server/form.ts';
import { passwortAendern, PASSWORT_MIN } from '#lib/server/gaeste.ts';
import type { Actions, PageServerLoad } from './$types';

/** Passwort ändern – nur für Gäste (seit 0.62.0); alle anderen melden sich mit Microsoft an. */
function nurGast(locals: App.Locals) {
	const p = requirePrincipal(locals);
	if (locals.session?.authMethod !== 'gast') error(404, 'Nicht gefunden.');
	return { personId: p.personId, sitzungId: locals.session.id };
}

export const load: PageServerLoad = async ({ locals }) => {
	nurGast(locals);
	return { min: PASSWORT_MIN };
};

export const actions: Actions = {
	default: async ({ request, locals, getClientAddress }) => {
		const g = nurGast(locals);
		const form = await readForm(request);
		const text = (n: string) => {
			const v = form.get(n);
			return typeof v === 'string' ? v.slice(0, 201) : '';
		};
		const r = await passwortAendern({
			...g,
			alt: text('alt'),
			neu: text('neu'),
			wiederholung: text('wiederholung'),
			code: text('code').slice(0, 20),
			ip: getClientAddress()
		});
		if (!r.ok) return fail(400, { fehler: r.fehler, feld: r.feld });
		return { meldung: 'Passwort geändert. Andere Geräte sind abgemeldet.' };
	}
};
