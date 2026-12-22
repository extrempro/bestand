import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

test('Bereich anlegen und Profile wählen', async ({ page }, info) => {
	const n = `${info.project.name}-${info.retry}`;
	await anmelden(page, 'ada');

	await page.goto('/verwaltung/bereiche');
	await expect(page.getByRole('heading', { level: 1, name: 'Bereiche' })).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.getByRole('link', { name: '+ Bereich anlegen' }).click();
	await page.waitForLoadState('networkidle');
	await page.locator('#name').fill(`Bereich ${n}`);
	await page.getByLabel('Kurzname für Adressen').fill('Ungültig!');
	await page.getByRole('button', { name: 'Anlegen', exact: true }).click();
	await expect(page.getByText('Nur a–z, 0–9 und Bindestrich')).toBeVisible();
	await page.getByLabel('Kurzname für Adressen').fill(`bereich-${n}`);
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByRole('heading', { level: 1, name: `Bereich ${n}` })).toBeVisible();
	await expect(page.getByText('Bereich angelegt.')).toBeVisible();
	await keineA11yFehler(page);
	await page.waitForLoadState('networkidle');
	await page.getByRole('checkbox', { name: 'Textil' }).check();
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(
		page
			.locator('#inhalt')
			.getByText('Bereich gespeichert.')
			.or(page.getByRole('status').filter({ hasText: 'Bereich gespeichert.' }))
			.first()
	).toBeVisible();
	await page.goto('/verwaltung/bereiche');
	const zeile = page.locator('li.zeile', { hasText: `bereich-${n}` });
	await expect(zeile).toContainText('Textil');
	await expect(zeile).toContainText('keine');

	await page.goto('/verwaltung/protokoll?zeitraum=heute&art=einstellungen');
	await expect(page.locator('#inhalt').getByText('Bereich angelegt').first()).toBeVisible();
});

test('Protokoll: Klartext, Filter nach Art, Details (0.64.0)', async ({ page }) => {
	await anmelden(page, 'ada');
	await page.goto('/verwaltung/protokoll');
	await expect(page.getByRole('heading', { level: 1, name: 'Protokoll' })).toBeVisible();
	const chips = page.getByRole('list', { name: 'Art' });
	await expect(chips.getByRole('link', { name: /^Alle/ })).toHaveAttribute('aria-current', 'true');
	await chips.getByRole('link', { name: /^Anmeldung/ }).click();
	await expect(page).toHaveURL(/art=anmeldung/);
	await expect(chips.getByRole('link', { name: /^Anmeldung/ })).toHaveAttribute(
		'aria-current',
		'true'
	);
	// Zeitraum bleibt beim Wechsel der Art erhalten
	await page.getByLabel('Zeitraum').selectOption('alle');
	await page.getByRole('button', { name: 'Anzeigen' }).click();
	await expect(page).toHaveURL(/zeitraum=alle/);
	await expect(page).toHaveURL(/art=anmeldung/);
	await chips.getByRole('link', { name: /^Alle/ }).click();
	await expect(page).toHaveURL(/zeitraum=alle/);
	// erst klicken, wenn die neue Liste steht (sonst ersetzt die Navigation das geöffnete Element)
	await expect(chips.getByRole('link', { name: /^Alle/ })).toHaveAttribute('aria-current', 'true');
	await page.waitForLoadState('networkidle');
	const erster = page.locator('#inhalt details').first();
	await expect(erster).toBeVisible();
	await erster.locator('summary').click();
	await expect(erster).toHaveAttribute('open', '');
	await expect(erster.getByText('Ereignis')).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.goto('/verwaltung/protokoll?q=%25%25unbekannt%25%25');
	await expect(page.getByText('Keine Einträge für diese Auswahl.')).toBeVisible();
});

test('Betrieb: Aufgaben, Version, Notfallzugang, Überwachung (0.65.0)', async ({
	page,
	request
}) => {
	await anmelden(page, 'ada');
	await page.goto('/verwaltung/betrieb');
	await expect(page.getByRole('heading', { level: 1, name: 'Betrieb' })).toBeVisible();
	const aufgaben = page.getByRole('region', { name: 'Aufgaben des Workers' });
	for (const t of ['Aufräumen', 'Notfall-Export', 'Terminplan', 'Bilder'])
		await expect(aufgaben.getByText(t, { exact: true })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Notfallzugang' })).toContainText('ja');
	await expect(page.getByRole('region', { name: 'Überwachung' })).toContainText(
		'nicht eingerichtet'
	);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	// ohne BETRIEB_TOKEN gibt es den Endpunkt nicht
	expect((await request.get('/health/betrieb')).status()).toBe(404);
});

test('Übersicht: Stand und Zu tun, Seitenmenü am PC (0.63.0)', async ({ page }) => {
	await anmelden(page, 'ada');
	await page.goto('/verwaltung');
	await expect(page.getByRole('heading', { level: 1, name: 'Verwaltung' })).toBeVisible();
	for (const g of ['Zugang', 'Inhalte', 'Aussehen und Betrieb'])
		await expect(page.getByRole('heading', { level: 2, name: g })).toBeVisible();
	await expect(page.getByRole('link', { name: /Projekte und Terminplan/ }).first()).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	const menue = page.getByRole('navigation', { name: 'Verwaltung' });
	if ((page.viewportSize()?.width ?? 0) >= 1024) await expect(menue).toBeVisible();
	else await expect(menue).toBeHidden();
});

test('Umstieg von Gruppen: Vorschau, Zuordnungen, Rückfragen (0.61.0)', async ({ page }) => {
	await anmelden(page, 'ada');
	await page.goto('/verwaltung');
	await page
		.getByRole('link', { name: /Umstieg von Gruppen/ })
		.first()
		.click();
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
