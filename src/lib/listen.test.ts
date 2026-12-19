import { describe, expect, it } from 'vitest';
import { mitParametern } from './listen.ts';

describe('Listen: Adressen mit Filtern', () => {
	it('setzt und entfernt Parameter, `n` fällt immer weg', () => {
		const sp = new URLSearchParams('q=wg&status=all&n=40');
		expect(mitParametern('/b/x/teile', sp, { status: null })).toBe('/b/x/teile?q=wg');
		expect(mitParametern('/b/x/teile', sp, { art: 'a1' })).toBe(
			'/b/x/teile?q=wg&status=all&art=a1'
		);
		expect(mitParametern('/b/x/teile', new URLSearchParams('n=40'), {})).toBe('/b/x/teile');
	});
	it('kodiert Werte, bleibt beim Pfad der Basis', () => {
		const a = mitParametern('/b/x/teile', new URLSearchParams(), { q: '//evil.example.com &x=1' });
		expect(a.startsWith('/b/x/teile?q=')).toBe(true);
		expect(new URL(a, 'https://app.example.com').origin).toBe('https://app.example.com');
		expect(new URL(a, 'https://app.example.com').searchParams.get('q')).toBe(
			'//evil.example.com &x=1'
		);
	});
});
