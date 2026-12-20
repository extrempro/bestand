import { error, redirect } from '@sveltejs/kit';
import { ALTE_KAPITEL, kapitel } from '#lib/handbuch.ts';
import { handbuchDaten } from '#lib/server/handbuch.ts';
import type { PageServerLoad } from './$types';

/**
 * Ein Kapitel (seit 0.59.0). Frühere Kennungen leiten auf das heutige Kapitel weiter; die
 * Bereichswahl bleibt in der Adresse. Kapitel anderer Rollen sind lesbar (Rechte ändert das
 * Handbuch nicht), die Seite sagt dann, für wen es ist.
 */
export const load: PageServerLoad = async ({ locals, url, params }) => {
	const daten = await handbuchDaten(locals, url);
	const neu = Object.hasOwn(ALTE_KAPITEL, params.id) ? ALTE_KAPITEL[params.id] : null;
	if (neu) redirect(308, `/handbuch/${neu}${url.search}`);
	const ids = kapitel(daten.handbuchBegriffe, daten.funktionen ?? undefined).map((k) => k.id);
	if (!ids.includes(params.id)) error(404, 'Dieses Kapitel gibt es nicht.');
	return { ...daten, id: params.id };
};
