import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const A = '/bereich/bereich-a';

test('Akzentfarbe: zu hell wird abgelehnt, Vorschlag übernehmen, gilt in der App', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	await anmelden(page, 'ada');
	await page.goto('/verwaltung/darstellung');
	await keineA11yFehler(page);
	const feld = page.getByRole('textbox', { name: 'Farbe', exact: true });
	await feld.fill('#e55f22');
	await expect(page.locator('#farbe-pruefung')).toContainText('✕');
	// der Server prüft auch: ohne Vorschlag abgelehnt
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('alert')).toContainText('Zu wenig Kontrast');
	await page.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(page.locator('#farbe-pruefung')).toContainText('✓');
	const vorschlag = await feld.inputValue();
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('status')).toContainText('Gespeichert');
	// die ausgelieferte Seite trägt die Farbe (der Server liest sie höchstens eine Minute zwischengespeichert)
	await expect(async () => {
		await page.goto(`${A}/lager`);
		await expect(page.locator('style#akzent')).toHaveCount(1);
	}).toPass({ timeout: 70_000 });
	expect(await page.locator('style#akzent').textContent()).toContain(vorschlag);
	await keineA11yFehler(page);
	// zurück auf das neutrale Blau
	await page.goto('/verwaltung/darstellung');
	await page.getByRole('button', { name: 'Neutrales Blau' }).click();
	await expect(page.getByRole('status')).toContainText('Zurückgesetzt');
});

test('Akzentfarbe: nur System-Admins; nur Hex-Werte', async ({ request }) => {
	const post = (wer: 'eva' | 'ada', farbe: string) =>
		request.post(`${BASE.origin}/verwaltung/darstellung?/akzent`, {
			headers: { cookie: `__Host-bestand-sitzung=${token(wer)}`, origin: BASE.origin },
			form: { farbe },
			maxRedirects: 0
		});
	expect((await post('eva', '#2d5b9a')).status()).toBe(403);
	for (const boese of ['#2d5b9a;}body{display:none', 'red', 'url(x)', '#fff']) {
		expect((await post('ada', boese)).status(), boese).toBe(400);
	}
});

test('Kennfarbe je Bereich: Punkt in der Auswahl und Streifen unter dem Kopf', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	await anmelden(page, 'eva');
	await page.goto(`${A}/einstellungen`);
	await page.locator('summary').filter({ hasText: 'Kennfarbe' }).click();
	const feld = page.getByRole('textbox', { name: 'Kennfarbe (optional)', exact: true });
	await feld.fill('#f0e9c5');
	await page.getByRole('button', { name: 'Kennfarbe speichern' }).click();
	await expect(page.getByRole('alert')).toContainText('nötig 3 : 1');
	await page.getByRole('button', { name: 'Übernehmen' }).click();
	await page.getByRole('button', { name: 'Kennfarbe speichern' }).click();
	await expect(page.getByRole('status')).toContainText('Gespeichert');
	await page.goto(`${A}/lager`);
	await expect(page.locator('.kennstreifen')).toBeVisible();
	await expect(page.locator('.bereichswahl summary .kennpunkt')).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.emulateMedia({ colorScheme: 'dark' });
	await keineA11yFehler(page);
	// entfernen
	await page.goto(`${A}/einstellungen`);
	await page.locator('summary').filter({ hasText: 'Kennfarbe' }).click();
	await feld.fill('');
	await page.getByRole('button', { name: 'Kennfarbe speichern' }).click();
	await expect(page.getByRole('status')).toContainText('Gespeichert');
	await page.goto(`${A}/lager`);
	await expect(page.locator('.kennstreifen')).toHaveCount(0);
});

test('Kennfarbe: Leser darf nicht, fremder Bereich 404', async ({ request }) => {
	const post = (wer: 'ina' | 'eva', bereich: string, farbe: string) =>
		request.post(`${BASE.origin}/bereich/${bereich}/einstellungen?/kennfarbe`, {
			headers: { cookie: `__Host-bestand-sitzung=${token(wer)}`, origin: BASE.origin },
			form: { kennfarbe: farbe },
			maxRedirects: 0
		});
	expect((await post('ina', 'bereich-a', '#0f8a8a')).status()).toBe(403);
	expect((await post('eva', 'bereich-b', '#0f8a8a')).status()).toBe(404);
	expect((await post('eva', 'bereich-a', '#0f8a8a;}x{')).status()).toBe(400);
});
