import { fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { hasAnyRole, requireAnyRole } from '#lib/server/auth/access.ts';
import { formText } from '#lib/server/bereich.ts';
import {
	countProjects,
	createManualProject,
	listProjects
} from '#lib/server/terminplan/projekte.ts';
import type { Actions, PageServerLoad } from './$types';
import { readForm } from '#lib/server/form.ts';

/** Projekte aus dem Terminplan und von Hand (Spec Kap. 6.5); jede Rolle liest. */
export const load: PageServerLoad = async ({ locals, url }) => {
	const p = requireAnyRole(locals);
	const q = (url.searchParams.get('q') ?? '').slice(0, 60).trim();
	const ended = url.searchParams.get('beendet') === '1';
	const [projects, zahlen] = await Promise.all([
		listProjects(p.personId, { q: q || undefined, ended }),
		countProjects(p.personId, q || undefined)
	]);
	return { q, ended, mayCreate: hasAnyRole(p, 'verwaltung'), projects, zahlen };
};

export const actions: Actions = {
	anlegen: async ({ request, locals, getClientAddress }) => {
		const p = requireAnyRole(locals, 'verwaltung');
		const f = await readForm(request);
		const input = {
			title: formText(f, 'titel', 200),
			subtitle: formText(f, 'untertitel', 300),
			category: formText(f, 'kategorie', 100),
			code: formText(f, 'kuerzel', 20),
			startsOn: formText(f, 'datum', 20)
		};
		const r = await createManualProject({ personId: p.personId, ip: getClientAddress() }, input);
		if (!r.ok) return fail(400, { ...input, errors: r.errors });
		redirect(303, resolve('/(app)/projekte/[id]', { id: r.id }));
	}
};
