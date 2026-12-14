import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit, token } from './helpers';

const A = '/bereich/bereich-a';
const BLOCK = '00000000-0000-4000-8000-0000000000b1';

test.describe('Etiketten: Rechte', () => {
	test('Nur lesen und Transport: kein Druck (403); fremder Bereich 404', async ({ request }) => {
		const get = (wer: 'ina' | 'tom' | 'eva' | 'max', pfad: string) =>
			request.get(pfad, { headers: { cookie: `__Host-bestand-sitzung=${token(wer)}` } });
		expect((await get('ina', `${A}/etiketten?ort=${BLOCK}`)).status()).toBe(403);
		expect((await get('tom', `${A}/etiketten?q=wg`)).status()).toBe(403);
		expect((await get('eva', '/bereich/bereich-b/etiketten?q=wg')).status()).toBe(404);
		// Feld aus Bereich B über Bereich A
		expect(
			(await get('max', `${A}/etiketten?ort=00000000-0000-4000-8000-0000000000b4`)).status()
		).toBe(404);
		expect((await get('max', `${A}/etiketten?ort=${BLOCK}&format=x`)).status()).toBe(400);
		const ok = await get('max', `${A}/etiketten?ort=${BLOCK}&reihe=2&format=klein`);
		expect(ok.status()).toBe(200);
		expect(ok.headers()['content-type']).toBe('application/pdf');
		expect(ok.headers()['cache-control']).toContain('no-store');
		expect((await ok.body()).subarray(0, 5).toString()).toBe('%PDF-');
	});

	test('Nur lesen sieht keinen Druck-Abschnitt', async ({ page }) => {
		await anmelden(page, 'ina');
		await page.goto(`${A}/lager/${BLOCK}`);
		await expect(page.getByText('Etiketten drucken')).toHaveCount(0);
	});
});

test('Bearbeiten druckt Etiketten eines Lagerblocks', async ({ page }) => {
	await anmelden(page, 'max');
	await page.goto(`${A}/lager/${BLOCK}`);
	const abschnitt = page.locator('details.abschnitt', { hasText: 'Etiketten drucken' });
	await abschnitt.locator('summary').click();
	await abschnitt.getByLabel('Format').selectOption('klein');
	await abschnitt.getByLabel('Reihe').selectOption('1');
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	const [antwort] = await Promise.all([
		page.waitForResponse((r) => r.url().includes('/etiketten?')),
		abschnitt.getByRole('button', { name: 'PDF erstellen' }).click()
	]);
	expect(antwort.status()).toBe(200);
	expect(antwort.url()).toContain('reihe=1');
	expect(antwort.headers()['content-type']).toBe('application/pdf');
});

test('Nachprüfung: fremde Herkunft, HEAD und Prototyp-Formate werden abgewiesen', async ({
	request
}) => {
	const cookie = `__Host-bestand-sitzung=${token('max')}`;
	const url = `${A}/etiketten?ort=${BLOCK}&reihe=1`;
	expect(
		(await request.get(url, { headers: { cookie, 'sec-fetch-site': 'cross-site' } })).status()
	).toBe(403);
	expect((await request.head(url, { headers: { cookie } })).status()).toBe(405);
	for (const f of ['__proto__', 'toString', 'constructor']) {
		expect((await request.get(`${url}&format=${f}`, { headers: { cookie } })).status(), f).toBe(
			400
		);
	}
});
