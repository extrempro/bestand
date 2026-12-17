import { expect, test } from '@playwright/test';
import { keineA11yFehler, notfallZugang, totp } from './helpers';

// Notfallzugang: jeder Code gilt nur einmal, darum nur in einem Geräteprofil
test('Notfallzugang: falscher Code abgelehnt, richtige Angaben melden an, Abmelden', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc', 'Codes gelten nur einmal');
	const z = notfallZugang();
	await page.goto('/anmelden/notfall?ziel=%2Fverwaltung');
	await page.getByLabel('Kennung').fill(z.kennung);
	await page.getByLabel('Passwort').fill(z.passwort);
	await page
		.getByLabel('Code aus der Authenticator-App')
		.fill(totp(z.schluessel) === '000000' ? '111111' : '000000');
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page.getByRole('alert')).toContainText('Kennung, Passwort oder Code stimmen nicht.');
	await keineA11yFehler(page);
	await expect(page.getByLabel('Kennung')).toHaveValue(z.kennung);

	await page.getByLabel('Passwort').fill(z.passwort);
	await page.getByLabel('Code aus der Authenticator-App').fill(totp(z.schluessel));
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page).toHaveURL(/\/verwaltung$/);
	await expect(page.getByRole('status').filter({ hasText: 'Notfallzugang' })).toBeVisible();

	await page.locator('summary').filter({ hasText: 'Konto' }).click();
	await page.getByRole('button', { name: 'Abmelden' }).click();
	await expect(page).toHaveURL(/\/anmelden$/);
	expect((await page.goto('/verwaltung'))!.url()).toContain('/anmelden');
});

test('Anmeldung mit Microsoft ohne Einrichtung: verständliche Meldung', async ({ page }) => {
	await page.goto('/anmelden/entra');
	await expect(page).toHaveURL(/fehler=not_configured/);
	await expect(page.getByRole('alert')).toContainText('noch nicht eingerichtet');
});
