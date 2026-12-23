import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token, type Person } from './helpers';

const A = '/bereich/bereich-a';

test('Verwaltung › Personen (0.60.0): Liste mit Rollen, Filter, Detail', async ({ page }) => {
	await anmelden(page, 'ada');
	await page.goto('/verwaltung');
	await page
		.getByRole('link', { name: /^Personen/ })
		.first()
		.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Personen' })).toBeVisible();
	const zeile = page.locator('[data-eintrag]').filter({ hasText: 'Max Muster' });
	await expect(zeile).toContainText('Bereich A:');
	await expect(zeile).toContainText('Bearbeiten');
	await expect(zeile).toContainText('(Gruppe)');
	await expect(page.locator('[data-eintrag]').filter({ hasText: 'Pit Beispiel' })).toContainText(
		'noch nicht angemeldet'
	);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.getByRole('link', { name: /^Ohne Rolle/ }).click();
	await expect(page).toHaveURL(/filter=ohne/);
	await expect(page.locator('[data-eintrag]').filter({ hasText: 'Max Muster' })).toHaveCount(0);
	await expect(page.locator('[data-eintrag]').filter({ hasText: 'Pia Beispiel' })).toBeVisible();
	await page
		.locator('[data-eintrag]')
		.filter({ hasText: 'Pia Beispiel' })
		.getByRole('link')
		.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Pia Beispiel' })).toBeVisible();
	await expect(page.getByText('Keine Rolle.')).toBeVisible();
	await expect(page.getByText(/letzte Anmeldung/i)).toHaveCount(0);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
});

test('Verwaltung: Rolle geben und entziehen, sperren und entsperren', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	await anmelden(page, 'ada');
	await page.goto('/verwaltung/personen?q=Pit');
	await page.waitForLoadState('networkidle');
	await page
		.locator('[data-eintrag]')
		.filter({ hasText: 'Pit Beispiel' })
		.getByRole('link')
		.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Pit Beispiel' })).toBeVisible();
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Bereich').selectOption({ label: 'Bereich B' });
	await page.getByLabel('Rolle', { exact: true }).selectOption({ label: 'Nur lesen' });
	await page.getByRole('button', { name: 'Rolle geben' }).click();
	await expect(
		page.locator('#inhalt').getByText('Rolle gegeben. Sie gilt ab sofort.')
	).toBeVisible();
	const rollen = page.getByRole('region', { name: 'Rollen' });
	await expect(rollen).toContainText('Bereich B');
	await expect(rollen).toContainText('in der App vergeben von Ada Admin');
	await rollen.getByRole('button', { name: 'Entziehen' }).click();
	await page
		.getByRole('dialog', { name: 'Rolle entziehen?' })
		.getByRole('button', { name: 'Entziehen' })
		.click();
	await expect(
		page.locator('#inhalt').getByText('Rolle entzogen. Sie gilt ab sofort nicht mehr.')
	).toBeVisible();
	await expect(rollen).toContainText('Keine Rolle.');
	await page.getByRole('button', { name: 'Sperren' }).click();
	await page
		.getByRole('dialog', { name: 'Person sperren?' })
		.getByRole('button', { name: 'Sperren' })
		.click();
	await expect(
		page.locator('#inhalt').getByText('Gesperrt. Alle Sitzungen sind beendet.')
	).toBeVisible();
	await expect(page.locator('.seitenkopf')).toContainText('gesperrt');
	// solange es Gruppen-Zuordnungen gibt, wird die Sperre gebraucht: kein Löschen
	await expect(page.getByText(/solange Rollen noch aus Entra-Gruppen kommen/)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Konto löschen' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Entsperren' }).click();
	await expect(page.locator('#inhalt').getByText('Entsperrt.', { exact: true })).toBeVisible();
	const verlauf = page.getByRole('region', { name: 'Verlauf der Rechte' });
	await expect(verlauf).toContainText('Rolle gegeben: Nur lesen in Bereich B');
	await expect(verlauf).toContainText('Gesperrt');
	// sich selbst nicht sperren: kein Knopf
	await page.goto('/verwaltung/personen?q=Ada');
	await page.locator('[data-eintrag]').filter({ hasText: 'Ada Admin' }).getByRole('link').click();
	await expect(page.getByRole('button', { name: 'Sperren' })).toHaveCount(0);
});

