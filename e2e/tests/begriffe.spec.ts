import { expect, test, type Page } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const B = '/bereich/bereich-b';

async function begriffSetzen(page: Page, name: string, genus: string, ein: string, mehr: string) {
	await page.locator(`#${name}-genus`).selectOption(genus);
	await page.locator(`#${name}-ein`).fill(ein);
	await page.locator(`#${name}-mehr`).fill(mehr);
}

test.describe('Begriffe', () => {
	test('Bereichsverwaltung benennt Teile, Träger und Änderungsscheine um', async ({ page }) => {
		await anmelden(page, 'max');
		await page.goto(`${B}/einstellungen/bezeichnungen`);
		await keineA11yFehler(page);
		await nichtZuBreit(page);
		await begriffSetzen(page, 'teil', 'n', 'Stück', 'Stücke');
		await begriffSetzen(page, 'traeger', 'f', 'Kiste', 'Kisten');
		await begriffSetzen(page, 'aenderung', 'f', 'Reparatur', 'Reparaturen');
		await begriffSetzen(page, 'gruppe', 'f', 'Baugruppe', 'Baugruppen');
		await page.getByRole('button', { name: 'Begriffe speichern' }).click();
		await expect(page.getByRole('status')).toContainText('Gespeichert');

		await page.goto(`${B}/teile`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stücke');
		await page.goto(`${B}/traeger`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kisten');
		await page.goto(`${B}/aenderungen`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reparaturen');
		await page.goto(`${B}/zusammenstellungen`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Baugruppen');
		await keineA11yFehler(page);

		// zurück auf die Standardbegriffe für die übrigen Tests
		await page.goto(`${B}/einstellungen/bezeichnungen`);
		await begriffSetzen(page, 'teil', 'n', 'Teil', 'Teile');
		await begriffSetzen(page, 'traeger', 'm', 'Träger', 'Träger');
		await begriffSetzen(page, 'aenderung', 'm', 'Änderungsschein', 'Änderungsscheine');
		await begriffSetzen(page, 'gruppe', 'f', 'Zusammenstellung', 'Zusammenstellungen');
		await page.getByRole('button', { name: 'Begriffe speichern' }).click();
		await expect(page.getByRole('status')).toContainText('Gespeichert');
	});

	test('ungültiger Begriff wird mit Meldung abgewiesen', async ({ page }) => {
		await anmelden(page, 'max');
		await page.goto(`${B}/einstellungen/bezeichnungen`);
		await page.locator('#teil-ein').fill('x');
		await page.locator('#teil-ein').evaluate((el) => el.removeAttribute('minlength'));
		await page.getByRole('button', { name: 'Begriffe speichern' }).click();
		await expect(page.getByText('Bitte Einzahl und Mehrzahl')).toBeVisible();
		await page.goto(`${B}/teile`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Teile');
	});

	test('System-Admin benennt Projekte für alle Bereiche um', async ({ page }) => {
		await anmelden(page, 'ada');
		// alte Adresse führt zu „Projekte und Terminplan“ (seit 0.63.0)
		await page.goto('/verwaltung/begriffe');
		await expect(page).toHaveURL(/\/verwaltung\/terminplan$/);
		await keineA11yFehler(page);
		await nichtZuBreit(page);
		const begriff = page.getByRole('region', { name: 'Begriff' });
		await begriffSetzen(page, 'projekt', 'f', 'Produktion', 'Produktionen');
		await begriff.getByRole('button', { name: 'Speichern' }).click();
		await expect(page.getByText('Begriff gespeichert.').first()).toBeVisible();
		await anmelden(page, 'max');
		await page.goto('/projekte');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Produktionen');

		await anmelden(page, 'ada');
		await page.goto('/verwaltung/terminplan');
		await begriffSetzen(page, 'projekt', 'n', 'Projekt', 'Projekte');
		await page
			.getByRole('region', { name: 'Begriff' })
			.getByRole('button', { name: 'Speichern' })
			.click();
		await expect(page.getByText('Begriff gespeichert.').first()).toBeVisible();
	});

	test('Projektbegriff: ohne System-Admin 403, Bereichsbegriffe: ohne Verwaltung 403', async ({
		request
	}) => {
		const als = (wer: 'max' | 'ina') => ({
			cookie: `__Host-bestand-sitzung=${token(wer)}`,
			origin: BASE.origin
		});
		const g = await request.get(`${BASE.origin}/verwaltung/begriffe`, {
			headers: als('max'),
			maxRedirects: 0
		});
		expect(g.status()).toBe(403);
		const p = await request.post(`${BASE.origin}/verwaltung/terminplan?/projekt`, {
			headers: als('max'),
			form: { 'projekt-ein': 'Ding', 'projekt-mehr': 'Dinge', 'projekt-genus': 'n' },
			maxRedirects: 0
		});
		expect(p.status()).toBe(403);
		const b = await request.post(
			`${BASE.origin}/bereich/bereich-a/einstellungen/bezeichnungen?/begriffe`,
			{
				headers: als('ina'),
				form: { 'teil-ein': 'Ding', 'teil-mehr': 'Dinge', 'teil-genus': 'n' },
				maxRedirects: 0
			}
		);
		expect(b.status()).toBe(403);
	});
});
