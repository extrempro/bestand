import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const A = '/bereich/bereich-a';
const VORSILBE: Record<string, string> = { pc: 'QA', tablet: 'QB', handy: 'QC', handscanner: 'QD' };

test.describe('Einstellungen: Rechte', () => {
	test('Lesen und Bearbeiten: kein Menüeintrag, Seite 403; fremder Bereich 404', async ({
		page
	}) => {
		await anmelden(page, 'ina');
		await page.goto(A);
		await expect(page.getByRole('link', { name: 'Einstellungen' })).toHaveCount(0);
		expect((await page.goto(`${A}/einstellungen`))!.status()).toBe(403);
		await anmelden(page, 'max');
		for (const u of [
			'',
			'/arten',
			'/merkmale',
			'/pruefstatus',
			'/orte',
			'/belege',
			'/bezeichnungen'
		]) {
			expect((await page.goto(`${A}/einstellungen${u}`))!.status(), u).toBe(403);
		}
		await anmelden(page, 'eva');
		for (const u of ['', '/arten', '/orte', '/bezeichnungen']) {
			expect((await page.goto(`/bereich/bereich-b/einstellungen${u}`))!.status(), u).toBe(404);
		}
	});

	test('Aktionen ohne Recht: 403, im fremden Bereich: 404', async ({ request }) => {
		const post = (wer: 'ina' | 'tom' | 'eva', pfad: string, data: string) =>
			request.post(pfad, {
				headers: {
					cookie: `__Host-bestand-sitzung=${token(wer)}`,
					origin: BASE.origin,
					'content-type': 'application/x-www-form-urlencoded'
				},
				data
			});
		const aktionen = [
			'arten?/art_neu',
			'arten?/art_aendern',
			'merkmale?/merkmal_neu',
			'merkmale?/merkmal_aendern',
			'pruefstatus?/neu',
			'orte?/neu',
			'orte?/aendern',
			'belege?/absender',
			'belege?/empfaenger_person',
			'belege?/empfaenger_postfach',
			'belege?/empfaenger_vorauswahl',
			'belege?/empfaenger_entfernen',
			'bezeichnungen?/begriffe',
			'bezeichnungen?/kennfarbe'
		];
		for (const wer of ['ina', 'tom'] as const) {
			for (const a of aktionen) {
				const r = await post(wer, `${A}/einstellungen/${a}`, 'eintraege=X&name=X');
				expect(r.status(), `${wer} ${a}`).toBe(403);
			}
		}
		for (const a of aktionen) {
			const r = await post('eva', `/bereich/bereich-b/einstellungen/${a}`, 'eintraege=X&name=X');
			expect(r.status(), a).toBe(404);
		}
		// die alte Seite hat keine Aktionen mehr
		const alt = await post('eva', `${A}/einstellungen?/katalog_neu`, 'katalog=place&eintraege=X');
		expect(alt.status()).toBeGreaterThanOrEqual(400);
	});
});

test('Bereichsverwaltung legt Art, Merkmal und Ort an; Ort steht beim Auslagern zur Wahl', async ({
	page
}, info) => {
	const n = `${info.project.name}${info.retry}`;
	const vs = VORSILBE[info.project.name] ?? 'QZ';
	await anmelden(page, 'eva');
	await page.goto(A);
	if (info.project.name === 'pc') {
		await page.getByRole('link', { name: 'Einstellungen' }).click();
	} else {
		await page.goto(`${A}/einstellungen`);
	}
	await expect(page.getByRole('heading', { level: 1, name: 'Einstellungen' })).toBeVisible();
	// Übersicht: Einrichtung und Gruppen mit Kacheln
	await expect(page.getByRole('heading', { level: 2, name: 'Einrichtung' })).toBeVisible();
	for (const g of ['Erfassen', 'Wohin es geht', 'Belege und Mails', 'Bezeichnungen']) {
		await expect(page.getByRole('heading', { level: 2, name: g })).toBeVisible();
	}
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page
		.getByRole('heading', { level: 3, name: /^Arten/ })
		.getByRole('link')
		.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Arten' })).toBeVisible();
	await page.getByRole('link', { name: '+ Art anlegen' }).click();
	const flaeche = page.locator('.bearbeiten-flaeche');
	await expect(flaeche.getByRole('heading', { name: 'Art anlegen' })).toBeFocused();
	await page.locator('#art-name').fill(`Art ${n}`);
	await page.locator('#art-vs').fill('WG');
	await page.getByRole('button', { name: 'Art anlegen' }).click();
	await expect(page.getByRole('alert')).toContainText('nutzen schon Träger');
	await page.locator('#art-name').fill(`Art ${n}`);
	await page.locator('#art-vs').fill(vs);
	// Vorschau zeigt die erste Kennung vor dem Anlegen
	await expect(flaeche.locator('.kennung-vorschau')).toContainText(`${vs}-0001`);
	await page.locator('#art-st').selectOption('3');
	await expect(flaeche.locator('.kennung-vorschau')).toContainText(`${vs}-001`);
	await page.locator('#art-st').selectOption('4');
	// Erklärung „i“ lässt sich öffnen und mit Esc schließen
	const iKnopf = flaeche.getByRole('button', { name: 'Erklärung zu Aufbau der Kennung' });
	await iKnopf.click();
	await expect(iKnopf).toHaveAttribute('aria-expanded', 'true');
	await expect(flaeche.getByText('lässt sich nach dem Anlegen nicht mehr ändern')).toBeVisible();
	await keineA11yFehler(page);
	await iKnopf.press('Escape');
	await expect(iKnopf).toHaveAttribute('aria-expanded', 'false');
	await expect(iKnopf).toBeFocused();
	// Tab führt zu „Mehr im Handbuch“ in der Blase; Tab weiter und Klick daneben schließen sie
	await iKnopf.click();
	await iKnopf.press('Tab');
	const mehr = flaeche.getByRole('link', { name: /Mehr im Handbuch/ });
	await expect(mehr).toBeFocused();
	await expect(iKnopf).toHaveAttribute('aria-expanded', 'true');
	await mehr.press('Tab');
	await expect(iKnopf).toHaveAttribute('aria-expanded', 'false');
	await iKnopf.click();
	await page.getByRole('heading', { level: 1 }).click();
	await expect(iKnopf).toHaveAttribute('aria-expanded', 'false');
	await page.getByRole('button', { name: 'Art anlegen' }).click();
	await expect(page.getByRole('status')).toContainText('Art angelegt.');
	await expect(page.getByRole('cell', { name: `${vs}-0001` })).toBeVisible();
	// Zeile öffnet die Fläche zum Ändern
	await page.getByRole('link', { name: `Art ${n} ändern` }).click();
	await expect(flaeche.getByRole('heading', { name: `Art „Art ${n}“ ändern` })).toBeFocused();
	await expect(flaeche.getByText(`${vs}-0001`)).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);

	await page.goto(`${A}/einstellungen/orte`);
	await page.getByRole('link', { name: '+ Ort anlegen' }).click();
	await page.locator('#k-neu').fill(`Ort ${n}`);
	await page.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(page.getByRole('status')).toContainText('1 hinzugefügt');
	await expect(page.getByRole('link', { name: `Ort ${n} ändern` })).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);

	await page.goto(`${A}/lager?q=1a1`);
	await expect(
		page.getByLabel('Wohin für WG-0001').locator('option', { hasText: `Ort ${n}` })
	).toHaveCount(1);
});

