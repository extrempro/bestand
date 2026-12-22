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
