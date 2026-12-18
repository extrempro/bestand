import { fail } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import { loadAkzent, loadLogoStand, removeLogo, saveAkzent, saveLogo } from '#lib/server/marke.ts';
import type { Actions, PageServerLoad } from './$types';

/** Akzentfarbe und Logo für die ganze App; nur System-Admins. */
export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	const logo = await loadLogoStand();
	return {
		akzent: (await loadAkzent()) ?? '',
		logo: logo
			? logo.status === 'ready'
				? { status: logo.status, sha: logo.sha, breite: logo.breite, hoehe: logo.hoehe }
				: { status: logo.status }
			: null
	};
};

export const actions: Actions = {
	akzent: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const form = await readForm(request);
		const zuruecksetzen = formText(form, 'zuruecksetzen', 1) === '1';
		const farbe = zuruecksetzen ? '' : formText(form, 'farbe', 20);
		const r = await saveAkzent({ personId: p.personId, ip: getClientAddress() }, farbe);
		if (!r.ok) return fail(400, { farbe, fehler: r.message, vorschlag: r.vorschlag ?? null });
		return { meldung: zuruecksetzen ? 'Zurückgesetzt auf das neutrale Blau.' : 'Gespeichert.' };
	},
	logo: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const form = await readForm(request);
		const datei = form.get('logo');
		if (!(datei instanceof File) || datei.size === 0)
			return fail(400, { logoFehler: 'Bitte ein Bild wählen.' });
		const r = await saveLogo(
			{ personId: p.personId, ip: getClientAddress() },
			new Uint8Array(await datei.arrayBuffer())
		);
		if (!r.ok) return fail(400, { logoFehler: r.message });
		return { logoMeldung: 'Hochgeladen. Das Logo wird gerade aufbereitet.' };
	},
	logo_entfernen: async ({ locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		await removeLogo({ personId: p.personId, ip: getClientAddress() });
		return { logoMeldung: 'Logo entfernt. Im Kopf steht wieder die Bildmarke.' };
	}
};
