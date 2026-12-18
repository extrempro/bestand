import { expect, test, type Page } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

const NEU = '/bereich/bereich-a/transporte/neu';

const weg = (page: Page) => page.getByRole('link', { name: 'Startseite' }).click();
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Seite verlassen?' });
/** Erst bedienen, wenn die Seite interaktiv ist (sonst kein Verlassen-Schutz) */
const bereit = (page: Page) => expect(page.locator('html')).toHaveAttribute('data-bereit');

test.describe('Verlassen-Schutz', () => {
	test.beforeEach(async ({ page }) => {
		await anmelden(page, 'max');
		await page.goto(NEU);
		await expect(page.getByRole('heading', { level: 1, name: 'Transport anfragen' })).toBeVisible();
		await bereit(page);
	});

	test('ohne Änderung und nach dem Zurücknehmen keine Abfrage', async ({ page }) => {
		await page.getByLabel('Bemerkung (optional)').click();
		await weg(page);
		await expect(page).toHaveURL(/\/$/);
		await page.goto(NEU);
		await bereit(page);
		await page.getByLabel('Bemerkung (optional)').fill('WG-0001');
		await page.getByLabel('Bemerkung (optional)').fill('');
		await weg(page);
		await expect(page).toHaveURL(/\/$/);
	});

	test('Änderung: Rückfrage mit „Bleiben“ vorausgewählt; Bleiben, Escape, Verlassen', async ({
		page
	}) => {
		await page.getByLabel('Bemerkung (optional)').fill('WG-0001');
		await weg(page);
		await expect(dialog(page)).toBeVisible();
		await expect(page.getByRole('button', { name: 'Bleiben' })).toBeFocused();
		await keineA11yFehler(page);
		await nichtZuBreit(page);
		await page.getByRole('button', { name: 'Bleiben' }).click();
		await expect(dialog(page)).toBeHidden();
		await expect(page).toHaveURL(new RegExp(`${NEU}$`));
		await expect(page.getByLabel('Bemerkung (optional)')).toHaveValue('WG-0001');
		await weg(page);
		await expect(dialog(page)).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(dialog(page)).toBeHidden();
		await expect(page.getByLabel('Bemerkung (optional)')).toHaveValue('WG-0001');
		// Zurück im Browser fragt ebenso (innerhalb der App)
		await page.getByRole('link', { name: 'Transporte', exact: true }).first().click();
		await page.getByRole('button', { name: 'Verlassen' }).click();
		await page.getByRole('link', { name: 'Transport anfragen' }).first().click();
		await page.getByLabel('Bemerkung (optional)').fill('WG-0001');
		await page.goBack();
		await expect(dialog(page)).toBeVisible();
		await page.getByRole('button', { name: 'Bleiben' }).click();
		await weg(page);
		await page.getByRole('button', { name: 'Verlassen' }).click();
		await expect(page).toHaveURL(/\/$/);
		await expect(dialog(page)).toBeHidden();
	});

	test('Speichern mit Fehler: weiter geschützt', async ({ page }) => {
		const kennung = page.getByLabel('Kennung scannen oder eintippen');
		await kennung.fill('WG-0001');
		await kennung.press('Enter');
		await page.getByLabel('Ort', { exact: true }).selectOption({ label: 'Bereitstellung' });
		// Zeitraum über 31 Tage: der Server lehnt ab
		await page.getByLabel('Zeitraum').check();
		await page.getByLabel('von Datum').fill('2030-01-07');
		await page.getByLabel('von Uhrzeit').fill('09:00');
		await page.getByLabel('bis Datum').fill('2030-03-07');
		await page.getByLabel('bis Uhrzeit').fill('09:00');
		await page.getByRole('button', { name: 'Anfragen' }).click();
		await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible();
		// Meldung unten im Fenster, Fokus auf dem ersten markierten Feld
		const meldung = page.getByRole('alert').filter({
			hasText: 'Nicht gespeichert – prüfe die markierten Felder.'
		});
		await expect(meldung).toBeVisible();
		await expect(page.locator('main [aria-invalid="true"]').first()).toBeFocused();
		await keineA11yFehler(page);
		await nichtZuBreit(page);
		await meldung.getByRole('button', { name: 'Schließen' }).click();
		await expect(meldung).toBeHidden();
		// erneut ablehnen, dann korrigieren: Meldung weicht, Markierung am Feld bleibt
		await page.getByRole('button', { name: 'Anfragen' }).click();
		await expect(meldung).toBeVisible();
		await page.getByLabel('Bemerkung (optional)').fill('x');
		await expect(meldung).toBeHidden();
		await expect(page.locator('main [aria-invalid="true"]').first()).toBeVisible();
		await weg(page);
		await expect(dialog(page)).toBeVisible();
		await page.getByRole('button', { name: 'Bleiben' }).click();
		await expect(page).toHaveURL(new RegExp(`${NEU}`));
	});

	test('Neuladen: Abfrage des Browsers', async ({ page }) => {
		await page.getByLabel('Bemerkung (optional)').fill('WG-0001');
		const art = new Promise<string>((ok) =>
			page.once('dialog', (d) => {
				ok(d.type());
				void d.dismiss();
			})
		);
		void page.reload().catch(() => undefined);
		expect(await art).toBe('beforeunload');
		await expect(page.getByLabel('Bemerkung (optional)')).toHaveValue('WG-0001');
	});
});
