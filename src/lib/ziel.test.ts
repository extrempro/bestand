import { describe, expect, it } from 'vitest';
import { safeTarget } from './ziel.ts';

describe('Rücksprungziele (kein Open Redirect)', () => {
	it.each([
		['/bereich/a?x=1#y', '/bereich/a?x=1#y'],
		['//fremd.example', '/'],
		['https://fremd.example', '/'],
		['/\t/fremd.example', '/'],
		['/\\fremd.example', '/'],
		['bereich', '/'],
		[null, '/'],
		['/' + 'a'.repeat(3000), '/'],
		['/.//fremd.example', '/'],
		['/a/..//fremd.example', '/'],
		['/%2e%2e/%2e%2e//fremd.example', '/'],
		['/./bereich/a', '/bereich/a']
	])('%s → %s', (input, expected) => {
		expect(safeTarget(input, 2000)).toBe(expected);
	});
});
