import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const A = '/bereich/bereich-a';
const TEIL = '00000000-0000-4000-8000-000000000211';

test('Belege: Absender in den Einstellungen, PDF aus einer Merkliste, Rechte', async ({
	page,
	request
}, info) => {
	// Absender pflegt die Bereichsverwaltung
	await anmelden(page, 'eva');
	await page.goto(`${A}/einstellungen`);
	await page.locator('summary').filter({ hasText: 'Absender' }).click();
	await page
		.getByLabel('Absender im Kopf von Lieferschein und Zoll-Warenliste')
		.fill('Firma A\nStraße 1\n12345 Ort');
	await page.getByRole('button', { name: 'Absender speichern' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Gespeichert.' })).toBeVisible();

	// Merkliste mit Teil und Träger, Beleg erstellen (Bearbeiten)
	await anmelden(page, 'max');
	await page.goto(`${A}/merklisten`);
	await page.getByText('Neue Liste').click();
	await page.getByLabel('Name').fill(`Beleg ${info.project.name}`);
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: `Beleg ${info.project.name}` })
	).toBeVisible();
	const liste = page.url();
	await page.goto(`${A}/teile/${TEIL}`);
	const sel = page.getByLabel('Merkliste', { exact: true });
	if (await sel.count()) await sel.selectOption({ label: `Beleg ${info.project.name}` });
	await page.getByRole('button', { name: 'Merken' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Gemerkt' })).toBeVisible();
	await page.goto(liste);
	await page.getByText('Beleg erstellen (PDF)').click();
	await expect(page.locator('#zoll-hilfe')).toContainText('Warenliste: 1 Position');
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.getByLabel('Zoll-Warenliste (Carnet)').check();
	await page.getByLabel('Empfänger (optional)').fill('Firma B\nWeg 2');
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: 'PDF erstellen' }).click()
	]);
	expect(download.suggestedFilename()).toMatch(/^warenliste-\d{4}-\d{2}-\d{2}\.pdf$/);

	// „Nur lesen“ sieht den Abschnitt nicht und bekommt 403; fremder Origin 403
	const id = liste.split('/').pop()!;
	const post = (wer: 'ina' | 'max', origin = BASE.origin) =>
		request.post(`${A}/merklisten/${id}/beleg`, {
			headers: {
				cookie: `__Host-bestand-sitzung=${token(wer)}`,
				origin,
				'content-type': 'application/x-www-form-urlencoded'
			},
			data: 'art=lieferschein&datum=2030-01-07',
			maxRedirects: 0
		});
	expect((await post('ina')).status()).toBe(403);
	expect((await post('max', 'https://evil.example')).status()).toBe(403);
	const ok = await post('max');
	expect(ok.status()).toBe(200);
	expect(ok.headers()['content-type']).toBe('application/pdf');
	expect(ok.headers()['x-content-type-options']).toBe('nosniff');
	expect((await ok.body()).subarray(0, 5).toString()).toBe('%PDF-');
	const bad = await request.post(`${A}/merklisten/${id}/beleg`, {
		headers: {
			cookie: `__Host-bestand-sitzung=${token('max')}`,
			origin: BASE.origin,
			'content-type': 'application/x-www-form-urlencoded'
		},
		data: 'art=lieferschein&datum=2030-02-30'
	});
	expect(bad.status()).toBe(400);
});
