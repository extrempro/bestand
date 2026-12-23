import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const A = '00000000-0000-4000-8000-000000000101';
const D = '00000000-0000-4000-8000-000000000104';

test.describe('Projekte: Rechte', () => {
	test('ohne Bereichsrolle 403; Nur lesen sieht Projekte, aber kein Anlegen', async ({ page }) => {
		await anmelden(page, 'ada');
		expect((await page.goto('/projekte'))!.status()).toBe(403);
		await anmelden(page, 'ina');
		await page.goto('/projekte');
		await expect(page.getByRole('link', { name: /Projekt A/ })).toBeVisible();
		await expect(page.getByText('Projekt C (alt)')).toHaveCount(0);
		await expect(page.getByText('Projekt von Hand anlegen')).toHaveCount(0);
		await page.goto(`/projekte/${D}`);
		await expect(page.getByText('Projekt ändern')).toHaveCount(0);
	});

	test('Aktionen ohne Bereichsverwaltung: 403; Terminplan-Einstellung nur System-Admin', async ({
		request
	}) => {
		const post = (wer: 'ina' | 'max' | 'tom' | 'eva', pfad: string, data: string) =>
			request.post(pfad, {
				headers: {
					cookie: `__Host-bestand-sitzung=${token(wer)}`,
					origin: BASE.origin,
					'content-type': 'application/x-www-form-urlencoded'
				},
				data
			});
		expect((await post('ina', '/projekte?/anlegen', 'titel=Neu')).status()).toBe(403);
		expect((await post('tom', `/projekte/${D}?/aendern`, 'titel=Neu')).status()).toBe(403);
		expect((await post('ina', `/projekte/${D}?/zusammenfuehren`, `ziel=${A}`)).status()).toBe(403);
		expect((await post('eva', '/verwaltung/terminplan?/abrufen', '')).status()).toBe(403);
		// Kürzel und Datum nur mit Bereichsverwaltung (seit 0.69.0)
		for (const wer of ['ina', 'max', 'tom'] as const)
			expect((await post(wer, `/projekte/${A}?/kennzeichnen`, 'kuerzel=X')).status()).toBe(403);
		// gelieferte Projekte lassen sich nicht ändern, auch nicht von der Bereichsverwaltung
		const r = await post('eva', `/projekte/${A}?/aendern`, 'titel=Gekapert');
		expect(r.status()).toBe(400);
	});
});

test('Bereichsverwaltung legt ein Projekt von Hand an und führt es zusammen', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc' && info.project.name !== 'handy', 'verändert Daten');
	const titel = `Vorhaben ${info.project.name}${info.retry}`;
	await anmelden(page, 'eva');
	await page.goto('/projekte');
	await page.getByText('Projekt von Hand anlegen').click();
	await page.getByLabel('Titel', { exact: true }).last().fill(titel);
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByRole('heading', { level: 1, name: titel })).toBeVisible();
	await expect(page.getByText('von Hand angelegt')).toBeVisible();

	await page.getByText('Mit dem Projekt aus dem Terminplan zusammenführen').click();
	await page.getByLabel('Titel im Terminplan').fill('Projekt B');
	await page.getByRole('button', { name: 'Suchen' }).click();
	await page.getByRole('button', { name: 'Zusammenführen' }).first().click();
	const dialog = page.getByRole('dialog', { name: 'Projekte zusammenführen?' });
	await expect(dialog).toBeVisible();
	await keineA11yFehler(page);
	await dialog.getByRole('button', { name: 'Zusammenführen' }).click();
	await expect(page.getByText('Zusammengeführt.').first()).toBeVisible();
	await expect(page.getByRole('link', { name: 'Projekt B' })).toBeVisible();
	await nichtZuBreit(page);

	await page.goto(`/projekte?q=${encodeURIComponent(titel)}&beendet=1`);
	await expect(page.getByText(`Keine Projekte zu „${titel}“.`)).toBeVisible();
});

