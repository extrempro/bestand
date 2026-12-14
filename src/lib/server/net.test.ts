import { describe, expect, it } from 'vitest';
import { ipPrefix } from './net.ts';

describe('IP-Adressen im Protokoll gekürzt', () => {
	it.each([
		['192.0.2.57', '192.0.2.0/24'],
		['::ffff:198.51.100.9', '198.51.100.0/24'],
		['2001:db8:abcd:12::1', '2001:db8:abcd::/48'],
		['kein-ip', null],
		[null, null]
	])('%s → %s', (ip, expected) => {
		expect(ipPrefix(ip)).toBe(expected);
	});
});
