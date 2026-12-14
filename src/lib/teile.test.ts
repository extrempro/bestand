import { describe, expect, it } from 'vitest';
import {
	checkAttributes,
	checkSize,
	formatEuro,
	parseCountry,
	parseEuro,
	parseKg,
	sniffImage,
	type AttributeDef
} from './teile.ts';

const defs: AttributeDef[] = [
	{
		id: 'a',
		name: 'Material',
		type: 'select',
		choices: [{ label: 'Holz' }],
		required: true,
		active: true
	},
	{ id: 'b', name: 'Länge', type: 'measure', choices: [], required: false, active: true },
	{ id: 'c', name: 'Hinweis', type: 'text', choices: [], required: false, active: true },
	{ id: 'd', name: 'Schwer', type: 'bool', choices: [], required: false, active: true },
	{ id: 'e', name: 'Alt', type: 'text', choices: [], required: true, active: false }
];

describe('Teile: Merkmale und Angaben', () => {
	it('Merkmale nach Typ, Pflicht, ausgeblendete werden ignoriert', () => {
		const ok = checkAttributes(
			defs,
			(id) => ({ a: 'Holz', b: '12,5', c: 'x\u0000y', d: '1', e: 'egal' })[id] ?? ''
		);
		expect(ok.errors).toEqual({});
		expect(ok.values).toEqual({ a: 'Holz', b: 12.5, c: 'x y', d: true });
		const bad = checkAttributes(defs, (id) => ({ a: 'Stein', b: '1e9' })[id] ?? '');
		expect(Object.keys(bad.errors)).toEqual(['a', 'b']);
		expect(checkAttributes(defs, () => '').errors.a).toMatch(/Pflicht/);
	});

	it('Größe je Größenart', () => {
		expect(checkSize('none', '48')).toEqual({ size: null });
		expect(checkSize('head', '57').size).toBe('57');
		expect(checkSize('head', '90').error).toBeTruthy();
		expect(checkSize('shoe', '42,5').size).toBe('42,5');
		expect(checkSize('clothing', 'xl').size).toBe('XL');
		expect(checkSize('clothing', '<b>').error).toBeTruthy();
	});

	it('Wert, Gewicht, Land', () => {
		expect(parseEuro('1.250,5')).toBe('invalid');
		expect(parseEuro('1250,5')).toBe(125050);
		expect(parseEuro('12 €')).toBe(1200);
		expect(parseEuro('')).toBeNull();
		expect(formatEuro(125050)).toMatch(/1\.250,50/);
		expect(parseKg('12,5')).toBe(12500);
		expect(parseKg('-1')).toBe('invalid');
		expect(parseCountry('de')).toBe('DE');
		expect(parseCountry('DEU')).toBe('invalid');
	});

	it('Bildtyp am Inhalt', () => {
		expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
		expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
			'png'
		);
		expect(sniffImage(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('webp');
		expect(sniffImage(new TextEncoder().encode('<svg xmlns='))).toBeNull();
		expect(sniffImage(new TextEncoder().encode('GIF89a'))).toBeNull();
	});
});
