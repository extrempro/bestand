import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

const eintrag = (page: import('@playwright/test').Page, titel: string) =>
	page.getByRole('main').getByRole('link', { name: titel, exact: true });

test('Handbuch: Startseite mit „Für dich wichtig“, Suche und alle Kapitel', async ({ page }) => {
	await anmelden(page, 'ina');
	await page.goto('/bereich/bereich-a/teile');
	await page.locator('summary', { hasText: 'Konto' }).click();
	await page.locator('.konto').getByRole('link', { name: 'Handbuch' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Handbuch' })).toBeVisible();
	await expect(page).toHaveURL(/bereich=bereich-a/);
	const wichtig = page.getByRole('region', { name: 'Für dich wichtig' });
	await expect(wichtig.getByRole('link', { name: /Teile finden und filtern/ })).toBeVisible();
	await expect(eintrag(page, 'Teile finden und filtern')).toBeVisible();
	// Nur lesen: kein Kapitel nur für Bearbeiten oder Admins; die Startseite zeigt nur Titel
	await expect(eintrag(page, 'Ein Teil erfassen')).toHaveCount(0);
	await expect(eintrag(page, 'Bereiche, Rollen und Darstellung verwalten')).toHaveCount(0);
	await expect(page.getByRole('heading', { name: "So geht's" })).toHaveCount(0);
	await keineA11yFehler(page);
	await nichtZuBreit(page);

	await page.getByLabel('Alle Kapitel zeigen').check();
	await expect(eintrag(page, 'Ein Teil erfassen')).toBeVisible();

	await page.getByLabel('Im Handbuch suchen').fill('Mindestbestand');
	await expect(eintrag(page, 'Mengenartikel und Mindestbestand')).toBeVisible();
	await expect(eintrag(page, 'Ein Teil erfassen')).toHaveCount(0);
	await expect(wichtig).toHaveCount(0);
	await page.getByLabel('Im Handbuch suchen').fill('xyzxyz');
	await expect(page.getByText('Kein Kapitel passt zu „xyzxyz“.')).toBeVisible();
});

test('Handbuch: Kapitel auf eigener Seite, blättern, Kapitel anderer Rollen, alte Links', async ({
	page
}) => {
	await anmelden(page, 'ina');
	await page.goto('/handbuch?bereich=bereich-a');
	await eintrag(page, 'Teile finden und filtern').click();
	await expect(page).toHaveURL('/handbuch/teile-finden?bereich=bereich-a');
	await expect(
		page.getByRole('heading', { level: 1, name: 'Teile finden und filtern' })
	).toBeVisible();
	await expect(page.getByRole('heading', { level: 2, name: "So geht's" })).toBeVisible();
	await expect(page).toHaveTitle(/^Teile finden und filtern · Handbuch · /);
	// fetter Anfang und Rest mit Leerzeichen dazwischen
	await expect(page.getByText('Die Adresse enthält die Filter. Du kannst')).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	const weiter = page.getByRole('navigation', { name: 'Weitere Kapitel' });
	await weiter.locator('a[rel=next]').click();
	await expect(page).toHaveURL(/\/handbuch\/teil-detail\?bereich=bereich-a$/);
	await page.locator('.pfad').getByRole('link', { name: 'Handbuch' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Handbuch' })).toBeVisible();

	// Kapitel einer anderen Rolle ist lesbar, mit Hinweis
	await page.goto('/handbuch/teil-erfassen?bereich=bereich-a');
	await expect(page.getByRole('note')).toContainText('Bearbeiten');
	// frühere Kennungen und Sprungmarken führen zum heutigen Kapitel
	await page.goto('/handbuch/darstellung?bereich=bereich-a');
	await expect(page).toHaveURL('/handbuch/konto?bereich=bereich-a');
	await page.goto('/handbuch?bereich=bereich-a#merklisten');
	await expect(page).toHaveURL('/handbuch/merklisten?bereich=bereich-a');
	expect((await page.goto('/handbuch/gibt-es-nicht'))!.status()).toBe(404);
});

test('Handbuch: Bereichsverwaltung und System-Admins sehen ihre Kapitel', async ({ page }) => {
	await anmelden(page, 'eva');
	await page.goto('/handbuch?bereich=bereich-a');
	await expect(eintrag(page, 'Lager und Träger einrichten')).toBeVisible();
	await expect(eintrag(page, 'Einstellungen des Bereichs')).toBeVisible();
	await anmelden(page, 'ada');
	await page.goto('/handbuch');
	await expect(
		page
			.getByRole('region', { name: 'Für dich wichtig' })
			.getByRole('link', { name: /Bereiche, Rollen und Darstellung verwalten/ })
	).toBeVisible();
	await expect(eintrag(page, 'Protokoll und Rückmeldungen')).toBeVisible();
	await keineA11yFehler(page);
});

test('„i“ führt ins passende Kapitel, in einem neuen Tab', async ({ page }) => {
	await anmelden(page, 'eva');
	await page.goto('/bereich/bereich-a/lager/einrichten');
	await page.getByRole('button', { name: 'Erklärung zu Fassung je Fach' }).click();
	const link = page.getByRole('link', { name: /Mehr im Handbuch/ });
	await expect(link).toHaveAttribute('href', '/handbuch/lager-einrichten?bereich=bereich-a');
	await expect(link).toHaveAttribute('target', '_blank');
	const [neu] = await Promise.all([page.context().waitForEvent('page'), link.click()]);
	await neu.waitForLoadState();
	await expect(
		neu.getByRole('heading', { level: 1, name: 'Lager und Träger einrichten' })
	).toBeVisible();
});