test('Merkmal: Werte einzeln mit Vorschau wie beim Erfassen', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc' && info.project.name !== 'handy', 'verändert Daten');
	const n = `${info.project.name}${info.retry}-${Date.now() % 100_000}`;
	await anmelden(page, 'eva');
	await page.goto(`${A}/einstellungen/merkmale?neu`);
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await page.getByLabel('Name').fill(`Merkmal ${n}`);
	const werte = page.getByRole('group', { name: 'Werte' });
	for (const [i, w] of ['eins', 'zwei'].entries()) {
		await werte.getByRole('button', { name: '+ Wert hinzufügen' }).click();
		const feld = werte.getByLabel(`Wert ${i + 1}`, { exact: true });
		await expect(feld).toBeFocused();
		await feld.fill(w);
	}
	// Vorschau als Chips
	const vorschau = page.getByRole('group', { name: 'So sieht es beim Erfassen aus' });
	await expect(vorschau.getByText('zwei')).toBeVisible();
	// doppelter Wert: Hinweis am Feld, Seite bleibt bedienbar
	await werte.getByRole('button', { name: '+ Wert hinzufügen' }).click();
	await expect(werte.getByLabel('Wert 3', { exact: true })).toBeFocused();
	await werte.getByLabel('Wert 3', { exact: true }).fill('Eins');
	await expect(werte.getByText('Gibt es schon.')).toBeVisible();
	await werte.getByRole('button', { name: 'Wert 3 entfernen' }).click();
	await expect(werte.getByText('Gibt es schon.')).toHaveCount(0);
	await werte.getByRole('button', { name: 'Wert 2 nach oben' }).click();
	await expect(werte.getByLabel('Wert 1', { exact: true })).toHaveValue('zwei');
	await keineA11yFehler(page);
	await page.getByRole('button', { name: 'Merkmal anlegen' }).click();
	await expect(page.getByRole('status')).toContainText('Merkmal angelegt.');
	await page.getByRole('link', { name: `Merkmal ${n} ändern` }).click();
	await expect(werte.getByLabel('Wert 1', { exact: true })).toHaveValue('zwei');
	await expect(werte.getByLabel('Wert 2', { exact: true })).toHaveValue('eins');
	await nichtZuBreit(page);
	// Reihenfolge: das neue Merkmal steht am Ende und rückt mit ↑ vor (0.68.0)
	await page.goto(`${A}/einstellungen/merkmale`);
	const zeilen = page.locator('tbody tr');
	const stelle = async () => (await zeilen.allInnerTexts()).findIndex((t) => t.includes(n));
	const vorher = await stelle();
	expect(vorher).toBe((await zeilen.count()) - 1);
	await expect(page.getByRole('button', { name: `Merkmal ${n} nach unten` })).toBeDisabled();
	await page.getByRole('button', { name: `Merkmal ${n} nach oben` }).click();
	await expect.poll(stelle).toBe(vorher - 1);
	// Knöpfe bleiben ganz sichtbar, auch wenn die Tabelle seitlich scrollt (0.72.0)
	const rahmen = (await page.locator('.tabelle').first().boundingBox())!;
	const knopf = (await page
		.getByRole('button', { name: `Merkmal ${n} nach unten` })
		.boundingBox())!;
	expect(knopf.x + knopf.width).toBeLessThanOrEqual(rahmen.x + rahmen.width);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
});
