import { fail, redirect } from '@sveltejs/kit';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import { changeLimiter, createTransport, transportFormContext } from '#lib/server/transporte.ts';
import { splitCodes } from '#lib/transporte.ts';
import type { Actions, PageServerLoad } from './$types';

/** Transport anfragen (Spec Kap. 6.4): Bearbeiten und Bereichsverwaltung. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'bearbeiten');
	// Vorbelegung aus Träger- bzw. Teile-Seite (?k=WG-0001) oder Merkliste (mehrfach k)
	const k = url.searchParams
		.getAll('k')
		.slice(0, 50)
		.map((v) => v.slice(0, 40).trim())
		.filter(Boolean)
		.join('\n');
	return { ...(await transportFormContext(who.personId, area.id)), vorbelegt: k };
};

export const actions: Actions = {
	anlegen: async ({ request, locals, params, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'bearbeiten', getClientAddress());
		if (changeLimiter.acquire(who.personId) > 0)
			return fail(429, {
				errors: { form: 'Zu viele Anfragen. Bitte später noch einmal.' },
				values: null
			});
		const f = await readForm(request);
		const values = {
			kennungen: formText(f, 'kennungen', 3000),
			ziel: formText(f, 'ziel', 10),
			ort: formText(f, 'ort', 40),
			datum: formText(f, 'datum', 10),
			zeit: formText(f, 'zeit', 5),
			bisDatum: formText(f, 'bis_datum', 10),
			bisZeit: formText(f, 'bis_zeit', 5),
			projekt: formText(f, 'projekt', 40),
			bemerkung: formText(f, 'bemerkung', 600)
		};
		const r = await createTransport(who, area, {
			codes: splitCodes(values.kennungen),
			target: values.ziel,
			placeId: values.ort,
			date: values.datum,
			time: values.zeit,
			endDate: values.bisDatum,
			endTime: values.bisZeit,
			projectId: values.projekt,
			note: values.bemerkung
		});
		if (!r.ok) return fail(400, { errors: r.errors, values });
		redirect(303, `/bereich/${area.slug}/transporte/${r.id}`);
	}
};
