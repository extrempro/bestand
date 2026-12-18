import { describe, expect, it } from 'vitest';
import { FOTO_ACCEPT, FOTO_MAX_BYTES, fotoFehler, groesse } from './dateiwahl.ts';
import { MAX_UPLOAD_BYTES, sniffImage } from './teile.ts';

describe('Dateiwahl', () => {
	it('erlaubt dieselben Typen und dieselbe Größe wie der Server', () => {
		expect(FOTO_ACCEPT).toBe('image/jpeg,image/png,image/webp');
		expect(FOTO_MAX_BYTES).toBe(MAX_UPLOAD_BYTES);
		// dieselben Arten, die der Server am Inhalt erkennt
		const art = (b: number[]) => sniffImage(new Uint8Array([...b, ...Array(16).fill(0)]));
		const erkannt = [
			art([0xff, 0xd8, 0xff]),
			art([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
			art(
				[...'RIFF']
					.map((c) => c.charCodeAt(0))
					.concat(
						[0, 0, 0, 0],
						[...'WEBP'].map((c) => c.charCodeAt(0))
					)
			)
		].map((k) => `image/${k}`);
		expect(FOTO_ACCEPT.split(',')).toEqual(erkannt);
	});
	it('prüft Typ, leere Datei und Größe', () => {
		expect(fotoFehler({ type: 'image/png', size: 1000 })).toBeNull();
		expect(fotoFehler({ type: 'image/webp', size: FOTO_MAX_BYTES })).toBeNull();
		expect(fotoFehler({ type: 'application/pdf', size: 10 })).toMatch(/kein Foto/);
		expect(fotoFehler({ type: 'image/heic', size: 10 })).toMatch(/kein Foto/);
		expect(fotoFehler({ type: 'image/svg+xml', size: 10 })).toMatch(/kein Foto/);
		expect(fotoFehler({ type: 'image/jpeg', size: 0 })).toMatch(/leer/);
		expect(fotoFehler({ type: 'image/jpeg', size: FOTO_MAX_BYTES + 1 })).toMatch(
			/zu groß \(15,1 MB\)\. Höchstens 15 MB/
		);
		// ohne Typ entscheidet der Server am Inhalt
		expect(fotoFehler({ type: '', size: 1000 })).toBeNull();
	});
	it('zeigt Größen deutsch', () => {
		expect(groesse(3.2 * 1024 * 1024)).toBe('3,2 MB');
		expect(groesse(850 * 1024)).toBe('850 KB');
		expect(groesse(10)).toBe('1 KB');
		expect(groesse(15 * 1024 * 1024)).toBe('15 MB');
		expect(groesse(1048575)).toBe('1 MB');
		expect(groesse(1023 * 1024)).toBe('1.023 KB');
		expect(groesse(20.04 * 1024 * 1024, true)).toBe('20,1 MB');
	});
});
