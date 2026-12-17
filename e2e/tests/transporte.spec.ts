import { expect, test, type Page } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const A = '/bereich/bereich-a';

test.describe('Transporte: Rechte', () => {
	test('Nur lesen: Liste ja, anfragen nein; fremder Bereich 404', async ({ page }) => {
		await anmelden(page, 'ina');
		await page.goto(`${A}/transporte`);
		await expect(page.getByRole('heading', { level: 1, name: 'Transporte' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Transport anfragen' })).toHaveCount(0);
		expect((await page.goto(`${A}/transporte/neu`))!.status()).toBe(403);
		expect((await page.goto('/bereich/bereich-b/transporte'))!.status()).toBe(404);
		expect(
			(await page.goto(`${A}/transporte/00000000-0000-4000-8000-000000000999`))!.status()
		).toBe(404);
	});

	test('Aktionen ohne Recht: antworten nur Transport, anfragen nicht Transport', async ({
		request
	}) => {
		const post = (wer: 'ina' | 'tom' | 'max', pfad: string, data: string) =>
			request.post(pfad, {
				headers: {
					cookie: `__Host-bestand-sitzung=${token(wer)}`,
					origin: BASE.origin,
					'content-type': 'application/x-www-form-urlencoded'
				},
				data,
				maxRedirects: 0
			});
		const id = '00000000-0000-4000-8000-000000000999';
		expect(
			(await post('max', `${A}/transporte/${id}?/antworten`, 'antwort=confirm')).status()
		).toBe(403);
		expect(
			(await post('ina', `${A}/transporte/${id}?/antworten`, 'antwort=confirm')).status()
		).toBe(403);
		expect((await post('tom', `${A}/transporte/neu?/anlegen`, 'kennungen=WG-0001')).status()).toBe(
			403
		);
		expect(
			(
				await post('max', '/bereich/bereich-b/transporte/neu?/anlegen', 'kennungen=WG-0001')
			).status()
		).not.toBe(303);
	});
});

async function glocke(page: Page) {
	return page.getByRole('link', { name: /Benachrichtigungen/ });
}

test('Anfrage, Vorschlag, Annehmen, Erledigt – mit Hinweisen und Woche', async ({
	browser
}, info) => {
	test.skip(info.project.name !== 'pc' && info.project.name !== 'handy', 'verändert Daten');
	const datum = info.project.name === 'pc' ? '2030-01-15' : '2030-01-16';
	const ctxMax = await browser.newContext();
	const max = await ctxMax.newPage();
	await anmelden(max, 'max');

	// Anfrage vom Träger aus (vorbelegt)
	await max.goto(`${A}/traeger?q=WG-0007`);
	await max.getByRole('link', { name: /WG-0007/ }).click();
	await max.getByRole('button', { name: 'Transport anfragen' }).click();
	await expect(max.getByLabel('Träger und Teile')).toHaveValue('WG-0007');
	await max.getByLabel('Träger und Teile').fill('WG-0007\nTL-0010');
	await max.getByLabel('Ort', { exact: true }).selectOption({ label: 'Bereitstellung' });
	await max.getByLabel('Datum', { exact: true }).fill(datum);
	await max.getByLabel('Uhrzeit', { exact: true }).fill('09:30');
	await max.getByLabel('Bemerkung (optional)').fill('Für die Probe');
	await keineA11yFehler(max);
	await nichtZuBreit(max);
	await max.getByRole('button', { name: 'Anfragen' }).click();
	await expect(max.getByRole('heading', { level: 1, name: /^Transport \d+$/ })).toBeVisible();
	await expect(max.getByText('angefragt', { exact: true })).toBeVisible();
	await expect(max.getByRole('link', { name: /TL-0010/ })).toBeVisible();
	const titel = (await max.getByRole('heading', { level: 1 }).textContent())!.trim();
	const adresse = max.url();
	await keineA11yFehler(max);
	await nichtZuBreit(max);

	// Transport sieht den Hinweis und schlägt einen anderen Termin vor
	const ctxTom = await browser.newContext();
	const tom = await ctxTom.newPage();
	await anmelden(tom, 'tom');
	await tom.goto('/');
	await expect(await glocke(tom)).toContainText(/\d/);
	await (await glocke(tom)).click();
	await keineA11yFehler(tom);
	await tom
		.getByRole('button', { name: new RegExp(`Neue Anfrage: ${titel}`) })
		.first()
		.click();
	await expect(tom).toHaveURL(adresse);
	await expect(tom.getByText('Angefragt von')).toBeVisible();
	await tom.getByLabel('Anderen Termin vorschlagen').check();
	await tom.getByLabel('Datum', { exact: true }).fill(datum);
	await tom.getByLabel('Uhrzeit', { exact: true }).fill('14:00');
	await tom.getByLabel('Notiz (optional)').fill('Vormittag ist belegt');
	await keineA11yFehler(tom);
	await tom.getByRole('button', { name: 'Antwort senden' }).click();
	await expect(tom.getByText('Antwort gespeichert.')).toBeVisible();
	await expect(tom.getByText('anderer Termin vorgeschlagen', { exact: true })).toBeVisible();

	// Anfragende Person nimmt an
	await max.goto('/benachrichtigungen');
	await max
		.getByRole('button', { name: new RegExp(`Neuigkeiten zu ${titel}`) })
		.first()
		.click();
	await expect(max.getByText('Vormittag ist belegt')).toBeVisible();
	await max.getByRole('button', { name: 'Vorschlag annehmen' }).click();
	await expect(max.getByText('bestätigt', { exact: true })).toBeVisible();
	await expect(max.getByText(/14:00 Uhr/).first()).toBeVisible();

	// Woche zeigt den Transport am Tag
	await max.goto(`${A}/transporte?ansicht=woche&woche=2030-W03`);
	await expect(max.getByRole('link', { name: new RegExp(titel) })).toBeVisible();
	await keineA11yFehler(max);
	await nichtZuBreit(max);
	await max.getByRole('button', { name: 'Vorige Woche' }).click();
	await expect(max.getByRole('heading', { level: 2, name: 'Woche 02 / 2030' })).toBeVisible();

	// Transport meldet erledigt
	await tom.reload();
	await tom.getByLabel('Erledigt').check();
	await tom.getByRole('button', { name: 'Antwort senden' }).click();
	await expect(tom.getByText('erledigt', { exact: true }).first()).toBeVisible();
	// Woche mit abgeschlossenem Transport: Kontrast bleibt ausreichend
	await max.goto(`${A}/transporte?ansicht=woche&woche=2030-W03`);
	await expect(max.locator('.abgeschlossen').first()).toBeVisible();
	await keineA11yFehler(max);
	await ctxMax.close();
	await ctxTom.close();
});

test('Zurückziehen mit Rückfrage', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	await anmelden(page, 'max');
	await page.goto(`${A}/transporte/neu`);
	await page.getByLabel('Träger und Teile').fill('WG-0008');
	await page.getByLabel('ins Lager').check();
	await page.getByLabel('Datum', { exact: true }).fill('2030-02-01');
	await page.getByLabel('Uhrzeit', { exact: true }).fill('08:00');
	await page.getByRole('button', { name: 'Anfragen' }).click();
	await expect(page.getByText('ins Lager')).toBeVisible();
	await page.getByRole('button', { name: 'Anfrage zurückziehen' }).click();
	const dialog = page.getByRole('dialog', { name: 'Anfrage zurückziehen?' });
	await expect(dialog).toBeVisible();
	await keineA11yFehler(page);
	await dialog.getByRole('button', { name: 'Zurückziehen' }).click();
	await expect(page.getByText('zurückgezogen', { exact: true }).first()).toBeVisible();
	await expect(page.getByRole('button', { name: 'Anfrage zurückziehen' })).toHaveCount(0);
});

test('Fehler im Formular werden am Feld gezeigt', async ({ page }) => {
	await anmelden(page, 'max');
	await page.goto(`${A}/transporte/neu`);
	await page.getByLabel('Träger und Teile').fill('XX-9999');
	await page.getByLabel('ins Lager').check();
	await page.getByLabel('Datum', { exact: true }).fill('2030-02-01');
	await page.getByLabel('Uhrzeit', { exact: true }).fill('08:00');
	await page.getByRole('button', { name: 'Anfragen' }).click();
	await expect(page.getByText('Nicht gefunden: XX-9999')).toBeVisible();
	await expect(page.getByLabel('Träger und Teile')).toHaveAttribute('aria-invalid', 'true');
	await keineA11yFehler(page);
});

test('Eingabe vor dem Laden der Seite bleibt erhalten', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	await anmelden(page, 'max');
	// Hold back the app scripts so the form is filled before hydration, as on a slow device
	let freigeben = () => {};
	let zurueckgehalten = 0;
	const freigabe = new Promise<void>((r) => (freigeben = r));
	await page.route('**/_app/immutable/**/*.js', async (route) => {
		zurueckgehalten++;
		await freigabe;
		await route.continue();
	});
	await page.goto(`${A}/transporte/neu`, { waitUntil: 'domcontentloaded' });
	await page.getByLabel('Träger und Teile').fill('WG-0008');
	await page.getByLabel('Bemerkung (optional)').fill('vor dem Laden');
	await page.getByLabel('ins Lager').check();
	await page.getByLabel('Datum', { exact: true }).fill('2030-02-01');
	await page.getByLabel('Uhrzeit', { exact: true }).fill('08:00');
	await expect(page.locator('html')).not.toHaveAttribute('data-bereit');
	expect(zurueckgehalten).toBeGreaterThan(0);
	freigeben();
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await expect(page.getByLabel('Träger und Teile')).toHaveValue('WG-0008');
	await expect(page.getByLabel('Bemerkung (optional)')).toHaveValue('vor dem Laden');
	await expect(page.getByLabel('ins Lager')).toBeChecked();
	await expect(page.getByLabel('Datum', { exact: true })).toHaveValue('2030-02-01');
	await expect(page.getByLabel('Uhrzeit', { exact: true })).toHaveValue('08:00');
	// The leave guard counts the restored values as changes
	await page
		.getByRole('navigation', { name: 'Pfad' })
		.getByRole('link', { name: 'Transporte' })
		.click();
	const frage = page.getByRole('dialog', { name: 'Seite verlassen?' });
	await expect(frage).toBeVisible();
	await frage.getByRole('button', { name: 'Bleiben' }).click();
	await expect(page.getByLabel('Datum', { exact: true })).toHaveValue('2030-02-01');
	// The restored values are live: the form submits them
	await page.getByRole('button', { name: 'Anfragen' }).click();
	await expect(page.getByText('angefragt', { exact: true })).toBeVisible();
});
