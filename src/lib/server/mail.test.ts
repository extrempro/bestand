import { describe, expect, it } from 'vitest';
import {
	allowedAddress,
	backoffMs,
	cleanBody,
	cleanSubject,
	describeMailConfig,
	getMailConfig,
	parseDomains
} from './mail.ts';

describe('Mail: Adressen, Domains, Inhalte', () => {
	it('nur Adressen erlaubter Domains, in Normalform', () => {
		const d = ['example.com'];
		expect(allowedAddress(' Ina.Beispiel@Example.com ', d)).toBe('ina.beispiel@example.com');
		for (const a of [
			'ina@evil.example',
			'ina@sub.example.com',
			'ina@example.com.evil.test',
			'ina@exämple.com',
			'"ina"@example.com',
			'ina@@example.com',
			'ina..b@example.com',
			'ina@example.com\nbcc@example.com',
			'ina example@example.com',
			'',
			null
		])
			expect(allowedAddress(a, d)).toBeNull();
	});

	it('Domains: Komma-getrennt, ungültige abgelehnt', () => {
		expect(parseDomains(' Example.com, example.org ,')).toEqual(['example.com', 'example.org']);
		expect(parseDomains(undefined)).toEqual([]);
		expect(() => parseDomains('example.com, *.example.org')).toThrow(/MAIL_ALLOWED_DOMAINS/);
		expect(() => parseDomains('localhost')).toThrow();
	});

	it('ohne vollständige Einrichtung kein Versand', () => {
		const entra = {
			ENTRA_TENANT_ID: '00000000-0000-4000-8000-000000000001',
			ENTRA_CLIENT_ID: '00000000-0000-4000-8000-000000000002',
			ENTRA_CLIENT_CERT_PATH: '/run/secrets/x.pem'
		};
		expect(getMailConfig({ ...entra, MAIL_ALLOWED_DOMAINS: 'example.com' })).toBeNull();
		expect(getMailConfig({ ...entra, MAIL_SENDER: 'b@example.com' })).toBeNull();
		expect(
			getMailConfig({ ...entra, MAIL_SENDER: 'b@other.test', MAIL_ALLOWED_DOMAINS: 'example.com' })
		).toBeNull();
		expect(
			getMailConfig({ MAIL_SENDER: 'b@example.com', MAIL_ALLOWED_DOMAINS: 'example.com' })
		).toBeNull();
		expect(
			getMailConfig({ ...entra, MAIL_SENDER: 'b@example.com', MAIL_ALLOWED_DOMAINS: 'example.com' })
		).toMatchObject({ sender: 'b@example.com', domains: ['example.com'] });
	});

	it('Fehlkonfiguration schaltet nur Mail ab und wird benannt', () => {
		const entra = {
			ENTRA_TENANT_ID: '00000000-0000-4000-8000-000000000001',
			ENTRA_CLIENT_ID: '00000000-0000-4000-8000-000000000002',
			ENTRA_CLIENT_CERT_PATH: '/x.pem'
		};
		const bad = describeMailConfig({
			...entra,
			MAIL_SENDER: 'b@example.com',
			MAIL_ALLOWED_DOMAINS: '*.example.com'
		});
		expect(bad.cfg).toBeNull();
		expect(bad.message).toMatch(/MAIL_ALLOWED_DOMAINS.*kein Versand/);
		const fremd = describeMailConfig({
			...entra,
			MAIL_SENDER: 'b@other.test',
			MAIL_ALLOWED_DOMAINS: 'example.com'
		});
		expect(fremd.message).toMatch(/MAIL_SENDER liegt nicht in MAIL_ALLOWED_DOMAINS/);
		expect(describeMailConfig({}).message).toMatch(/nicht eingerichtet/);
		expect(
			describeMailConfig({
				...entra,
				MAIL_SENDER: 'b@example.com',
				MAIL_ALLOWED_DOMAINS: 'example.com'
			}).cfg
		).not.toBeNull();
	});

	it('Betreff einzeilig, Text ohne Steuerzeichen, begrenzt; Wartezeiten wachsen', () => {
		expect(cleanSubject('A\r\nBcc: x@example.com\u0000')).toBe('A Bcc: x@example.com');
		expect(cleanSubject('x'.repeat(300))).toHaveLength(120);
		expect(cleanBody('a\r\nb\u0007c\td')).toBe('a\nbcd');
		expect(cleanBody('y'.repeat(20_000))).toHaveLength(10_000);
		expect([1, 2, 3, 4].map(backoffMs)).toEqual([60_000, 120_000, 240_000, 480_000]);
		expect(backoffMs(20)).toBe(2 * 3_600_000);
	});
});
