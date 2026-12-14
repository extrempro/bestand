import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

test('Bereich anlegen, Rolle zuordnen und mit Rückfrage entfernen', async ({ page }, info) => {
	const n = `${info.project.name}-${info.retry}`;
	const gruppe = `00000000-0000-4000-8000-${String(1000 + info.project.name.length * 10 + info.retry).padStart(12, '0')}`;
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

	await page.goto('/verwaltung/rollen');
	await page.getByLabel('Bereich', { exact: true }).selectOption({ label: `Bereich ${n}` });
	await page.getByLabel('Rolle').selectOption({ label: 'Transport' });
	await page.getByLabel('Gruppe (Objekt-ID aus Entra)').fill(gruppe);
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByRole('status')).toContainText('Zuordnung angelegt.');
	const zeile = page.getByRole('row', { name: new RegExp(gruppe) });
	await expect(zeile).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);

	await zeile.getByRole('button', { name: 'Entfernen' }).click();
	const dialog = page.getByRole('dialog', { name: 'Zuordnung entfernen?' });
	await expect(dialog).toBeVisible();
	await keineA11yFehler(page);
	await dialog.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(zeile).toBeVisible();
	await zeile.getByRole('button', { name: 'Entfernen' }).click();
	await dialog.getByRole('button', { name: 'Entfernen' }).click();
	await expect(page.getByRole('status')).toContainText('Die Rolle endet sofort.');
	await expect(page.getByRole('row', { name: new RegExp(gruppe) })).toHaveCount(0);

	await page.goto('/verwaltung/protokoll');
	await expect(page.getByRole('cell', { name: 'role_mapping.deleted' }).first()).toBeVisible();
});
