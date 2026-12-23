import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token, fotoWaehlen } from './helpers';

const A = '/bereich/bereich-a';
const TEIL = '00000000-0000-4000-8000-000000000211';
const MENGE = '00000000-0000-4000-8000-000000000221';
// kleines PNG (1 × 1 Pixel)
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
	'base64'
);

test.describe('Teile: Rechte', () => {
	test('Nur lesen sieht Liste und Detail, erfasst und ändert nicht', async ({ page }) => {
		await anmelden(page, 'ina');
		await page.goto(`${A}/teile`);
		await expect(page.getByText(/^\d+ Teile$/)).toBeVisible();
		await expect(page.getByRole('link', { name: 'Teil erfassen' })).toHaveCount(0);
		expect((await page.goto(`${A}/teile/neu`))!.status()).toBe(403);
		await page.goto(`${A}/teile/${TEIL}`);
		await expect(
			page.getByRole('heading', { level: 1, name: 'TL-0001 · Teil Eins' })
		).toBeVisible();
		await expect(page.getByText('auf Wagen groß WG-0001 in Fach 01 A 01')).toBeVisible();
		await expect(page.getByText('Teil ändern')).toHaveCount(0);
	});

	test('Aktionen ohne Recht 403, fremder Bereich 404, Dateien nur mit Anmeldung', async ({
		request
	}) => {
		const post = (wer: 'ina' | 'tom' | 'max', pfad: string, data: string) =>
			request.post(pfad, {
				headers: {
					cookie: `__Host-bestand-sitzung=${token(wer)}`,
					origin: BASE.origin,
					'content-type': 'application/x-www-form-urlencoded'
				},
				data
			});
		expect((await post('ina', `${A}/teile/neu`, 'titel=X')).status()).toBe(403);
		expect((await post('tom', `${A}/teile/${TEIL}?/aendern`, 'titel=X')).status()).toBe(403);
		expect(
			(await post('ina', `${A}/mengen/${MENGE}?/buchen`, 'fach=Feld 9&menge=1')).status()
		).toBe(403);
		expect(
			(await post('max', `/bereich/bereich-b/teile/${TEIL}?/aendern`, 'titel=X')).status()
		).toBe(404);
		const datei = await request.get(`/dateien/${TEIL}/klein`, { maxRedirects: 0 });
		expect([303, 401]).toContain(datei.status());
		const fremd = await request.get(`/dateien/${TEIL}/klein`, {
			headers: { cookie: `__Host-bestand-sitzung=${token('ina')}` }
		});
		expect(fremd.status()).toBe(404);
	});
});

test('Liste: Suche, Filter und „Weitere anzeigen“', async ({ page }) => {
	await anmelden(page, 'ina');
	await page.goto(`${A}/teile`);
	await expect(page.locator('[data-eintrag]:visible')).toHaveCount(20);
	await page.getByRole('button', { name: /Weitere \d+ anzeigen/ }).click();
	await expect(page.locator('[data-eintrag]:visible')).not.toHaveCount(20);
	// Fokus auf den ersten neuen Eintrag
	await expect(page.locator('[data-eintrag]:visible a:focus')).toHaveCount(1);
	// Suche wirkt beim Tippen, der Fokus bleibt im Feld, kein Knopf „Anzeigen“
	await expect(page.getByRole('button', { name: 'Anzeigen' })).toBeHidden();
	const suche = page.getByLabel(
		'Suchen nach Kennung, Bezeichnung, Art, Merkmal, Schlagwort oder Träger'
	);
	await suche.pressSequentially('wg 1', { delay: 30 });
	await expect(page.getByText('1 Teil', { exact: true })).toBeVisible();
	await expect(suche).toBeFocused();
	await expect(page).toHaveURL(/\?q=wg\+1$/);
	await expect(page.locator('[data-eintrag]:visible').filter({ hasText: 'TL-0001' })).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
});

test('Suche findet Merkmal und Art, auch mehrere Wörter in beliebiger Reihenfolge (0.68.0)', async ({
	page
}) => {
	await anmelden(page, 'ina');
	for (const q of ['holz', 'eins holz teil']) {
		await page.goto(`${A}/teile?q=${encodeURIComponent(q)}`);
		await expect(
			page.locator('[data-eintrag]:visible').filter({ hasText: 'TL-0001' })
		).toBeVisible();
	}
	await page.goto(`${A}/teile?q=holz+gibtesnicht`);
	await expect(page.locator('[data-eintrag]:visible')).toHaveCount(0);
});

