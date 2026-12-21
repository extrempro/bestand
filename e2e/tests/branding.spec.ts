import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const A = '/bereich/bereich-a';

test('Akzentfarbe: zu hell wird abgelehnt, Vorschlag übernehmen, gilt in der App', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	await anmelden(page, 'ada');
	await page.goto('/verwaltung/darstellung?reiter=farbe');
	await keineA11yFehler(page);
	const feld = page.getByRole('textbox', { name: 'Farbe', exact: true });
	await feld.fill('#e55f22');
	await expect(page.locator('#farbe-pruefung')).toContainText('✕');
	// der Server prüft auch: ohne Vorschlag abgelehnt
	await page
		.getByRole('region', { name: 'Akzentfarbe' })
		.getByRole('button', { name: 'Speichern' })
		.click();
	await expect(page.getByRole('alert')).toContainText('Zu wenig Kontrast');
	await page.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(page.locator('#farbe-pruefung')).toContainText('✓');
	const vorschlag = await feld.inputValue();
	await page
		.getByRole('region', { name: 'Akzentfarbe' })
		.getByRole('button', { name: 'Speichern' })
		.click();
	await expect(page.getByRole('status')).toContainText('Gespeichert');
	// die ausgelieferte Seite trägt die Farbe (der Server liest sie höchstens eine Minute zwischengespeichert)
	await expect(async () => {
		await page.goto(`${A}/lager`);
		await expect(page.locator('style#akzent')).toHaveCount(1);
	}).toPass({ timeout: 70_000 });
	expect(await page.locator('style#akzent').textContent()).toContain(vorschlag);
	await keineA11yFehler(page);
	// zurück auf das neutrale Blau
	await page.goto('/verwaltung/darstellung?reiter=farbe');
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
	await page.goto(`${A}/einstellungen/bezeichnungen`);
	const feld = page.getByRole('textbox', { name: 'Kennfarbe (optional)', exact: true });
	await feld.fill('#f0e9c5');
	await page.getByRole('button', { name: 'Kennfarbe speichern' }).click();
	await expect(page.getByRole('alert')).toContainText('nötig 3 : 1');
	await page.getByRole('button', { name: 'Übernehmen' }).click();
	await page.getByRole('button', { name: 'Kennfarbe speichern' }).click();
	await expect(page.getByRole('status')).toContainText('Gespeichert');
	await page.goto(`${A}/lager`);
	await expect(page.locator('.kennstreifen')).toBeVisible();
	// nur ein Bereich: Anzeige mit Kennfarbe und Rolle, keine Auswahl
	await expect(page.locator('.bereich-anzeige .kennbalken:not(.ohne)')).toBeVisible();
	await expect(page.locator('.bereich-anzeige')).toContainText('Bereich A');
	await expect(page.locator('.bereichswahl')).toHaveCount(0);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.emulateMedia({ colorScheme: 'dark' });
	await keineA11yFehler(page);
	// entfernen
	await page.goto(`${A}/einstellungen/bezeichnungen`);
	await feld.fill('');
	await page.getByRole('button', { name: 'Kennfarbe speichern' }).click();
	await expect(page.getByRole('status')).toContainText('Gespeichert');
	await page.goto(`${A}/lager`);
	await expect(page.locator('.kennstreifen')).toHaveCount(0);
});

test('Kennfarbe: Leser darf nicht, fremder Bereich 404', async ({ request }) => {
	const post = (wer: 'ina' | 'eva', bereich: string, farbe: string) =>
		request.post(`${BASE.origin}/bereich/${bereich}/einstellungen/bezeichnungen?/kennfarbe`, {
			headers: { cookie: `__Host-bestand-sitzung=${token(wer)}`, origin: BASE.origin },
			form: { kennfarbe: farbe },
			maxRedirects: 0
		});
	expect((await post('ina', 'bereich-a', '#0f8a8a')).status()).toBe(403);
	expect((await post('eva', 'bereich-b', '#0f8a8a')).status()).toBe(404);
	expect((await post('eva', 'bereich-a', '#0f8a8a;}x{')).status()).toBe(400);
});

