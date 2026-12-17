import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler } from './helpers';

test('Führung beim ersten Anmelden: Schritte mit Ziel, danach nicht wieder; neu starten über das Menü', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc' && info.project.name !== 'handy', 'merkt sich das Konto');
	await anmelden(page, 'ole');
	await page.goto('/bereich/bereich-a/teile');
	const dialog = page.getByRole('dialog', { name: 'Willkommen bei Bestand' });
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Weiter' })).toBeFocused();
	await keineA11yFehler(page);

	const schritt = page.locator('dialog.fuehrung .schritt');
	const gesamt = Number((await schritt.textContent())!.match(/von (\d+)/)![1]);
	expect(gesamt).toBeGreaterThanOrEqual(6);
	for (let i = 2; i <= gesamt; i++) {
		await page.locator('dialog.fuehrung').getByRole('button', { name: 'Weiter' }).click();
		await expect(schritt).toHaveText(`Schritt ${i} von ${gesamt}`);
		// jede Station nach der ersten hebt ein sichtbares Element hervor
		const ring = await page.locator('.ring').boundingBox();
		expect(ring, `Schritt ${i}`).not.toBeNull();
	}
	await expect(page.locator('dialog.fuehrung h2')).toHaveText('Hilfe und Einstellungen');
	await page.locator('dialog.fuehrung').getByRole('button', { name: 'Fertig' }).click();
	await expect(page.locator('dialog.fuehrung')).not.toBeVisible();

	// gemerkt: kommt nicht wieder
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await expect(page.locator('dialog.fuehrung')).not.toBeVisible();

	// neu starten, Esc beendet
	await page.locator('summary', { hasText: 'Konto' }).click();
	await page.getByRole('button', { name: 'Führung starten' }).click();
	await expect(dialog).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).not.toBeVisible();
});

test('Wer die Führung gesehen hat, bekommt sie nicht', async ({ page }) => {
	await anmelden(page, 'max');
	await page.goto('/bereich/bereich-a/teile');
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await expect(page.locator('dialog.fuehrung')).not.toBeVisible();
});
