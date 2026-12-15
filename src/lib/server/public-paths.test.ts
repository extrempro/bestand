import { describe, expect, it } from 'vitest';
import { isAsset, isPublic, PUBLIC_BODY_LIMIT, publicBodyRejection } from './public-paths.ts';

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
	it('öffentliche Pfade: Inhalte nur mit kleiner, angegebener Länge', () => {
		expect(publicBodyRejection('POST', '/anmelden/notfall', '120')).toBeNull();
		expect(publicBodyRejection('POST', '/anmelden/notfall', String(PUBLIC_BODY_LIMIT + 1))).toBe(
			413
		);
		expect(publicBodyRejection('POST', '/anmelden/notfall', null)).toBe(411);
		expect(publicBodyRejection('POST', '/anmelden/notfall', '1e9')).toBe(411);
		expect(publicBodyRejection('GET', '/anmelden', null)).toBeNull();
		// angemeldete Pfade (Uploads) prüft der Hook hier nicht
		expect(publicBodyRejection('POST', '/bereich/a/teile/neu', '16000000')).toBeNull();
	});
});