test('Logo: hochladen, wartet auf Aufbereitung, entfernen mit Rückfrage', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	await anmelden(page, 'ada');
	await page.goto('/verwaltung/darstellung?reiter=logo');
	await expect(page.getByText('Bildmarke (kein eigenes Logo)')).toBeVisible();
	await keineA11yFehler(page);
	// 1×1-PNG; im Gerät nicht als Foto aufnehmbar, nur wählbar
	const png = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
		'base64'
	);
	await expect(page.getByRole('button', { name: /aufnehmen/ })).toHaveCount(0);
	await page.locator('input[name="logo"]').setInputFiles({
		name: 'logo.png',
		mimeType: 'image/png',
		buffer: png
	});
	await page.getByRole('button', { name: 'Hochladen' }).click();
	await expect(page.getByText('Wird aufbereitet')).toBeVisible();
	await expect(page.getByText('Hochgeladen.')).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	// entfernen nur nach Rückfrage
	await page.getByRole('button', { name: 'Logo entfernen' }).click();
	const dialog = page.getByRole('dialog', { name: 'Logo entfernen?' });
	await dialog.getByRole('button', { name: 'Entfernen' }).click();
	await expect(page.getByText('Logo entfernt.')).toBeVisible();
	await expect(page.getByText('Bildmarke (kein eigenes Logo)')).toBeVisible();
});

test('Logo: nur System-Admins, nur Bilder; Auslieferung nur angemeldet und nur das aktuelle', async ({
	request
}) => {
	const post = (wer: 'eva' | 'ada', name: string, mimeType: string, buffer: Buffer) =>
		request.post(`${BASE.origin}/verwaltung/darstellung?/logo`, {
			headers: { cookie: `__Host-bestand-sitzung=${token(wer)}`, origin: BASE.origin },
			multipart: { logo: { name, mimeType, buffer } },
			maxRedirects: 0
		});
	const svg = Buffer.from(
		'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
	);
	expect((await post('eva', 'x.svg', 'image/svg+xml', svg)).status()).toBe(403);
	const r = await post('ada', 'x.png', 'image/png', svg);
	expect(r.status()).toBe(400);
	expect(await r.text()).toContain('kein SVG');
	// zu groß: abgelehnt, ohne den Inhalt zu lesen
	const gross = await post('ada', 'x.png', 'image/png', Buffer.alloc(3 * 1024 * 1024, 1));
	expect(gross.status()).toBe(413);
	// Entfernen: nur System-Admins, nur mit eigener Herkunft
	const entfernen = (wer: 'eva' | 'ada', origin: string) =>
		request.post(`${BASE.origin}/verwaltung/darstellung?/logo_entfernen`, {
			headers: { cookie: `__Host-bestand-sitzung=${token(wer)}`, origin },
			form: {},
			maxRedirects: 0
		});
	expect((await entfernen('eva', BASE.origin)).status()).toBe(403);
	expect((await entfernen('ada', 'https://angreifer.example.com')).status()).toBe(403);
	const sha = 'a'.repeat(64);
	const fremd = await request.get(`${BASE.origin}/marke/${sha}`, {
		headers: { cookie: `__Host-bestand-sitzung=${token('ada')}` },
		maxRedirects: 0
	});
	expect(fremd.status()).toBe(404);
	const ohne = await request.get(`${BASE.origin}/marke/${sha}`, { maxRedirects: 0 });
	expect([302, 303, 401]).toContain(ohne.status());
	const pfad = await request.get(`${BASE.origin}/marke/..%2f..%2fetc%2fpasswd`, {
		headers: { cookie: `__Host-bestand-sitzung=${token('ada')}` },
		maxRedirects: 0
	});
	expect(pfad.status()).toBe(404);
});
