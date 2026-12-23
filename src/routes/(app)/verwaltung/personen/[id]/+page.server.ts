import { error, fail, redirect } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import { entziehen } from '#lib/server/personen-aktionen.ts';
import { kontoLoeschen, kontoStand } from '#lib/server/konten.ts';
import { personDetail, rolleGeben, sitzungenBeenden, sperren } from '#lib/server/personen.ts';
import { listAreas } from '#lib/server/verwaltung.ts';
import type { Actions, PageServerLoad } from './$types';

/** Eine Person (seit 0.60.0): Rollen mit Herkunft, Rolle geben, sperren, Sitzungen beenden. */
export const load: PageServerLoad = async ({ locals, params }) => {
	const p = requireSystemAdmin(locals);
	const person = await personDetail(params.id);
	if (!person) error(404, 'Nicht gefunden.');
	const [areas, konto] = await Promise.all([listAreas(), kontoStand(params.id)]);
	return {
		person,
		konto,
		selbst: p.personId,
		bereiche: areas.map((a) => ({ id: a.id, name: a.name }))
	};
};

const wer = (locals: App.Locals, ip: string) => ({
	personId: requireSystemAdmin(locals).personId,
	ip
});

export const actions: Actions = {
	geben: async ({ request, locals, params, getClientAddress }) => {
		const who = wer(locals, getClientAddress());
		const form = await readForm(request);
		const r = await rolleGeben(who, {
			areaId: formText(form, 'areaId', 40),
			role: formText(form, 'role', 30),
			personId: params.id,
			bis: formText(form, 'bis', 20)
		});
		if (!r.ok) return fail(400, { fehler: r.fehler });
		return { meldung: 'Rolle gegeben. Sie gilt ab sofort.' };
	},
	entziehen: async ({ request, locals, getClientAddress }) =>
		entziehen(request, wer(locals, getClientAddress()), null),
	sperren: async ({ locals, params, getClientAddress }) => {
		const r = await sperren(wer(locals, getClientAddress()), params.id, true);
		if (!r.ok) return fail(400, { fehler: r.fehler });
		return { meldung: 'Gesperrt. Alle Sitzungen sind beendet.' };
	},
	entsperren: async ({ locals, params, getClientAddress }) => {
		const r = await sperren(wer(locals, getClientAddress()), params.id, false);
		if (!r.ok) return fail(400, { fehler: r.fehler });
		return { meldung: 'Entsperrt.' };
	},
	loeschen: async ({ locals, params, getClientAddress }) => {
		const r = await kontoLoeschen(wer(locals, getClientAddress()), params.id);
		if (!r.ok) return fail(400, { fehler: r.fehler });
		redirect(303, '/verwaltung/personen?geloescht=1');
	},
	sitzungen: async ({ locals, params, getClientAddress }) => {
		const r = await sitzungenBeenden(wer(locals, getClientAddress()), params.id);
		if (!r.ok) return fail(400, { fehler: r.fehler });
		return { meldung: 'Alle Sitzungen beendet. Die Person muss sich neu anmelden.' };
	}
};
