import { describe, expect, it } from 'vitest';
import { isAsset, isPublic } from './public-paths.ts';

describe('Öffentliche Pfade', () => {
	it('nur Build-Dateien unter /_app/', () => {
		expect(isAsset('/_app/immutable/entry/start.js')).toBe(true);
		expect(isAsset('/_app/version.json')).toBe(true);
		expect(isAsset('/_app/remote/abc/def')).toBe(false);
		expect(isAsset('/_app/')).toBe(false);
		expect(isAsset('/_app/immutablex/a.js')).toBe(false);
	});

	it('Dateien aus static/ nur mit genauem Namen', () => {
		for (const p of [
			'/manifest.webmanifest',
			'/offline.html',
			'/offline.css',
			'/service-worker.js',
			'/favicon.svg'
		])
			expect(isAsset(p), p).toBe(true);
		expect(isAsset('/icons/icon-192.png')).toBe(true);
		for (const p of [
			'/icons/../bereich/a',
			'/icons/a/b.png',
			'/icons/A.png',
			'/icons/a.png/x',
			'/offline.html/x',
			'/bereich/a'
		])
			expect(isAsset(p), p).toBe(false);
	});

	it('Anmeldung und Health', () => {
		expect(isPublic('/anmelden')).toBe(true);
		expect(isPublic('/anmelden/notfall')).toBe(true);
		expect(isPublic('/anmeldenx')).toBe(false);
		expect(isPublic('/health')).toBe(true);
	});
});
