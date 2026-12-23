import { describe, expect, it } from 'vitest';
import { ORTE_SCHLUESSEL, orteVergessen } from './geraet.ts';

function speicher(werte: Record<string, string>) {
	const m = new Map(Object.entries(werte));
	return {
		m,
		get length() {
			return m.size;
		},
		key: (i: number) => [...m.keys()][i] ?? null,
		removeItem: (k: string) => void m.delete(k)
	} as unknown as Storage & { m: Map<string, string> };
}

describe('Zuletzt genutzte Orte', () => {
	it('löscht die Orte aller Bereiche, sonst nichts', () => {
		const s = speicher({
			[`${ORTE_SCHLUESSEL}bereich-a`]: '["Ort A"]',
			'bestand.scanmodus': 'kamera',
			[`${ORTE_SCHLUESSEL}bereich-b`]: '["Ort B"]'
		});
		orteVergessen(() => s);
		expect([...s.m.keys()]).toEqual(['bestand.scanmodus']);
	});
	it('ohne Speicher kein Fehler', () => {
		expect(() =>
			orteVergessen(() => {
				throw new Error('gesperrt');
			})
		).not.toThrow();
	});
});
