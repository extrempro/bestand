import { error, fail } from '@sveltejs/kit';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { getRepair, heute, setRepairStatus } from '#lib/server/aenderungen.ts';
import { readForm } from '#lib/server/form.ts';
import type { Actions, PageServerLoad } from './$types';

/** Ein Änderungsschein: lesen jede Rolle; Status setzen Bearbeiten, Verwaltung, Werkstatt. */
export const load: PageServerLoad = async ({ locals, params }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einsehen');
	const r = await getRepair(who.personId, area.id, params.id);
	if (!r) error(404, 'Nicht gefunden.');
	return {
		ueberfaellig: !!r.dueOn && r.status !== 'erledigt' && r.dueOn < heute(),
		schein: {
			...r,
			createdAt: r.createdAt.toISOString(),
			events: r.events.map((e) => ({ ...e, at: e.at.toISOString() }))
		}
	};
};

export const actions: Actions = {
	status: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'werkstatt', getClientAddress());
		if (!(await getRepair(who.personId, area.id, params.id))) error(404, 'Nicht gefunden.');
		const r = await setRepairStatus(
			who,
			area,
			params.id,
			formText(await readForm(request), 'status', 20)
		);
		if (!r.ok) return fail(400, { message: r.message });
		return { message: 'Status gespeichert.' };
	}
};
