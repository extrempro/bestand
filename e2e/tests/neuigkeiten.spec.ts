import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler } from './helpers';

test('Neuigkeiten: „neu“ bis zum Ansehen, dann weg', async ({ page }) => {
	await anmelden(page, 'ina');
	// Seite ohne Bedienelemente unter dem Menü (axe wertet sonst verdeckte Ziele als zu eng)
	await page.goto('/benachrichtigungen');
	const konto = page.locator('summary', { hasText: 'Konto' });
	await expect(konto).toContainText('neue Neuigkeiten');
	await konto.click();
	const link = page.getByRole('link', { name: /Neuigkeiten/ });
	await expect(link).toContainText('neu');
	await keineA11yFehler(page);
	await link.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Neuigkeiten' })).toBeVisible();
	// Menü schließt beim Seitenwechsel; die Markierung ist weg
	await expect(page.locator('details.konto')).not.toHaveAttribute('open');
	await expect(konto).not.toContainText('neue Neuigkeiten');
	await konto.click();
	await expect(page.getByRole('link', { name: 'Neuigkeiten', exact: true })).toBeVisible();
	await page.reload();
	await expect(konto).not.toContainText('neue Neuigkeiten');
});

test('Neuigkeiten: zuerst fünf Versionen, „Ältere anzeigen“ lädt zehn nach (0.59.2)', async ({
	page
}) => {
	await anmelden(page, 'ina');
	await page.goto('/neuigkeiten');
	const versionen = page.locator('section.version');
	await expect(versionen).toHaveCount(5);
	const mehr = page.getByRole('link', { name: /^Ältere anzeigen \(\d+ weitere\)$/ });
	const gesamt = 5 + Number((await mehr.textContent())!.match(/\((\d+) weitere\)/)![1]);
	await keineA11yFehler(page);
	await mehr.click();
	await expect(page).toHaveURL(/\/neuigkeiten\?anzahl=15$/);
	await expect(versionen).toHaveCount(Math.min(15, gesamt));
	// Fokus auf der ersten neuen Version
	await expect(page.locator('section.version').nth(5).locator('h2')).toBeFocused();
	// alles bis zum Ende; dann kein Knopf mehr
	await page.goto(`/neuigkeiten?anzahl=${gesamt + 5}`);
	await expect(versionen).toHaveCount(gesamt);
	await expect(page.getByRole('link', { name: /Ältere anzeigen/ })).toHaveCount(0);
	// Unsinn in der Adresse: Anfang
	await page.goto('/neuigkeiten?anzahl=-3x');
	await expect(versionen).toHaveCount(5);
});
