import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit, notfallZugang, totp } from './helpers';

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

test('Anmeldeseite (0.56.0): Fläche mit Marke und Text, Karte, Notfallzugang; hell und dunkel', async ({
	page
}) => {
	const antwort = await page.goto('/anmelden');
	expect(antwort!.headers()['cache-control']).toContain('no-store');
	await expect(page.getByRole('heading', { level: 1, name: 'Anmelden' })).toBeVisible();
	const flaeche = page.getByRole('complementary', { name: 'Über Bestand' });
	await expect(flaeche.getByText('Bestand', { exact: true })).toBeVisible();
	await expect(flaeche.locator('.titel')).not.toBeEmpty();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.emulateMedia({ colorScheme: 'dark' });
	await keineA11yFehler(page);
	await page.emulateMedia({ colorScheme: 'light' });
	// ohne eigenes Logo gibt es keine Logo-Datei
	expect((await page.request.get('/anmelden/logo')).status()).toBe(404);
	await page.getByRole('link', { name: 'Notfallzugang' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Notfallzugang' })).toBeVisible();
	await expect(flaeche).toBeVisible();
	await keineA11yFehler(page);
	await page.getByRole('link', { name: /Zurück zur Anmeldung/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Anmelden' })).toBeVisible();
});

test.describe.serial('Anmeldeseite: Texte aus „Verwaltung › Darstellung“', () => {
	test.afterAll(async ({ browser }) => {
		const page = await browser.newPage();
		await anmelden(page, 'ada');
		await page.goto('/verwaltung/darstellung');
		await page.getByLabel('Überschrift').fill('');
		await page.getByLabel('Satz darunter').fill('');
		await page.getByLabel(/Mailadresse für Fragen/).fill('');
		await page.getByRole('button', { name: 'Speichern' }).last().click();
		await page.close();
	});

	test('System-Admin setzt Überschrift, Satz und Kontakt; Anmeldeseite zeigt sie', async ({
		page,
		browser
	}, info) => {
		test.skip(info.project.name !== 'pc', 'verändert die Anmeldeseite für alle');
		await anmelden(page, 'ada');
		await page.goto('/verwaltung/darstellung');
		const karte = page.getByRole('region', { name: 'Anmeldeseite' });
		await karte.getByLabel(/Mailadresse für Fragen/).fill('it@localhost');
		await karte.getByRole('button', { name: 'Speichern' }).click();
		await expect(karte.getByText('Bitte eine Mailadresse')).toBeVisible();
		await karte.getByLabel('Überschrift').fill('Willkommen im Test');
		await karte.getByLabel('Satz darunter').fill('Ein Satz für die Anmeldung.');
		await karte.getByLabel(/Mailadresse für Fragen/).fill('it@example.com');
		await karte.getByRole('button', { name: 'Speichern' }).click();
		await expect(karte.getByRole('status')).toContainText('Gespeichert');
		await keineA11yFehler(page);
		// ohne Anmeldung, neue Sitzung
		const gast = await browser.newPage();
		await gast.goto('/anmelden');
		await expect(gast.getByText('Willkommen im Test')).toBeVisible();
		await expect(gast.getByText('Ein Satz für die Anmeldung.')).toBeVisible();
		await expect(gast.getByRole('link', { name: 'it@example.com' })).toHaveAttribute(
			'href',
			'mailto:it@example.com'
		);
		await gast.close();
	});

	test('Nur System-Admins ändern die Texte', async ({ page }) => {
		await anmelden(page, 'eva');
		expect((await page.goto('/verwaltung/darstellung'))!.status()).toBe(403);
	});
});
