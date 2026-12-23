import { error, fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { createRepair, heute, MAX_DUE_DAYS } from '#lib/server/aenderungen.ts';
import { listRecipients, MAX_CHOSEN } from '#lib/server/empfaenger.ts';
import { readForm } from '#lib/server/form.ts';
import { getItem } from '#lib/server/teile.ts';
import type { Actions, PageServerLoad } from './$types';

/** Änderungsschein anlegen (Spec Kap. 6.8): Bearbeiten und Bereichsverwaltung. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'bearbeiten');
	const it = await getItem(who.personId, area.id, url.searchParams.get('teil') ?? '');
	if (!it) error(404, 'Nicht gefunden.');
	const jetzt = new Date();
	return {
		// ohne Adressen: die sieht nur die Bereichsverwaltung in den Einstellungen
		empfaenger: (await listRecipients(who.personId, area.id))
			.filter((r) => r.usable)
			.map(({ id, kind, name, preselected }) => ({ id, kind, name, preselected })),
		maxEmpfaenger: MAX_CHOSEN,
		heute: heute(jetzt),
		spaetestens: heute(new Date(jetzt.getTime() + MAX_DUE_DAYS * 86_400_000)),
		teil: { id: it.item.id, code: it.item.code, title: it.item.title }
	};
};

export const actions: Actions = {
	anlegen: async ({ request, locals, params, url, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'bearbeiten', getClientAddress());
		const f = await readForm(request);
		const foto = f.get('foto');
		const empfaenger = f
			.getAll('empfaenger')
			.filter((v) => typeof v === 'string')
			.slice(0, 50);
		const r = await createRepair(
			who,
			area,
			{
				itemId: formText(f, 'teil', 40),
				description: formText(f, 'beschreibung', 4000),
				urgency: formText(f, 'dringlichkeit', 10),
				marks: formText(f, 'markierungen', 200_000),
				photo: foto instanceof File ? foto : null,
				form: f,
				dueOn: formText(f, 'fertig_bis', 10),
				recipientIds: empfaenger
			},
			process.env.ORIGIN?.trim() || url.origin
		);
		if (!r.ok)
			return fail(400, {
				errors: r.errors,
				werte: {
					beschreibung: formText(f, 'beschreibung', 2000),
					dringlichkeit: formText(f, 'dringlichkeit', 10),
					fertigBis: formText(f, 'fertig_bis', 10),
					empfaenger
				}
			});
		redirect(
			303,
			resolve('/(app)/bereich/[slug]/aenderungen/[id]', { slug: params.slug, id: r.id })
		);
	}
};
