import { expect, test, type Page } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const A = '/bereich/bereich-a';
const TEIL = '00000000-0000-4000-8000-000000000211';
const MENGE = '00000000-0000-4000-8000-000000000221';

async function merken(page: Page, liste: string) {
	const sel = page.getByLabel('Merkliste', { exact: true });
	if (await sel.count()) await sel.selectOption({ label: liste });
	await page.getByRole('button', { name: 'Merken' }).click();
}

test('Merkliste: anlegen, merken, teilen, Transport anfragen, Rechte, löschen', async ({
	page,
	browser,
	request
}, info) => {
	const name = `Probe ${info.project.name}`;
	await anmelden(page, 'ina');
	await page.goto(`${A}/merklisten`);
	await expect(page.getByRole('heading', { level: 1, name: 'Merklisten' })).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.getByText('Neue Liste').click();
	await page.getByLabel('Name').fill(name);
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
	const liste = page.url();
	await expect(page.getByText('Nur für dich sichtbar.')).toBeVisible();

	// Teil, Träger, Mengenartikel merken („Nur lesen“ darf merken)
	await page.goto(`${A}/teile/${TEIL}`);
	await merken(page, name);
	await expect(page.getByRole('status').filter({ hasText: `Gemerkt in „${name}“.` })).toBeVisible();
	await merken(page, name);
	await expect(
		page.getByRole('status').filter({ hasText: `Steht schon in „${name}“.` })
	).toBeVisible();
	await page.goto(`${A}/traeger`);
	await page
		.getByRole('link', { name: /WG-0001/ })
		.first()
		.click();
	await merken(page, name);
	await expect(page.getByRole('status').filter({ hasText: 'Gemerkt' })).toBeVisible();
	await page.goto(`${A}/mengen/${MENGE}`);
	await merken(page, name);
	await page.getByRole('status').getByRole('link', { name: 'Zur Liste' }).click();
	await expect(page.getByRole('cell', { name: 'TL-0001', exact: true }).first()).toBeVisible();
	await expect(page.getByRole('cell', { name: 'WG-0001', exact: true }).first()).toBeVisible();
	await expect(page.getByRole('cell', { name: 'TL-0100', exact: true }).first()).toBeVisible();
	await expect(page.getByRole('button', { name: 'Drucken' })).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	// mit Fotos ansehen und drucken, wieder zurück
	await page.getByRole('button', { name: 'Mit Fotos' }).click();
	await expect(page).toHaveURL(/fotos=1/);
	await expect(page.getByRole('cell', { name: 'TL-0001', exact: true }).first()).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.getByRole('button', { name: 'Ohne Fotos' }).click();
	await expect(page).not.toHaveURL(/fotos=1/);

	// Nicht geteilt: andere bekommen 404
	const max = await (await browser.newContext()).newPage();
	await anmelden(max, 'max');
	expect((await max.goto(liste))!.status()).toBe(404);

	// Teilen: andere sehen die Liste, ändern nichts
	await page.getByText('Liste ändern').click();
	await page.getByRole('button', { name: 'Mit allen im Bereich teilen' }).click();
	await expect(
		page.getByRole('status').filter({ hasText: 'Geteilt mit allen im Bereich.' })
	).toBeVisible();
	await max.goto(`${A}/merklisten`);
	await expect(
		max.getByRole('link', { name: new RegExp(`${name}.*von Ina Beispiel`) })
	).toBeVisible();
	await max.goto(liste);
	await expect(max.getByText('Geteilt von Ina Beispiel.')).toBeVisible();
	await expect(max.getByRole('button', { name: /entfernen/ })).toHaveCount(0);
	const post = (wer: 'max' | 'ina', aktion: string, data: string) =>
		request.post(`${liste}?/${aktion}`, {
			headers: {
				cookie: `__Host-bestand-sitzung=${token(wer)}`,
				origin: BASE.origin,
				'content-type': 'application/x-www-form-urlencoded'
			},
			data,
			maxRedirects: 0
		});
	expect((await post('max', 'loeschen', '')).status()).toBe(403);
	expect((await post('max', 'umbenennen', 'name=X')).status()).toBe(403);
	expect((await max.goto(liste.replace('bereich-a', 'bereich-b')))!.status()).toBe(404);
	// Transport anfragen übernimmt Träger und Teile (nicht Mengenartikel)
	await max.goto(liste);
	await max.getByRole('button', { name: 'Transport anfragen' }).click();
	const gewaehlt = max.getByRole('list', { name: 'Gewählt' });
	await expect(gewaehlt.getByRole('listitem')).toHaveCount(2);
	await expect(gewaehlt).toContainText('TL-0001');
	await expect(gewaehlt).toContainText('WG-0001');
	await max.close();

	// Eintrag entfernen, Liste löschen mit Rückfrage
	await page.goto(liste);
	await page.getByRole('button', { name: 'TL-0100 entfernen' }).click();
	await expect(page.getByRole('cell', { name: 'TL-0100', exact: true }).first()).toHaveCount(0);
	await page.getByText('Liste ändern').click();
	await page.getByRole('button', { name: 'Liste löschen' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Merklisten' })).toBeVisible();
	expect((await page.goto(liste))!.status()).toBe(404);
});
