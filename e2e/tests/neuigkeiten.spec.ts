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
