import { describe, expect, it } from 'vitest';
import { formEcho } from './teile-form.ts';

describe('formEcho', () => {
	it('gibt Schlagworte ohne doppelte und höchstens 20 zurück', () => {
		const f = new FormData();
		for (let i = 0; i < 30; i++) f.append('tags', i < 5 ? 'a' : `t${i}`);
		f.append('titel', 'X');
		const e = formEcho(f);
		expect((e.tags as string[]).filter((t) => t === 'a')).toHaveLength(1);
		expect(e.tags).toHaveLength(20);
		expect(e.titel).toBe('X');
	});
});
