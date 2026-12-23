import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const A = '/bereich/bereich-a';
/** je Geräteprofil eigene Teile: eines gehört höchstens zu einer Zusammenstellung */
const TEILE: Record<string, string[]> = {
	pc: ['TL-0002', 'TL-0003', 'TL-0004'],
	tablet: ['TL-0005', 'TL-0006', 'TL-0007'],
	handy: ['TL-0008', 'TL-0009', 'TL-0011'],
	handscanner: ['TL-0012', 'TL-0013', 'TL-0014']
};

test('Zusammenstellung: anlegen, ordnen, Hinweis beim Transport, auflösen', async ({
	page
}, info) => {
	const [eins, zwei, drei] = TEILE[info.project.name];
	const name = `Set ${info.project.name}`;
	await anmelden(page, 'max');
	await page.goto(`${A}/teile`);
	await page.getByRole('link', { name: 'Zusammenstellungen' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Zusammenstellungen' })).toBeVisible();
	await page.getByText('Neue Zusammenstellung').click();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.getByLabel('Name').fill(name);
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
	const adresse = page.url();

	const feld = page.getByLabel('Kennung scannen oder eintippen');
	await feld.fill(`${eins}, GIBTESNICHT`);
	await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
	await expect(page.getByText('Nicht gefunden: GIBTESNICHT')).toBeVisible();
	await feld.fill([eins, zwei, drei].join(', '));
	await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
	const zeilen = page.locator('main ol.mitglieder > li');
	await expect(zeilen).toHaveCount(3);
	await expect(zeilen.first()).toContainText('1/3');
	await page.getByRole('button', { name: `${drei} nach oben` }).click();
	await expect(zeilen.nth(1)).toContainText(drei);
	await keineA11yFehler(page);
	await nichtZuBreit(page);

	// Nummer auf der Detailseite, mit Link zurück
	await zeilen.first().getByRole('link').click();
	await page.getByRole('link', { name: `1/3 · ${name}` }).click();
	await expect(page).toHaveURL(adresse);

	// Unvollständige Anfrage: Hinweis, „Fehlende hinzufügen“, dann weg
	await page.goto(`${A}/transporte/neu?k=${eins}`);
	const hinweis = page.getByText(`„${name}“ ist nicht vollständig:`);
	await expect(hinweis).toBeVisible();
	await expect(page.locator('.unvollstaendig')).toContainText('1 von 3 dabei');
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.getByRole('button', { name: `Fehlende hinzufügen: ${name}` }).click();
	await expect(page.getByRole('list', { name: 'Gewählt' }).getByRole('listitem')).toHaveCount(3);
	await expect(hinweis).toHaveCount(0);

	// Alle auf einmal anfragen
	await page.goto(adresse);
	await page.getByRole('button', { name: 'Transport für alle anfragen' }).click();
	await expect(page.getByRole('list', { name: 'Gewählt' }).getByRole('listitem')).toHaveCount(3);

	await page.goto(adresse);
	await page.getByRole('button', { name: `Entfernen: ${drei}` }).click();
	await expect(zeilen).toHaveCount(2);
	await page.getByText('Umbenennen oder auflösen').click();
	await page.getByRole('button', { name: 'Auflösen' }).click();
	await keineA11yFehler(page);
	await page.getByRole('dialog').getByRole('button', { name: 'Auflösen' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Zusammenstellungen' })).toBeVisible();
	expect((await page.goto(adresse))!.status()).toBe(404);
});

test('Zusammenstellungen: Rechte und Bereichstrennung', async ({ page, request }, info) => {
	const kopf = (wer: Parameters<typeof token>[0]) => ({
		cookie: `__Host-bestand-sitzung=${token(wer)}`,
		origin: BASE.origin,
		'content-type': 'application/x-www-form-urlencoded'
	});
	const post = (wer: Parameters<typeof token>[0], pfad: string, data = '') =>
		request.post(pfad, { headers: kopf(wer), data, maxRedirects: 0 });
	const name = `Rechte ${info.project.name}`;
	await anmelden(page, 'max');
	await page.goto(`${A}/zusammenstellungen`);
	await page.getByText('Neue Zusammenstellung').click();
	await page.getByLabel('Name').fill(name);
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
	const pfad = new URL(page.url()).pathname;

	// Nur lesen: ansehen ja, ändern nein
	expect((await request.get(pfad, { headers: kopf('ina') })).status()).toBe(200);
	for (const aktion of ['hinzufuegen', 'entfernen', 'schieben', 'umbenennen', 'aufloesen'])
		for (const wer of ['ina', 'tom', 'gina'] as const)
			expect((await post(wer, `${pfad}?/${aktion}`)).status(), `${wer} ${aktion}`).toBe(403);
	expect((await post('ina', `${A}/zusammenstellungen?/anlegen`, 'name=X')).status()).toBe(403);
	// Gast: gar nicht
	for (const p of [pfad, `${A}/zusammenstellungen`])
		expect((await request.get(p, { headers: kopf('gina') })).status()).toBe(403);
	// anderer Bereich, unbekannte und ungültige Kennung: 404
	const fremd = pfad.replace('bereich-a', 'bereich-b');
	expect((await request.get(fremd, { headers: kopf('max') })).status()).toBe(404);
	expect((await post('max', `${fremd}?/aufloesen`)).status()).toBe(404);
	expect((await request.get(`${A}/zusammenstellungen/x`, { headers: kopf('max') })).status()).toBe(
		404
	);
	expect((await post('max', `${pfad}?/aufloesen`)).status()).toBeLessThan(400);
});
