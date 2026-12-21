import { fail } from '@sveltejs/kit';
import { areaFor, formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import { EINLADUNG_STUNDEN, GAST_MAX_TAGE, gastEinladen } from '#lib/server/gaeste.ts';
import type { Actions, PageServerLoad } from './$types';

/** Gast einladen (Bereichsverwaltung; seit 0.62.0). Der Link erscheint nur einmal. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	await areaFor(locals, params.slug, 'einrichten');
	return {
		mail: (url.searchParams.get('mail') ?? '').slice(0, 254),
		maxTage: GAST_MAX_TAGE,
		stunden: EINLADUNG_STUNDEN
	};
};

export const actions: Actions = {
	default: async ({ request, locals, params, url, getClientAddress }) => {
		const { area, who } = await areaFor(locals, params.slug, 'einrichten', getClientAddress());
		const form = await readForm(request);
		const eingabe = {
			name: formText(form, 'name', 200),
			mail: formText(form, 'mail', 300),
			bis: formText(form, 'bis', 20),
			neuEinrichten: form.get('neu') === '1'
		};
		const r = await gastEinladen(who, { areaId: area.id, ...eingabe });
		if (!r.ok) return fail(400, { ...eingabe, fehler: r.fehler, feld: r.feld });
		return {
			meldung: r.link
				? 'Eingeladen. Gib den Link jetzt weiter, er erscheint nur dieses eine Mal.'
				: 'Rolle gegeben. Der Gast ist schon eingerichtet und meldet sich wie gewohnt an.',
			link: r.link ? `${url.origin}/anmelden/gast/einrichten/${r.link}` : null,
			mail: eingabe.mail
		};
	}
};
