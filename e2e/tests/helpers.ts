import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

/** Personen aus seed.sql. */
export type Person =
	| 'ina'
	| 'max'
	| 'ada'
	| 'eva'
	| 'tom'
	| 'uwe'
	| 'ida'
	| 'gina'
	| `neu-${'pc' | 'tablet' | 'handy' | 'handscanner'}`;

export const BASE = new URL(process.env.BASE_URL ?? 'http://localhost:3999');

export function token(wer: Person): string {
	return `e2e-${wer}`.padEnd(43, '0');
}

export async function anmelden(page: Page, wer: Person) {
	await page.context().addCookies([
		{
			name: '__Host-bestand-sitzung',
			value: token(wer),
			domain: BASE.hostname,
			path: '/',
			secure: true,
			httpOnly: true,
			sameSite: 'Lax'
		}
	]);
}

/** Keine Verstöße gegen WCAG 2.2 A/AA, die axe-core erkennt. */
export async function keineA11yFehler(page: Page) {
	const ergebnis = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
		.analyze();
	const kurz = ergebnis.violations.map(
		(v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`
	);
	expect(kurz, 'Barrierefreiheit').toEqual([]);
}

/** Die Seite ist nicht breiter als der Bildschirm. */
export async function nichtZuBreit(page: Page) {
	const [breite, sicht] = await page.evaluate(() => [
		document.documentElement.scrollWidth,
		window.innerWidth
	]);
	expect(breite, 'Seitenbreite').toBeLessThanOrEqual(sicht);
}

/** Zugangsdaten des Notfallzugangs, die e2e/start.sh beim Einrichten abgelegt hat. */
export function notfallZugang(): { kennung: string; passwort: string; schluessel: string } {
	return JSON.parse(readFileSync(new URL('../.notfall.json', import.meta.url), 'utf8'));
}

function base32(input: string): Buffer {
	const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
	let bits = '';
	for (const c of input.replace(/[\s=]/g, '').toUpperCase()) {
		bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
	}
	const bytes = bits.match(/.{8}/g) ?? [];
	return Buffer.from(bytes.map((b) => parseInt(b, 2)));
}

/** TOTP-Code (RFC 6238, SHA-1, 6 Ziffern) für einen Zeitschritt relativ zu jetzt. */
export function totp(schluessel: string, versatz = 0): string {
	const step = BigInt(Math.floor(Date.now() / 1000 / 30) + versatz);
	const msg = Buffer.alloc(8);
	msg.writeBigUInt64BE(step);
	const h = createHmac('sha1', base32(schluessel)).update(msg).digest();
	const o = h[h.length - 1] & 0xf;
	const n = (h.readUInt32BE(o) & 0x7fffffff) % 1_000_000;
	return String(n).padStart(6, '0');
}

/** Foto über den Baustein Dateiwahl wählen (Knopf „Foto wählen“ bzw. „Anderes Foto“). */
export async function fotoWaehlen(
	page: Page,
	datei: { name: string; mimeType: string; buffer: Buffer },
	knopf = 'Foto wählen'
) {
	const [auswahl] = await Promise.all([
		page.waitForEvent('filechooser'),
		page.getByRole('button', { name: knopf, exact: true }).click()
	]);
	await auswahl.setFiles(datei);
}
