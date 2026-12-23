/** Zusammenstellungen in einer Transportanfrage: was fehlt noch (Spec Kap. 6.4, seit 0.71.0). */
import { searchKey } from './lager.ts';

export interface GroupHint {
	id: string;
	name: string;
	/** alle nicht ausgesonderten Teile: Kennung und der Träger, auf dem es steht */
	members: { code: string; carrier: string | null }[];
}

export interface Incomplete {
	id: string;
	name: string;
	/** wie viele dabei sind, auch über ihren Träger */
	present: number;
	total: number;
	/** Kennungen der fehlenden Teile */
	missing: string[];
}

/**
 * Unvollständige Zusammenstellungen zu den gewählten Kennungen. Ein Teil ist dabei, wenn es
 * selbst oder sein Träger in der Anfrage steht.
 */
export function incompleteGroups(groups: GroupHint[], codes: string[]): Incomplete[] {
	const chosen = new Set(codes.map((c) => searchKey(c)));
	const out = new Map<string, Incomplete>();
	for (const g of groups) {
		if (out.has(g.id)) continue;
		const missing = g.members
			.filter(
				(m) => !chosen.has(searchKey(m.code)) && !(m.carrier && chosen.has(searchKey(m.carrier)))
			)
			.map((m) => m.code);
		if (missing.length)
			out.set(g.id, {
				id: g.id,
				name: g.name,
				present: g.members.length - missing.length,
				total: g.members.length,
				missing
			});
	}
	return [...out.values()];
}
