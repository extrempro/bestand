import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function svelteFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return svelteFiles(path);
		return path.endsWith('.svelte') ? [path] : [];
	});
}

// A <textarea> with server-rendered content is reset while hydrating, which drops text typed or
// scanned before the page became interactive. Prefilled textareas use the Textfeld component.
describe('Textfelder', () => {
	it('keine <textarea> mit vorbelegtem Inhalt außerhalb von Textfeld.svelte', () => {
		const funde = svelteFiles('src')
			.filter((f) => !f.endsWith('Textfeld.svelte'))
			.filter((f) => {
				const s = readFileSync(f, 'utf8');
				return /<textarea\b[^>]*>(?!\s*<\/textarea)/.test(s) || /<textarea\b[^>]*\bvalue=/.test(s);
			});
		expect(funde).toEqual([]);
	});
});