test('Bereich › Einstellungen › Personen: Bereichsverwaltung sucht, gibt und entzieht', async ({
	page
}, info) => {
	await anmelden(page, 'eva');
	await page.goto(`${A}/einstellungen`);
	await page.getByRole('link', { name: 'Personen und Rollen' }).first().click();
	await expect(
		page.getByRole('heading', { level: 1, name: 'Personen in Bereich A' })
	).toBeVisible();
	await expect(page.locator('[data-eintrag]').filter({ hasText: 'Ina Beispiel' })).toContainText(
		'Nur lesen'
	);
	// Rollen aus Gruppen lassen sich hier nicht entziehen
	await expect(
		page
			.locator('[data-eintrag]')
			.filter({ hasText: 'Ina Beispiel' })
			.getByRole('button', { name: 'Entziehen' })
	).toHaveCount(0);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	// Suche mit Treffer: auf allen Geräten lesbar, nichts ragt über den Rand
	await page.goto(`${A}/einstellungen/personen/hinzufuegen?q=Pia`);
	await expect(page.getByLabel(/Pia Beispiel/)).toBeChecked();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	if (info.project.name !== 'pc') return;
	await page.goto(`${A}/einstellungen/personen`);
	await page.getByRole('link', { name: '+ Person hinzufügen' }).click();
	await page.waitForURL(/\/hinzufuegen$/);
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Name oder Mail').fill('Pia');
	await page.getByRole('button', { name: 'Suchen' }).click();
	await expect(page.getByLabel(/Pia Beispiel/)).toBeChecked();
	await keineA11yFehler(page);
	await page.getByLabel('Bearbeiten').check();
	await page.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(page).toHaveURL(new RegExp(`${A}/einstellungen/personen$`));
	const pia = page.locator('[data-eintrag]').filter({ hasText: 'Pia Beispiel' });
	await expect(pia).toContainText('Bearbeiten');
	await expect(pia).toContainText('in der App vergeben von Eva Beispiel');
	await pia.getByRole('button', { name: 'Entziehen' }).click();
	await page
		.getByRole('dialog', { name: 'Rolle entziehen?' })
		.getByRole('button', { name: 'Entziehen' })
		.click();
	await expect(
		page.locator('#inhalt').getByText('Rolle entzogen. Sie gilt ab sofort nicht mehr.')
	).toBeVisible();
	await expect(page.locator('[data-eintrag]').filter({ hasText: 'Pia Beispiel' })).toHaveCount(0);
	// zu kurze Suche, niemand gefunden
	await page.goto(`${A}/einstellungen/personen/hinzufuegen?q=zzzz`);
	await expect(page.getByText('Niemand gefunden für „zzzz“.')).toBeVisible();
});

test('Rechte: Personen nur für System-Admins bzw. die Bereichsverwaltung', async ({ request }) => {
	const holen = async (wer: Person, pfad: string) =>
		(
			await request.get(pfad, {
				headers: { cookie: `__Host-bestand-sitzung=${token(wer)}` },
				maxRedirects: 0
			})
		).status();
	expect(await holen('ina', '/verwaltung/personen')).toBe(403);
	expect(await holen('eva', '/verwaltung/personen')).toBe(403);
	expect(await holen('ada', '/verwaltung/personen')).toBe(200);
	expect(await holen('ada', '/verwaltung/personen/00000000-0000-4000-8000-000000000999')).toBe(404);
	expect(await holen('ada', '/verwaltung/personen/kein-uuid')).toBe(404);
	expect(await holen('ina', `${A}/einstellungen/personen`)).toBe(403);
	expect(await holen('max', `${A}/einstellungen/personen`)).toBe(403);
	expect(await holen('max', '/bereich/bereich-b/einstellungen/personen')).toBe(200);
	// fremder Bereich: 404
	expect(await holen('eva', '/bereich/bereich-b/einstellungen/personen')).toBe(404);
	const post = await request.post('/bereich/bereich-b/einstellungen/personen?/entziehen', {
		headers: {
			cookie: `__Host-bestand-sitzung=${token('eva')}`,
			origin: BASE.origin,
			'content-type': 'application/x-www-form-urlencoded'
		},
		data: 'personId=00000000-0000-4000-8000-0000000000c2&role=verwaltung',
		maxRedirects: 0
	});
	expect(post.status()).toBe(404);
	const geben = await request.post(
		'/verwaltung/personen/00000000-0000-4000-8000-0000000000cc?/geben',
		{
			headers: {
				cookie: `__Host-bestand-sitzung=${token('eva')}`,
				origin: BASE.origin,
				'content-type': 'application/x-www-form-urlencoded'
			},
			data: 'areaId=00000000-0000-4000-8000-0000000000a1&role=verwaltung',
			maxRedirects: 0
		}
	);
	expect(geben.status()).toBe(403);
});