test('Liste: Status-Chips, Reparatur, Sortierung, gesetzte Filter entfernen', async ({ page }) => {
	await anmelden(page, 'ina');
	await page.goto(`${A}/teile`);
	const status = page.getByRole('navigation', { name: 'Status' });
	await expect(status.getByRole('link', { name: /^Aktiv \d+$/ })).toHaveAttribute(
		'aria-current',
		'true'
	);
	await status.getByRole('link', { name: /^Alle \d+$/ }).click();
	await expect(page).toHaveURL(/status=all/);
	await expect(status.getByRole('link', { name: /^Alle \d+$/ })).toHaveAttribute(
		'aria-current',
		'true'
	);
	await page
		.getByRole('navigation', { name: 'Zustand' })
		.getByRole('link', { name: /Reparatur nötig/ })
		.click();
	await expect(page).toHaveURL(/zustand=reparatur/);
	await expect(page.locator('[data-eintrag]:visible').first()).toContainText(
		/muss repariert werden|defekt/
	);
	// Sortierung wirkt sofort und behält die Filter
	await page.getByLabel('Sortieren').selectOption({ label: 'Bezeichnung A–Z' });
	await expect(page).toHaveURL(/sort=name/);
	await expect(page).toHaveURL(/zustand=reparatur/);
	// gesetzter Filter als Chip, einzeln entfernbar
	await page.goto(`${A}/teile?groesse=38`);
	await page.getByRole('link', { name: /Größe 38 ± 1.*Filter entfernen/ }).click();
	await expect(page).toHaveURL(new RegExp(`${A}/teile$`));
	// Tippen mit Pause: der Wert vom Server überschreibt das Feld nicht (Leerzeichen bleibt)
	await page.goto(`${A}/teile`);
	const suche = page.getByLabel(
		'Suchen nach Kennung, Bezeichnung, Art, Merkmal, Schlagwort oder Träger'
	);
	await suche.pressSequentially('wg ', { delay: 30 });
	await expect(page).toHaveURL(/q=wg/);
	await page.waitForTimeout(400);
	await suche.pressSequentially('1', { delay: 30 });
	await expect(suche).toHaveValue('wg 1');
	await expect(page).toHaveURL(/q=wg\+1/);
	// „⋯“: Escape schließt, Fokus zurück
	await page.getByTitle('Weitere Aktionen').click();
	await expect(page.getByRole('button', { name: 'Als CSV exportieren' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Als CSV exportieren' })).toBeHidden();
	await expect(page.getByTitle('Weitere Aktionen')).toBeFocused();
	// unbekannte Werte erscheinen nicht als Chip
	await page.goto(`${A}/teile?art=unbekannt`);
	await expect(page.getByRole('list', { name: 'Gesetzte Filter' })).toHaveCount(0);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
});

test('Bearbeiten erfasst ein Teil mit Foto und lagert es um', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc' && info.project.name !== 'handy', 'verändert Daten');
	const titel = `Neues Teil ${info.project.name}${info.retry}`;
	await anmelden(page, 'max');
	await page.goto(`${A}/teile`);
	await page.getByRole('link', { name: 'Teil erfassen' }).click();
	// erst auf der Erfassen-Seite weiter (die Liste hat auch ein Feld „Art“)
	await expect(page).toHaveURL(/\/teile\/neu/);
	// Auswahl erst nach dem Laden der Seite im Browser wirksam: bis die Anzeige reagiert
	await expect(async () => {
		await page.getByLabel('Art', { exact: true }).selectOption({ label: 'Teil' });
		await expect(page.getByText(/nächste Kennung \(TL-00\d\d\)/)).toBeVisible({ timeout: 1000 });
	}).toPass({ timeout: 10_000 });
	await page.getByLabel('Bezeichnung').fill(titel);
	await page.getByLabel('Ort: Träger oder Fach').fill('Feld 2x');
	await page.getByRole('button', { name: 'Erfassen', exact: true }).click();
	await expect(page.getByText('„Feld 2x“ ist weder Träger noch Fach.')).toBeVisible();
	await expect(page.getByLabel('Ort: Träger oder Fach')).toHaveAttribute('aria-invalid', 'true');
	await keineA11yFehler(page);
	await page.getByLabel('Ort: Träger oder Fach').fill('wg-0002');
	await fotoWaehlen(page, { name: 'teil.png', mimeType: 'image/png', buffer: PNG });
	await page.getByRole('button', { name: 'Erfassen', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1, name: new RegExp(titel) })).toBeVisible();
	await expect(page.getByText('Teil erfasst.')).toBeVisible();
	await expect(page.getByText('auf Wagen groß WG-0002')).toBeVisible();
	await expect(page.getByRole('region', { name: 'Fotos' }).locator('figure')).toHaveCount(1);

	await page.getByText('Teil ändern').click();
	await page.getByLabel('Ort: Träger oder Fach').fill('Feld 2');
	await page.getByText(/^Mehr: Zustand/).click();
	await page.locator('#f-status').selectOption({ label: 'außer Haus' });
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Gespeichert.' })).toBeVisible();
	await expect(page.getByText('umgelagert: WG-0002 → Feld 2')).toBeVisible();
	await expect(page.getByText('Status: im Bestand → außer Haus')).toBeVisible();
	await nichtZuBreit(page);
	// nach erfolgreichem Speichern keine Abfrage beim Verlassen
	await page.getByRole('link', { name: 'Startseite' }).click();
	await expect(page.getByRole('dialog', { name: 'Seite verlassen?' })).toHaveCount(0);
	await expect(page).toHaveURL(/\/$/);
});

test('Erfassen: Merkmale als Chips, Schlagworte mit Vorschlägen, „Erfassen und nächstes“', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc' && info.project.name !== 'handy', 'verändert Daten');
	const titel = `Serie ${info.project.name}${info.retry}`;
	await anmelden(page, 'max');
	await page.goto(`${A}/teile/neu`);
	await expect(page.getByRole('heading', { level: 2, name: 'Was ist es?' })).toBeVisible();
	await page.getByLabel('Bezeichnung').fill(`${titel} A`);
	// Merkmal mit wenigen Werten: Chips (Radio)
	const material = page.getByRole('group', { name: /Material/ });
	await material.getByRole('radio', { name: 'Holz' }).check();
	await expect(material.getByRole('radio', { name: 'Holz' })).toBeChecked();
	// Schlagwort: Tippen zeigt Vorschläge, Pfeil und Enter übernehmen, ohne das Formular zu senden
	const eingabe = page.getByRole('combobox', { name: /Schlagworte/ });
	await expect(async () => {
		await eingabe.fill('Tag 1');
		await expect(page.getByRole('listbox', { name: 'Passende Schlagworte' })).toBeVisible({
			timeout: 1000
		});
	}).toPass({ timeout: 10_000 });
	await expect(eingabe).toHaveAttribute('aria-expanded', 'true');
	await keineA11yFehler(page);
	await page.keyboard.press('ArrowDown');
	await expect(eingabe).toHaveAttribute('aria-activedescendant', 'schlagwort-opt-0');
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/teile\/neu$/);
	const gewaehlt = page.getByRole('list', { name: 'Gewählte Schlagworte' });
	await expect(gewaehlt).toContainText('Tag 1');
	// unbekanntes Schlagwort: „Bearbeiten“ schlägt es vor, es gilt sofort
	const neuName = `Vorschlag ${info.project.name}${info.retry}-${Date.now() % 100_000}`;
	await eingabe.fill(neuName);
	await page.getByRole('option', { name: new RegExp(`„${neuName}“ vorschlagen`) }).click();
	await expect(gewaehlt).toContainText(neuName);
	await expect(eingabe).toHaveValue('');
	await page.getByLabel('Ort: Träger oder Fach').fill('Feld 2');
	await page.getByRole('button', { name: 'Erfassen und nächstes' }).click();
	// zurück im leeren Formular: Ort und Schlagwort bleiben, Meldung mit Kennung
	await expect(page.getByText(/[A-Z]{1,4}-?\d+ erfasst\. Jetzt das nächste\./)).toBeVisible();
	await expect(page.getByLabel('Bezeichnung')).toHaveValue('');
	await expect(page.getByLabel('Ort: Träger oder Fach')).toHaveValue('Feld 2');
	await expect(gewaehlt).toContainText('Tag 1');
	await expect(page.getByRole('button', { name: 'Feld 2' })).toBeVisible();
	// doppelte Schlagworte in der Adresse und Text statt Kennung: Seite bleibt bedienbar, keine Meldung
	const url = new URL(page.url());
	const tag = url.searchParams.get('tag')!;
	url.searchParams.append('tag', tag);
	url.searchParams.set('erfasst', 'Bitte neu anmelden');
	await page.goto(url.toString());
	await expect(gewaehlt.getByRole('listitem')).toHaveCount(2);
	await expect(page.getByText(/neu anmelden/)).toHaveCount(0);
	// Schlagwort per ✕ entfernen
	await page.getByRole('button', { name: '„Tag 1“ entfernen' }).click();
	await expect(gewaehlt.getByRole('listitem')).toHaveCount(1);
	await expect(gewaehlt).not.toContainText('Tag 1');
	await nichtZuBreit(page);
});

