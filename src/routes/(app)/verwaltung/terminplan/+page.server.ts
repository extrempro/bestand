import { fail } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { formText } from '#lib/server/bereich.ts';
import {
	getMapping,
	INTERVAL_MINUTES,
	listRuns,
	requestRun,
	saveMapping,
	scheduleStats
} from '#lib/server/terminplan/index.ts';
import { checkMapping, MAPPING_FIELDS } from '#lib/terminplan.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

/** Terminplan-Schnittstelle (Spec Kap. 8, 10): Feldzuordnung und Abrufe, nur System-Admin. */
export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	const [mapping, runs, stats] = await Promise.all([getMapping(), listRuns(10), scheduleStats()]);
	return { mapping, runs, stats, interval: INTERVAL_MINUTES };
};

export const actions: Actions = {
	zuordnung: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const f = await readForm(request);
		const input: Record<string, string> = { dateFormat: formText(f, 'dateFormat', 10) };
		for (const m of MAPPING_FIELDS) input[m.key] = formText(f, m.key, 220);
		const { mapping, errors } = checkMapping(input);
		if (!mapping) return fail(400, { input, errors });
		await saveMapping(mapping, { personId: p.personId, ip: getClientAddress() });
		return {
			meldung: 'Zuordnung gespeichert. Der nächste Abruf folgt in spätestens einer Minute.'
		};
	},
	abrufen: async ({ locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		await requestRun({ personId: p.personId, ip: getClientAddress() });
		return { meldung: 'Abruf angefordert. Er folgt in spätestens einer Minute.' };
	}
};
