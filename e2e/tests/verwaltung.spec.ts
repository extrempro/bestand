import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

test('Bereich anlegen und Profile wählen', async ({ page }, info) => {
	const n = `${info.project.name}-${info.retry}`;
	await anmelden(page, 'ada');

	await page.goto('/verwaltung/bereiche');
	await page.locator('#name').fill(`Bereich ${n}`);
	await page.getByLabel('Kurzname für Adressen').fill('Ungültig!');
	await page.getByRole('button', { name: 'Anlegen', exact: true }).click();
	await expect(page.getByText('Nur a–z, 0–9 und Bindestrich')).toBeVisible();
	await page.getByLabel('Kurzname für Adressen').fill(`bereich-${n}`);
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByRole('status')).toContainText(`Bereich „Bereich ${n}“ angelegt.`);
	const eintrag = page.locator('details.eintrag', { hasText: `bereich-${n}` });
	await expect(eintrag).toContainText('ohne Profil');
	await eintrag.locator('summary').click();
	await eintrag.getByRole('checkbox', { name: 'Textil' }).check();
	await eintrag.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('status')).toContainText('Bereich gespeichert.');
	await expect(page.locator('details.eintrag', { hasText: `bereich-${n}` })).toContainText(
		'Textil'
	);

	await page.goto('/verwaltung/protokoll');
	await expect(page.getByRole('cell', { name: 'area.created' }).first()).toBeVisible();
});

test('Umstieg von Gruppen: Vorschau, Zuordnungen, Rückfragen (0.61.0)', async ({ page }) => {
	await anmelden(page, 'ada');
	await page.goto('/verwaltung');
	await page.getByRole('link', { name: /Umstieg von Gruppen/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Umstieg von Gruppen' })).toBeVisible();
	const vorschau = page.getByRole('region', { name: 'Was übernommen wird' });
	await expect(vorschau.getByRole('row', { name: /Bereich A Nur lesen/ })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Zuordnungen' })).toBeVisible();
	// keine neuen Zuordnungen mehr
	await expect(page.getByLabel('Gruppe (Objekt-ID aus Entra)')).toHaveCount(0);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: 'Rollen übernehmen …' }).click();
	const dialog = page.getByRole('dialog', { name: 'Rollen übernehmen?' });
	await expect(dialog).toContainText('nicht rückgängig');
	await keineA11yFehler(page);
	await dialog.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(dialog).toBeHidden();
	await page.getByRole('button', { name: 'Entfernen' }).first().click();
	const weg = page.getByRole('dialog', { name: 'Zuordnung entfernen?' });
	await expect(weg).toBeVisible();
	await weg.getByRole('button', { name: 'Abbrechen' }).click();
});
