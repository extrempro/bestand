import { areaFor } from '#lib/server/bereich.ts';
import {
	countTransports,
	LIST_STATUS,
	listTransports,
	type ListStatus,
	waitingForMe
} from '#lib/server/transporte.ts';
import { rolesAllow } from '#lib/roles.ts';
import { isoWeek, parseWeek, weekStart } from '#lib/transporte.ts';
import { berlinToUtc } from '#lib/terminplan.ts';
import type { PageServerLoad } from './$types';

/** Transporte als Liste oder Woche (Spec Kap. 6.4); alle Rollen des Bereichs. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { area, who } = await areaFor(locals, params.slug, 'einsehen');
	const roles = locals.principal!.roles.get(area.id);
	// Namen der anfragenden Person nur für Rollen, die mit Transporten arbeiten
	const names = rolesAllow(roles, 'lagern');
	const sp = url.searchParams;
	const ansicht = sp.get('ansicht') === 'woche' ? 'woche' : 'liste';
	const statusParam = sp.get('status') ?? '';
	const status: ListStatus = (LIST_STATUS as readonly string[]).includes(statusParam)
		? (statusParam as ListStatus)
		: 'offen';
	const mine = sp.get('meine') === '1';
	// „Wartet auf dich“: Antworten nur die Rolle „Transport“
	const antworten = rolesAllow(roles, 'transport');
	const [wartet, zahlen] = await Promise.all([
		rolesAllow(roles, 'lagern') ? waitingForMe(who.personId, area.id, antworten) : [],
		countTransports(who.personId, area.id, mine)
	]);
	const gemeinsam = { status, mine, wartet, zahlen, antworten };

	if (ansicht === 'woche') {
		const today = new Date(
			new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }) + 'T00:00:00Z'
		);
		const monday = parseWeek(sp.get('woche') ?? '') ?? weekStart(today);
		const days = Array.from({ length: 7 }, (_, i) => {
			const d = new Date(monday);
			d.setUTCDate(d.getUTCDate() + i);
			return d.toISOString().slice(0, 10);
		});
		const from = berlinToUtc(
			monday.getUTCFullYear(),
			monday.getUTCMonth() + 1,
			monday.getUTCDate(),
			0,
			0,
			0
		);
		const next = new Date(monday);
		next.setUTCDate(next.getUTCDate() + 7);
		const to = berlinToUtc(
			next.getUTCFullYear(),
			next.getUTCMonth() + 1,
			next.getUTCDate(),
			0,
			0,
			0
		);
		const prev = new Date(monday);
		prev.setUTCDate(prev.getUTCDate() - 7);
		const liste = await listTransports(
			who.personId,
			area.id,
			{ status: 'alle', mine, from, to },
			names
		);
		// gewählter Tag (unter 1024 px nur dieser): heute, wenn in der Woche, sonst Montag
		const tagParam = sp.get('tag') ?? '';
		const heute = today.toISOString().slice(0, 10);
		const tag = days.includes(tagParam) ? tagParam : days.includes(heute) ? heute : days[0];
		return {
			ansicht,
			...gemeinsam,
			liste,
			woche: {
				name: isoWeek(monday),
				days,
				prev: isoWeek(prev),
				next: isoWeek(next),
				heute: isoWeek(today),
				tag
			}
		};
	}
	const liste = await listTransports(who.personId, area.id, { status, mine }, names);
	return { ansicht, ...gemeinsam, liste, woche: null };
};