const LEA = '/verwaltung/personen/00000000-0000-4000-8000-0000000000d3';
const LEO = '/verwaltung/personen/00000000-0000-4000-8000-0000000000d4';

test('Konto löschen (0.67.0): Hinweis, Rückfrage, Rechte', async ({ page, request }) => {
	await anmelden(page, 'ada');
	await page.goto(LEA);
	await expect(page.getByText('nicht mehr in Entra')).toBeVisible();
	await expect(
		page.getByText(/Das Konto wird ab \d{2}\.\d{2}\.\d{4} automatisch gelöscht/)
	).toBeVisible();
	await page.waitForLoadState('networkidle');
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.getByRole('button', { name: 'Konto löschen' }).click();
	const dialog = page.getByRole('dialog', { name: 'Konto löschen?' });
	await expect(dialog).toContainText('nicht rückgängig');
	await keineA11yFehler(page);
	await dialog.getByRole('button', { name: 'Abbrechen' }).click();
	// aktive Person: kein Knopf
	await page.goto('/verwaltung/personen/00000000-0000-4000-8000-0000000000c1');
	await expect(page.getByRole('heading', { level: 1, name: 'Ina Beispiel' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Konto löschen' })).toHaveCount(0);
	// ohne Recht 403; aktive Person auch als System-Admin nicht (400)
	const loeschen = async (wer: Person, pfad: string) =>
		(
			await request.post(`${pfad}?/loeschen`, {
				headers: {
					cookie: `__Host-bestand-sitzung=${token(wer)}`,
					origin: BASE.origin,
					'content-type': 'application/x-www-form-urlencoded'
				},
				data: '',
				maxRedirects: 0
			})
		).status();
	expect(await loeschen('eva', LEA)).toBe(403);
	expect(await loeschen('ina', LEA)).toBe(403);
	expect(await loeschen('ada', '/verwaltung/personen/00000000-0000-4000-8000-0000000000c1')).toBe(
		400
	);
	await page.goto(LEA);
	await expect(page.getByRole('heading', { level: 1, name: 'Lea Beispiel' })).toBeVisible();
});

test('Konto löschen (0.67.0): danach Platzhalter im Protokoll', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	await anmelden(page, 'ada');
	await page.goto(LEO);
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: 'Konto löschen' }).click();
	await page
		.getByRole('dialog', { name: 'Konto löschen?' })
		.getByRole('button', { name: 'Endgültig löschen' })
		.click();
	await expect(page).toHaveURL(/\/verwaltung\/personen\?geloescht=1$/);
	await expect(page.getByText('Konto gelöscht.')).toBeVisible();
	await expect(page.locator('[data-eintrag]').filter({ hasText: 'Leo Beispiel' })).toHaveCount(0);
	await expect(page.locator('[data-eintrag]').filter({ hasText: 'Gelöschte Person' })).toHaveCount(
		0
	);
	expect((await page.goto(LEO))!.status()).toBe(404);
	expect(
		(await page.goto('/verwaltung/personen/00000000-0000-0000-0000-000000000001'))!.status()
	).toBe(404);
	await page.goto(LEA);
	await expect(page.getByRole('region', { name: 'Verlauf der Rechte' })).toContainText(
		'Gelöschte Person'
	);
	await page.goto('/verwaltung/protokoll?q=Gel%C3%B6schte');
	await expect(page.locator('#inhalt')).toContainText('Konto gelöscht (von Hand)');
	await expect(page.locator('#inhalt')).not.toContainText('Leo Beispiel');
});

test('Zuletzt genutzte Orte verschwinden auf der Anmeldeseite vom Gerät (0.67.0)', async ({
	page
}) => {
	await page.goto('/anmelden');
	await page.evaluate(() => {
		localStorage.setItem('bestand-zuletzt-ort:bereich-a', '["Ort A"]');
		localStorage.setItem('bestand.scanmodus', 'kamera');
	});
	await page.reload();
	await page.waitForFunction(() => !localStorage.getItem('bestand-zuletzt-ort:bereich-a'));
	expect(await page.evaluate(() => localStorage.getItem('bestand.scanmodus'))).toBe('kamera');
});
