import { describe, expect, it } from 'vitest';
import { incompleteGroups, type GroupHint } from './zusammenstellungen.ts';

const g = (id: string, ...members: [string, string | null][]): GroupHint => ({
	id,
	name: `Gruppe ${id}`,
	members: members.map(([code, carrier]) => ({ code, carrier }))
});

describe('Zusammenstellungen in einer Transportanfrage', () => {
	const a = g('1', ['TL-0001', null], ['TL-0002', 'WG-0001'], ['TL-0003', null]);
	it('nennt fehlende Teile; über den Träger zählt mit, andere Schreibweise auch', () => {
		expect(incompleteGroups([a], ['tl-1'])).toEqual([
			{ id: '1', name: 'Gruppe 1', present: 1, total: 3, missing: ['TL-0002', 'TL-0003'] }
		]);
		expect(incompleteGroups([a], ['TL-0001', 'WG-0001'])[0].missing).toEqual(['TL-0003']);
	});
	it('vollständig: kein Hinweis; dieselbe Gruppe nur einmal', () => {
		expect(incompleteGroups([a, a], ['TL-0001', 'TL-0003', 'WG-1'])).toEqual([]);
		expect(incompleteGroups([a, a], ['TL-0001'])).toHaveLength(1);
		expect(incompleteGroups([], ['TL-0001'])).toEqual([]);
	});
});
