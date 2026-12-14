import { requireSystemAdmin } from '#lib/server/auth/access.ts';
import { listAudit } from '#lib/server/verwaltung.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireSystemAdmin(locals);
	const rows = await listAudit(200);
	return {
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
