import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

const kapitel = (page: import('@playwright/test').Page, titel: string) =>
	page.getByRole('heading', { level: 3, name: titel });

test('Handbuch zeigt die Kapitel der eigenen Rollen; Suche und alle Kapitel', async ({ page }) => {
	await anmelden(page, 'ina');
	await page.goto('/bereich/bereich-a/teile');
	await page.locator('summary', { hasText: 'Konto' }).click();
	await page.locator('.konto').getByRole('link', { name: 'Handbuch' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Handbuch' })).toBeVisible();
	await expect(page).toHaveURL(/bereich=bereich-a/);
	await expect(kapitel(page, 'Teile finden und filtern')).toBeVisible();
	// Nur lesen: kein Kapitel nur für Bearbeiten oder Admins
	await expect(kapitel(page, 'Ein Teil erfassen')).toHaveCount(0);
	await expect(kapitel(page, 'Bereiche, Rollen und Begriffe verwalten')).toHaveCount(0);
	await keineA11yFehler(page);
	await nichtZuBreit(page);

	await page.getByLabel('Alle Kapitel zeigen').check();
	await expect(kapitel(page, 'Ein Teil erfassen')).toBeVisible();

	await page.getByLabel('Im Handbuch suchen').fill('Mindestbestand');
	await expect(kapitel(page, 'Mengenartikel und Mindestbestand')).toBeVisible();
	await expect(kapitel(page, 'Ein Teil erfassen')).toHaveCount(0);
	await page.getByLabel('Im Handbuch suchen').fill('xyzxyz');
	await expect(page.getByText('Kein Kapitel passt zu „xyzxyz“.')).toBeVisible();
});

test('Handbuch: Bereichsverwaltung und System-Admins sehen ihre Kapitel', async ({ page }) => {
	await anmelden(page, 'eva');
	await page.goto('/handbuch?bereich=bereich-a');
	await expect(kapitel(page, 'Das Lager einrichten')).toBeVisible();
	await expect(kapitel(page, 'Einstellungen des Bereichs')).toBeVisible();
	await anmelden(page, 'ada');
	await page.goto('/handbuch');
	await expect(kapitel(page, 'Bereiche, Rollen und Begriffe verwalten')).toBeVisible();
	await expect(kapitel(page, 'Protokoll und Rückmeldungen')).toBeVisible();
	await keineA11yFehler(page);
});

test('„i“ führt ins passende Kapitel, in einem neuen Tab', async ({ page }) => {
	await anmelden(page, 'eva');
	await page.goto('/bereich/bereich-a/lager/einrichten');
	await page.getByRole('button', { name: 'Erklärung zu Fassung je Fach' }).click();
	const link = page.getByRole('link', { name: /Mehr im Handbuch/ });
	await expect(link).toHaveAttribute('href', '/handbuch?bereich=bereich-a#lager-einrichten');
	await expect(link).toHaveAttribute('target', '_blank');
	const [neu] = await Promise.all([page.context().waitForEvent('page'), link.click()]);
	await neu.waitForLoadState();
	await expect(
		neu.getByRole('heading', { level: 3, name: 'Das Lager einrichten' })
	).toBeInViewport();
});
