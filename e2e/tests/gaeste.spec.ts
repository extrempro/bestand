import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token, totp } from './helpers';

const A = '/bereich/bereich-a';
const EINLADUNG = 'e2e-einladung'.padEnd(43, '0');

test('Gast: liest, aber ohne Exporte und Merklisten (0.62.0)', async ({ page, request }) => {
	await anmelden(page, 'gina');
	await page.goto(`${A}/teile`);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Merklisten' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: /CSV|Export/ })).toHaveCount(0);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	const cookie = { cookie: `__Host-bestand-sitzung=${token('gina')}` };
	for (const pfad of [`${A}/merklisten`, `${A}/export/teile`, `${A}/einstellungen`]) {
		const r = await request.get(pfad, { headers: cookie, maxRedirects: 0 });
		expect(r.status(), pfad).toBe(403);
	}
	const r = await request.post(`${A}/merklisten?/anlegen`, {
		headers: {
			...cookie,
			origin: BASE.origin,
			'content-type': 'application/x-www-form-urlencoded'
		},
		data: 'name=Liste'
	});
	expect(r.status()).toBe(403);
});

test('Gast: nur Einzelteile, ohne Ort, Verlauf und Projekte (0.66.0)', async ({
	page,
	request
}) => {
	await anmelden(page, 'gina');
	await page.goto(`${A}/teile`);
	await page.waitForLoadState('networkidle');
	for (const name of ['Lager', 'Transporte', 'Mengenartikel'])
		await expect(page.getByRole('link', { name, exact: true })).toHaveCount(0);
	await expect(page.getByRole('columnheader', { name: 'Ort' })).toHaveCount(0);
	await expect(page.getByRole('option', { name: 'zuletzt geändert' })).toHaveCount(0);
	const erstes = page.locator('#inhalt a.ziel:visible, #inhalt a.karte-link:visible').first();
	await erstes.click();
	await expect(page.getByRole('heading', { level: 2, name: 'Verlauf' })).toHaveCount(0);
	await expect(page.getByRole('heading', { level: 2, name: 'Wo' })).toHaveCount(0);
	// Wert und Änderungsdatum nicht (0.66.2)
	await expect(page.getByText(/zuletzt geändert/)).toHaveCount(0);
	await expect(page.locator('dt', { hasText: /^Wert$/ })).toHaveCount(0);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	const cookie = { cookie: `__Host-bestand-sitzung=${token('gina')}` };
	for (const pfad of [
		`${A}/lager`,
		`${A}/traeger`,
		`${A}/mengen`,
		`${A}/transporte`,
		`${A}/aenderungen`,
		`${A}/auslastung`,
		'/projekte'
	]) {
		const r = await request.get(pfad, { headers: cookie, maxRedirects: 0 });
		expect(r.status(), pfad).toBe(403);
	}
});

test('Anmeldung: Link „Als Gast anmelden“, ungültiger Einladungslink', async ({ page }) => {
	await page.goto('/anmelden');
	await page.getByRole('link', { name: 'Als Gast anmelden' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Als Gast anmelden' })).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	const antwort = await page.goto(`/anmelden/gast/einrichten/${'x'.repeat(43)}`);
	expect(antwort!.headers()['referrer-policy']).toBe('no-referrer');
	await expect(page.getByText('Dieser Link gilt nicht (mehr).')).toBeVisible();
	await keineA11yFehler(page);
});

test('Passwort ändern: nur für Gäste', async ({ page, request }) => {
	await anmelden(page, 'gina');
	await page.goto('/zugang');
	await expect(page.getByRole('heading', { level: 1, name: 'Passwort ändern' })).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	const r = await request.get('/zugang', {
		headers: { cookie: `__Host-bestand-sitzung=${token('ina')}` },
		maxRedirects: 0
	});
	expect(r.status()).toBe(404);
});

test('Einladung einrichten und als Gast anmelden', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	await page.goto(`/anmelden/gast/einrichten/${EINLADUNG}`);
	await expect(
		page.getByRole('heading', { level: 1, name: 'Gastzugang einrichten' })
	).toBeVisible();
	await expect(page.getByRole('img', { name: 'QR-Code für die Authenticator-App' })).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	const schluessel = (await page.locator('.schluessel').textContent()) ?? '';
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Neues Passwort').fill('ein langer satz zum merken');
	await page.getByLabel('Passwort wiederholen').fill('ein langer satz zum merken');
	await page.getByLabel('Code aus der App').fill(totp(schluessel));
	await page.getByRole('button', { name: 'Zugang einrichten' }).click();
	await expect(page).toHaveURL(/\/anmelden\/gast\?eingerichtet=1$/);
	await expect(page.getByText('Dein Zugang ist eingerichtet.')).toBeVisible();
	// der Link gilt nur einmal
	await page.goto(`/anmelden/gast/einrichten/${EINLADUNG}`);
	await expect(page.getByText('Dieser Link gilt nicht (mehr).')).toBeVisible();
	await page.goto('/anmelden/gast');
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Mailadresse').fill('gabi@example.org');
	await page.getByLabel('Passwort').fill('ein langer satz zum merken');
	await page.getByLabel('Code aus der Authenticator-App').fill(totp(schluessel, 1));
	await page.getByRole('button', { name: 'Anmelden' }).click();
	await expect(page).not.toHaveURL(/anmelden/);
	await page.goto(`${A}/teile`);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('Bereichsverwaltung lädt einen Gast ein und sieht den Link einmal', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	await anmelden(page, 'eva');
	await page.goto(`${A}/einstellungen/personen`);
	await page.getByRole('link', { name: '+ Gast einladen' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Gast einladen' })).toBeVisible();
	await keineA11yFehler(page);
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Name').fill('Gero Gast');
	await page.getByLabel('Mailadresse').fill('gero@example.org');
	await page.getByRole('button', { name: 'Einladen' }).click();
	const link = page.getByRole('textbox', { name: 'Link für den Gast' });
	await expect(link).toHaveValue(/\/anmelden\/gast\/einrichten\/[A-Za-z0-9_-]{43}$/);
	await keineA11yFehler(page);
	await page.goto(`${A}/einstellungen/personen`);
	await expect(page.locator('body')).toContainText('Gero Gast');
});
