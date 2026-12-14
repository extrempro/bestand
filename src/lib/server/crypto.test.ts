import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret } from './crypto.ts';

const KEY = Buffer.alloc(32, 1).toString('base64');
const OTHER = Buffer.alloc(32, 2).toString('base64');

describe('Verschlüsselung kleiner Geheimnisse', () => {
	it('ver- und entschlüsselt', () => {
		const plain = new Uint8Array([1, 2, 3, 4]);
		expect(decryptSecret(encryptSecret(plain, KEY), KEY)).toEqual(plain);
	});
	it('lehnt falschen Schlüssel und veränderte Daten ab', () => {
		const enc = encryptSecret(new Uint8Array([9, 9]), KEY);
		expect(() => decryptSecret(enc, OTHER)).toThrow();
		const [v, iv, tag, data] = enc.split('.');
		const flipped = Buffer.from(data, 'base64url');
		flipped[0] ^= 1;
		expect(() =>
			decryptSecret([v, iv, tag, flipped.toString('base64url')].join('.'), KEY)
		).toThrow();
		expect(() => decryptSecret([v, iv, tag.slice(0, 8), data].join('.'), KEY)).toThrow();
	});
	it('verlangt einen 32-Byte-Schlüssel', () => {
		expect(() => encryptSecret(new Uint8Array([1]), Buffer.alloc(16).toString('base64'))).toThrow();
	});
});
