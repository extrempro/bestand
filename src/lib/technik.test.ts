import { describe, expect, it } from 'vitest';
import { bereinigeTechnik, MAX_FEHLER, technikZeilen } from './technik.ts';

describe('Technische Angaben', () => {
	it('übernimmt nur bekannte Schlüssel mit passendem Typ', () => {
		const t = bereinigeTechnik({
			browser: 'Edge 143',
			system: 'Windows 11',
			zoom: 1.25,
			darstellung: 'dunkel',
			online: true,
			handscanner: 'ja',
			fehlernummer: 'F-7K3Q2M',
			cookie: 'geheim',
			url: 'https://example.com/?token=x',
			fehler: [{ zeit: '2026-12-20T13:02:11Z', art: 'js', text: 'TypeError: x\u202e', extra: 1 }]
		});
		expect(t).toEqual({
			browser: 'Edge 143',
			system: 'Windows 11',
			zoom: 1.25,
			darstellung: 'dunkel',
			online: true,
			fehlernummer: 'F-7K3Q2M',
			fehler: [{ zeit: '2026-12-20T13:02:11Z', art: 'js', text: 'TypeError: x' }]
		});
	});
	it('kürzt, begrenzt die Fehler und verwirft Unbrauchbares', () => {
		const viele = Array.from({ length: 30 }, (_, i) => ({
			zeit: '2026-12-20T13:02:11Z',
			art: 'anfrage',
			text: `GET /x ${i} → 500 ${'y'.repeat(400)}`
		}));
		const t = bereinigeTechnik({ browser: 'b'.repeat(200), fehler: viele, fehlernummer: '<x>' })!;
		expect([...t.browser!].length).toBe(80);
		expect(t.fehler).toHaveLength(MAX_FEHLER);
		expect(t.fehler![0].text.length).toBe(300);
		expect(t.fehlernummer).toBeUndefined();
		expect(bereinigeTechnik('x')).toBeNull();
		expect(bereinigeTechnik([1])).toBeNull();
		expect(bereinigeTechnik({ zoom: 1e9, darstellung: 'rot' })).toBeNull();
	});
	it('Zeilen für Anzeige und Kopieren', () => {
		const z = technikZeilen({
			browser: 'Edge 143',
			zoom: 1,
			darstellung: 'hell',
			fenster: '1440 × 900',
			swAktiv: true,
			swWartet: true
		});
		expect(z).toEqual([
			['Browser', 'Edge 143'],
			['Fenster', '1440 × 900 · Zoom 100 % · hell'],
			['Service Worker', 'aktiv, Update wartet']
		]);
	});
});
