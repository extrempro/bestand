import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** Ein Bereich beginnt mit dem Bestand (docs/design.md, Rahmen); die Rechte prüft das Layout. */
export const load: PageServerLoad = async ({ params, parent }) => {
	await parent();
	redirect(303, `/bereich/${params.slug}/teile`);
};
