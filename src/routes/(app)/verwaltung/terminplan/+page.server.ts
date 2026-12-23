import { fail } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { saveProjektBegriff } from '#lib/server/begriffe.ts';
import { formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import {
	getMapping,
	getProbe,
	INTERVAL_MINUTES,
	listRuns,
	requestProbe,
	requestRun,
	saveMapping,
	scheduleStats
} from '#lib/server/terminplan/index.ts';
import { checkMapping, MAPPING_FIELDS } from '#lib/terminplan.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * Projekte und Terminplan (Spec Kap. 8, 10; seit 0.63.0 mit dem Begriff „Projekt“ und dem
 * Probeabruf): Stand, Abrufe, Feldzuordnung. Nur System-Admins.
 */
export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	const [mapping, runs, stats, probe] = await Promise.all([
		getMapping(),
		listRuns(10),
		scheduleStats(),
		getProbe()
	]);
	return {
		mapping,
		runs,
		stats,
		probe,
		interval: INTERVAL_MINUTES
	};
};

function zuordnungAus(f: FormData) {
	const input: Record<string, string> = { dateFormat: formText(f, 'dateFormat', 10) };
	for (const m of MAPPING_FIELDS) input[m.key] = formText(f, m.key, 220);
	return { input, ...checkMapping(input) };
}

export const actions: Actions = {
	zuordnung: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const { input, mapping, errors } = zuordnungAus(await readForm(request));
		if (!mapping) return fail(400, { input, errors });
		await saveMapping(mapping, { personId: p.personId, ip: getClientAddress() });
		return {
			meldung: 'Zuordnung gespeichert. Der nächste Abruf folgt in spätestens einer Minute.'
		};
	},
	probe: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const { input, mapping, errors } = zuordnungAus(await readForm(request));
		if (!mapping) return fail(400, { input, errors });
		await requestProbe(mapping, { personId: p.personId, ip: getClientAddress() });
		return {
			input,
			probe: true,
			meldung:
				'Probeabruf angefordert. Das Ergebnis steht in spätestens einer Minute hier; gespeichert ist noch nichts.'
		};
	},
	abrufen: async ({ locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		await requestRun({ personId: p.personId, ip: getClientAddress() });
		return { meldung: 'Abruf angefordert. Er folgt in spätestens einer Minute.' };
	},
	projekt: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const r = await saveProjektBegriff(
			{ personId: p.personId, ip: getClientAddress() },
			await readForm(request)
		);
		if (!r.ok)
			return fail(400, {
				begriffFehler: r.errors.datum
					? undefined
					: (r.errors.projekt ?? r.message ?? 'Bitte prüfen.'),
				datumFehler: r.errors.datum
			});
		return { meldung: 'Begriff gespeichert.' };
	}
};