test('Detail: Karten mit „Ändern“ zum Feld, Ort und Schlagworte als Links', async ({ page }) => {
	await anmelden(page, 'max');
	await page.goto(`${A}/teile/${TEIL}`);
	await expect(page.getByRole('heading', { level: 2, name: 'Wo' })).toBeVisible();
	await expect(page.getByRole('heading', { level: 2, name: 'Eigenschaften' })).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	// Ort: Träger und Fach sind Links
	await expect(page.getByRole('link', { name: 'WG-0001' })).toHaveAttribute('href', /\/traeger\//);
	// „Ändern“ an der Karte öffnet das Formular beim passenden Feld
	await page.getByRole('link', { name: 'Ändern Ort' }).click();
	await expect(page.getByLabel('Ort: Träger oder Fach')).toBeFocused();
	await page.getByRole('link', { name: 'Ändern weitere Angaben' }).click();
	await expect(page.locator('#f-wert')).toBeFocused();
	// „Etikett“ oben öffnet den Druck
	await page.getByRole('link', { name: 'Etikett', exact: true }).click();
	await expect(page.locator('#etikett details')).toHaveAttribute('open', '');
	// Lesen: keine „Ändern“-Links
	await anmelden(page, 'ina');
	await page.goto(`${A}/teile/${TEIL}`);
	await expect(page.getByRole('link', { name: /^Ändern/ })).toHaveCount(0);
	await page.emulateMedia({ colorScheme: 'dark' });
	await keineA11yFehler(page);
});

test('Transport bucht Mengenartikel; Abgang über den Bestand wird abgelehnt', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	await anmelden(page, 'tom');
	await page.goto(`${A}/mengen/${MENGE}`);
	await page.getByLabel('Abgang').check();
	await page.getByLabel('Fach', { exact: true }).fill('Feld 9');
	await page.getByLabel(/Menge/).fill('999999');
	await page.getByRole('button', { name: 'Buchen' }).click();
	await expect(page.getByRole('alert')).toContainText('So viel liegt in diesem Fach nicht.');
	await page.getByLabel('Zugang').check();
	await page.getByLabel(/Menge/).fill('15');
	await page.getByRole('button', { name: 'Buchen' }).click();
	await expect(page.getByRole('status')).toContainText('Zugang gebucht.');
	await nichtZuBreit(page);
	await expect(
		page.getByRole('listitem').filter({ hasText: '15 Stück in Fach Feld 9' })
	).toBeVisible();
	await keineA11yFehler(page);
});