test('Projekt am Teil: Kürzel festlegen, zuordnen, filtern, zusammenführen', async ({
	page
}, info) => {
	const k = { pc: 'P', tablet: 'T', handy: 'H', handscanner: 'S' }[info.project.name] ?? 'X';
	const kuerzel = `Q${k}${info.retry}`;
	const titel = `Zuordnung ${kuerzel}`;
	await anmelden(page, 'eva');
	// anlegen mit Kürzel und Datum; Fehler steht am Feld
	await page.goto('/projekte');
	await page.getByText('Projekt von Hand anlegen').click();
	await page.getByLabel('Titel', { exact: true }).fill(titel);
	await page.getByLabel('Kürzel (optional)').fill('a-b');
	await page.getByLabel('Beginn (optional)').fill('2027-01-15');
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByLabel('Kürzel (optional)')).toHaveAttribute('aria-invalid', 'true');
	await keineA11yFehler(page);
	await page.getByLabel('Kürzel (optional)').fill(kuerzel.toLowerCase());
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByRole('heading', { level: 1, name: titel })).toBeVisible();
	await expect(page.locator('dl.angaben')).toContainText(kuerzel);
	await expect(page.locator('dl.angaben')).toContainText('15.01.2027');
	await expect(page.getByText('Noch keine Teile zugeordnet.')).toBeVisible();
	const projekt = page.url();

	// beim Erfassen zuordnen; Abwählen geht auch
	await page.goto('/bereich/bereich-a/teile/neu');
	await page.getByLabel('Bezeichnung').fill(`Probe ${kuerzel}`);
	const wahl = page.locator('#f-projekte');
	await wahl.selectOption({ label: `${kuerzel} · ${titel}` });
	await wahl.selectOption({ label: 'Projekt A' });
	const gewaehlt = page.getByRole('list', { name: 'Projekte' });
	await expect(gewaehlt.getByRole('checkbox')).toHaveCount(2);
	await gewaehlt.getByRole('checkbox', { name: 'Projekt A' }).click();
	await expect(gewaehlt.getByRole('checkbox')).toHaveCount(1);
	await expect(wahl).toBeFocused();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.getByRole('button', { name: 'Erfassen', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText(`Probe ${kuerzel}`);
	const link = page.getByRole('list', { name: 'Projekte' }).first().getByRole('link');
	await expect(link).toHaveText(`${kuerzel} · ${titel}`);
	await keineA11yFehler(page);

	// von der Projektseite zur gefilterten Liste
	await link.click();
	await page.getByRole('link', { name: /Bereich A 1 Teil/ }).click();
	await expect(page).toHaveURL(/projekt=/);
	await expect(page.getByText('1 Teil', { exact: true })).toBeVisible();
	await expect(
		page.locator('[data-eintrag]').filter({ visible: true }).filter({ hasText: kuerzel })
	).toHaveCount(1);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	const gefiltert = page.url();
	await page.goto(`/bereich/bereich-a/teile?q=${kuerzel}`);
	await expect(page.getByText('1 Teil', { exact: true })).toBeVisible();

	// Gäste sehen und finden die Zuordnung nicht
	await anmelden(page, 'gina');
	await page.goto(gefiltert);
	await expect(page.getByText('0 Teile', { exact: true })).toBeVisible();
	await expect(page.locator('main')).not.toContainText(titel);
	await page.goto('/bereich/bereich-a/teile?q=Probe');
	await expect(page.locator('main')).not.toContainText(`· ${kuerzel}`);

	// Zusammenführen: Zuordnung und Kürzel gehen mit
	await anmelden(page, 'eva');
	await page.goto(`${projekt}?ziel=Projekt%20B`);
	await page.getByRole('button', { name: 'Zusammenführen' }).first().click();
	await page
		.getByRole('dialog', { name: 'Projekte zusammenführen?' })
		.getByRole('button', { name: 'Zusammenführen' })
		.click();
	await expect(page.getByText('Zusammengeführt.').first()).toBeVisible();
	await page.goto('/bereich/bereich-a/teile?q=' + encodeURIComponent(`Probe ${kuerzel}`));
	await expect(page.getByText('1 Teil', { exact: true })).toBeVisible();
	await page.emulateMedia({ colorScheme: 'dark' });
	await keineA11yFehler(page);
});

test('System-Admin: Zuordnung prüfen und speichern, Abruf anfordern', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	await anmelden(page, 'ada');
	await page.goto('/verwaltung/terminplan');
	await expect(page.getByText('3 Projekte, 7 Termine')).toBeVisible();
	// Feldzuordnung ist eingeklappt, solange es eine gibt (seit 0.63.0)
	await page.getByText(/^Felder der Antwort/).click();
	const zuordnung = page.getByRole('region', { name: 'Feldzuordnung' });
	await page.getByLabel('Projekt: Titel').fill('a..b');
	await zuordnung.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('alert')).toContainText('markierten Felder');
	await expect(page.getByLabel('Projekt: Titel')).toHaveAttribute('aria-invalid', 'true');
	await page.getByLabel('Projekt: Titel').fill('title');
	await zuordnung.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Zuordnung gespeichert').first()).toBeVisible();
	// Probeabruf: Anfrage liegt an, Ergebnis kommt vom Worker
	await zuordnung.getByRole('button', { name: 'Probeabruf' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Probeabruf' }).first()).toBeVisible();
	// Läuft ein Worker ohne TERMINPLAN_URL (CI), heißt es „nicht eingerichtet“ und es gibt kein
	// „Jetzt abrufen“ (seit 0.66.3); ohne Worker oder mit Adresse lässt sich ein Abruf anfordern
	if (await page.getByText('Terminplan nicht eingerichtet.').isVisible()) {
		await expect(page.getByRole('button', { name: 'Jetzt abrufen' })).toHaveCount(0);
		await expect(page.getByText(/Abrufe sind fehlgeschlagen/)).toHaveCount(0);
	} else {
		await page.getByRole('button', { name: 'Jetzt abrufen' }).click();
		await expect(page.getByText('Abruf angefordert. Er folgt')).toBeVisible();
	}
});
