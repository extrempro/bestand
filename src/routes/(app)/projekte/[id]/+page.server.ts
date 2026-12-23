import { error, fail } from '@sveltejs/kit';
import { hasAnyRole, requireAnyRole } from '#lib/server/auth/access.ts';
import { formText } from '#lib/server/bereich.ts';
import {
	getProject,
	hasImported,
	labelProject,
	mergeProject,
	mergeTargets,
	updateManualProject
} from '#lib/server/terminplan/projekte.ts';
import { itemsPerArea } from '#lib/server/projektzuordnung.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const p = requireAnyRole(locals);
	const data = await getProject(p.personId, params.id);
	if (!data) error(404, 'Nicht gefunden.');
	const mayEdit =
		hasAnyRole(p, 'verwaltung') && data.project.source === 'manual' && !data.project.mergedIntoId;
	const ziel = (url.searchParams.get('ziel') ?? '').slice(0, 60).trim();
	return {
		...data,
		mayEdit,
		mayLabel: hasAnyRole(p, 'verwaltung') && !data.project.mergedIntoId,
		teile: await itemsPerArea(p.personId, params.id),
		mayMerge: mayEdit && (await hasImported(p.personId)),
		ziel,
		targets: mayEdit && ziel ? await mergeTargets(p.personId, ziel) : []
	};
};

export const actions: Actions = {
	aendern: async ({ request, locals, params, getClientAddress }) => {
		const p = requireAnyRole(locals, 'verwaltung');
		const f = await readForm(request);
		const r = await updateManualProject(
			{ personId: p.personId, ip: getClientAddress() },
			params.id,
			{
				title: formText(f, 'titel', 200),
				subtitle: formText(f, 'untertitel', 300),
				category: formText(f, 'kategorie', 100),
				ended: formText(f, 'beendet', 1) === '1'
			}
		);
		if (!r.ok) return fail(400, { fehler: Object.values(r.errors).join(' ') });
		return { meldung: 'Gespeichert.' };
	},
	kennzeichnen: async ({ request, locals, params, getClientAddress }) => {
		const p = requireAnyRole(locals, 'verwaltung');
		const f = await readForm(request);
		const input = { code: formText(f, 'kuerzel', 20), startsOn: formText(f, 'datum', 20) };
		const r = await labelProject(
			{ personId: p.personId, ip: getClientAddress() },
			params.id,
			input
		);
		if (!r.ok) return fail(400, { kennzeichen: { ...input, errors: r.errors } });
		return { meldung: 'Gespeichert.' };
	},
	zusammenfuehren: async ({ request, locals, params, getClientAddress }) => {
		const p = requireAnyRole(locals, 'verwaltung');
		const f = await readForm(request);
		const r = await mergeProject(
			{ personId: p.personId, ip: getClientAddress() },
			params.id,
			formText(f, 'ziel', 40)
		);
		if (!r.ok) return fail(400, { fehler: Object.values(r.errors).join(' ') });
		return { meldung: 'Zusammengeführt.' };
	}
};
