import { fail } from '@sveltejs/kit';
import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import {
	geltendesLogo,
	LOGO_MAX_ANFRAGE,
	ANMELDUNG_GRENZEN,
	ANMELDUNG_VORGABE,
	APPNAME_GRENZEN,
	loadAppName,
	saveAppName,
	loadAkzent,
	loadAnmeldung,
	loadLogoStand,
	removeLogo,
	saveAkzent,
	saveAnmeldung,
	saveLogo
} from '#lib/server/marke.ts';
import type { Actions, PageServerLoad } from './$types';

/** Akzentfarbe und Logo für die ganze App; nur System-Admins. */
export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	const logo = await loadLogoStand();
	return {
		akzent: (await loadAkzent()) ?? '',
		anmeldung: await loadAnmeldung(),
		anmeldungVorgabe: ANMELDUNG_VORGABE,
		grenzen: ANMELDUNG_GRENZEN,
		name: await loadAppName(),
		namenGrenzen: APPNAME_GRENZEN,
		logo: logo ? { status: logo.status, geltend: geltendesLogo(logo) } : null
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
		// zu große Anfragen gar nicht erst einlesen
		const laenge = Number(request.headers.get('content-length') ?? '');
		if (!Number.isFinite(laenge) || laenge > LOGO_MAX_ANFRAGE)
			return fail(413, { logoFehler: 'Bild zu groß (höchstens 2 MB).' });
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
	anmeldung: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const form = await readForm(request);
		const werte = {
			titel: formText(form, 'titel', 400),
			text: formText(form, 'text', 1600),
			kontakt: formText(form, 'kontakt', 400)
		};
		const r = await saveAnmeldung({ personId: p.personId, ip: getClientAddress() }, werte);
		if (!r.ok) return fail(400, { anmeldungWerte: werte, anmeldungFehler: r.errors });
		return {
			anmeldungMeldung: 'Gespeichert. Die Anmeldeseite zeigt es spätestens nach einer Minute.'
		};
	},
	name: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const form = await readForm(request);
		const werte = { name: formText(form, 'name', 200), kurz: formText(form, 'kurz', 100) };
		const r = await saveAppName({ personId: p.personId, ip: getClientAddress() }, werte);
		if (!r.ok) return fail(400, { nameWerte: werte, nameFehler: r.errors });
		return {
			nameMeldung: 'Gespeichert. Überall sichtbar spätestens nach einer Minute.'
		};
	},
	logo_entfernen: async ({ locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		await removeLogo({ personId: p.personId, ip: getClientAddress() });
		return { logoMeldung: 'Logo entfernt. Im Kopf steht wieder die Bildmarke.' };
	}
};
