import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { listAudit } from '#lib/server/verwaltung.ts';
import type { PageServerLoad } from './$types';

const SEITE = 200;

export const load: PageServerLoad = async ({ locals, url }) => {
	requireSystemAdmin(locals);
	const vorText = url.searchParams.get('vor');
	const vor = vorText && /^[1-9][0-9]{0,15}$/.test(vorText) ? Number(vorText) : undefined;
	const rows = await listAudit(SEITE + 1, vor);
	const weitere = rows.length > SEITE;
	rows.length = Math.min(rows.length, SEITE);
	return {
		vor: vor ?? null,
		aelter: weitere ? rows[rows.length - 1].id : null,
		eintraege: rows.map((r) => ({
			id: r.id,
			at: r.at.toISOString(),
			category: r.category,
			action: r.action,
			actor: r.actor,
			area: r.area,
			details: r.details ? JSON.stringify(r.details) : '',
			ipPrefix: r.ipPrefix
		}))
	};
};
