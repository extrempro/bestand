import { describe, expect, it } from 'vitest';
import { FOTO_ACCEPT, FOTO_MAX_BYTES, fotoFehler, groesse } from './dateiwahl.ts';
import { MAX_UPLOAD_BYTES } from './teile.ts';

describe('Dateiwahl', () => {
	it('erlaubt dieselben Typen und dieselbe Größe wie der Server', () => {
		expect(FOTO_ACCEPT).toBe('image/jpeg,image/png,image/webp');
		expect(FOTO_MAX_BYTES).toBe(MAX_UPLOAD_BYTES);
	});
	it('prüft Typ, leere Datei und Größe', () => {
		expect(fotoFehler({ type: 'image/png', size: 1000 })).toBeNull();
		expect(fotoFehler({ type: 'image/webp', size: FOTO_MAX_BYTES })).toBeNull();
		expect(fotoFehler({ type: 'application/pdf', size: 10 })).toMatch(/kein Foto/);
		expect(fotoFehler({ type: 'image/heic', size: 10 })).toMatch(/kein Foto/);
		expect(fotoFehler({ type: 'image/svg+xml', size: 10 })).toMatch(/kein Foto/);
		expect(fotoFehler({ type: 'image/jpeg', size: 0 })).toMatch(/leer/);
		expect(fotoFehler({ type: 'image/jpeg', size: FOTO_MAX_BYTES + 1 })).toMatch(
			/zu groß \(15 MB\)\. Höchstens 15 MB/
		);
	});
	it('zeigt Größen deutsch', () => {
		expect(groesse(3.2 * 1024 * 1024)).toBe('3,2 MB');
		expect(groesse(850 * 1024)).toBe('850 KB');
		expect(groesse(10)).toBe('1 KB');
		expect(groesse(15 * 1024 * 1024)).toBe('15 MB');
	});
});
