import { fail } from '@sveltejs/kit';
import paket from '../../../../package.json';
import { requirePrincipal } from '#lib/server/auth/access.ts';
import { formText } from '#lib/server/bereich.ts';
import { readForm } from '#lib/server/form.ts';
import { AttemptLimiter } from '#lib/server/rate-limit.ts';
import {
	ANFRAGE_MAX_BYTES,
	cleanPage,
	createFeedback,
	TEXT_MAX
} from '#lib/server/rueckmeldung.ts';
import type { Actions, PageServerLoad } from './$types';

/** Je Person 10 Rückmeldungen in einer Stunde */
const limiter = new AttemptLimiter({ limit: 10, windowMs: 60 * 60_000 });

export const load: PageServerLoad = async ({ locals, url }) => {
	requirePrincipal(locals);
	return { von: cleanPage(url.searchParams.get('von')) };
};

export const actions: Actions = {
	senden: async ({ request, locals }) => {
		const p = requirePrincipal(locals);
		// zu große Anfragen (Bild) gar nicht erst einlesen
		const laenge = Number(request.headers.get('content-length') ?? '0');
		if (!Number.isFinite(laenge) || laenge > ANFRAGE_MAX_BYTES)
			return fail(413, {
				werte: { kind: '', text: '', page: null },
				errors: { bild: 'Bild zu groß (höchstens 10 MB).' },
				fehler: 'Bild zu groß (höchstens 10 MB).'
			});
		// Mengenbremse vor dem Einlesen (zählt auch abgelehnte Versuche)
		if (limiter.acquire(p.personId) > 0)
			return fail(429, {
				werte: { kind: '', text: '', page: null },
				errors: {},
				fehler: 'Zu viele Rückmeldungen in kurzer Zeit. Bitte später noch einmal.'
			});
		const f = await readForm(request);
		const datei = f.get('bild');
		const bild =
			datei instanceof File && datei.size > 0 ? new Uint8Array(await datei.arrayBuffer()) : null;
		const input = {
			kind: formText(f, 'art', 10),
			// großzügig abschneiden; die Prüfung meldet zu lange Texte (kein stilles Kürzen)
			text: formText(f, 'text', TEXT_MAX * 4),
			page: cleanPage(formText(f, 'von', 210)),
			technik: formText(f, 'technik', 16_000) || null
		};
		const r = await createFeedback({ ...input, bild }, p.personId, paket.version);
		if (!r.ok) return fail(400, { werte: input, errors: r.errors });
		// „?/senden“ ersetzt die Adresse samt Rücksprungziel: es kommt mit der Antwort zurück
		return { gesendet: true, von: input.page };
	}
};
