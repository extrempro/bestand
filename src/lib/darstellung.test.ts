import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { darstellung, inSeite } from './darstellung.ts';

const html = readFileSync('src/app.html', 'utf8');

describe('Darstellung', () => {
	it('nur bekannte Werte, sonst automatisch', () => {
		expect(darstellung('dunkel')).toBe('dunkel');
		expect(darstellung('Dunkel')).toBe('auto');
		expect(darstellung('" onload="x')).toBe('auto');
		expect(darstellung(null)).toBe('auto');
	});

	it('schreibt Darstellung und Farbe der Browserleiste in app.html', () => {
		expect(inSeite(html, 'auto')).toBe(html);
		const dunkel = inSeite(html, 'dunkel');
		expect(dunkel).toContain('<html lang="de" data-darstellung="dunkel">');
		expect(dunkel).toContain('<meta name="theme-color" content="#151b22" />');
		expect(dunkel).not.toContain('prefers-color-scheme');
		expect(dunkel).toContain('<meta name="color-scheme" content="dark" />');
		const hell = inSeite(html, 'hell');
		expect(hell).toContain('data-darstellung="hell"');
		expect(hell).toContain('<meta name="theme-color" content="#2d5b9a" />');
		expect(hell).toContain('<meta name="color-scheme" content="light" />');
	});
});