test('Mengenartikel: Filter „nur unter Mindestbestand“ auch im Export', async ({ page }, info) => {
	// eigener Artikel ohne Bestand (andere Tests buchen die Testdaten um)
	const titel = `Unter Mindest ${info.project.name}`;
	await anmelden(page, 'max');
	await page.goto(`${A}/mengen`);
	await page.getByText('Mengenartikel anlegen').click();
	await page.getByLabel('Bezeichnung', { exact: true }).fill(titel);
	await page.getByLabel('Mindestbestand (optional)').fill('5');
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.getByRole('heading', { level: 1, name: new RegExp(titel) })).toBeVisible();
	await page.goto(`${A}/mengen`);
	const chips = page.getByRole('navigation', { name: 'Bestand' });
	await chips.getByRole('link', { name: /^Unter Mindestbestand \d+$/ }).click();
	await expect(page).toHaveURL(/unter=1/);
	await expect(page.locator('[data-eintrag]:visible').filter({ hasText: titel })).toBeVisible();
	await expect(chips.getByRole('link', { name: /^Unter Mindestbestand \d+$/ })).toHaveAttribute(
		'aria-current',
		'true'
	);
	await expect(page.locator('form.export input[name="unter"]')).toHaveValue('1');
	// Suche wirkt sofort und behält den Filter
	await page.getByLabel('Kennung oder Bezeichnung').fill(titel);
	await expect(page).toHaveURL(/q=Unter/);
	await expect(page).toHaveURL(/unter=1/);
	await expect(page.locator('[data-eintrag]:visible')).toHaveCount(1);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
});
