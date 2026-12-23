import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const A = '/bereich/bereich-a';

test('Lager-Übersicht: Lagerorte als Karten, außerhalb nach Ort, bereit mit Einlagern', async ({
	page
}) => {
	await anmelden(page, 'max');
	await page.goto(`${A}/lager`);
	const orte = page.getByRole('region', { name: 'Lagerorte' });
	// Block mit Balken und freien Plätzen, Fläche ohne Balken mit Inhalt
	await expect(orte.getByRole('link', { name: /Block 1.*Plätze frei von/ })).toBeVisible();
	await expect(orte.getByRole('link', { name: /Fläche 1.*abgelegt/ })).toBeVisible();
	await expect(orte.getByRole('list', { name: 'Legende' })).toBeVisible();
	// Suche steht oben und findet ein Fach
	await expect(page.getByRole('search')).toBeVisible();
	// außerhalb nach Ort gruppiert; ein Klick zeigt die Träger dieses Orts
	const aussen = page.getByRole('region', { name: /Außerhalb des Lagers/ });
	await expect(aussen.getByRole('link', { name: /Alle \d+ als Liste/ })).toBeVisible();
	await aussen.getByRole('link', { name: /Ort nicht angegeben/ }).click();
	await expect(
		page.getByRole('link', { name: /Außerhalb an: Ort nicht angegeben.*Filter entfernen/ })
	).toBeVisible();
	// bereit zum Einlagern: Knopf führt zum Einlagern auf der Seite des Trägers
	await page.goto(`${A}/lager`);
	const bereit = page.getByRole('region', { name: /Bereit zum Einlagern/ });
	if (await bereit.count()) {
		const knopf = bereit.getByRole('link', { name: /einlagern/i }).first();
		await expect(knopf).toHaveAttribute('href', /\/traeger\/[0-9a-f-]+#einlagern$/);
		await knopf.click();
		await expect(page.getByLabel('Einlagern in Fach')).toBeVisible();
	}
	await keineA11yFehler(page);
	await page.emulateMedia({ colorScheme: 'dark' });
	await keineA11yFehler(page);
});

test.describe('Lager: Rechte und Bereichstrennung', () => {
	test('Nur lesen: keine Bearbeiten-Knöpfe, Einrichten 403', async ({ page }) => {
		await anmelden(page, 'ina');
		await page.goto(`${A}/lager`);
		// Träger nach Typ steht in der Übersicht; die frühere Seite „Auslastung“ leitet dorthin
		const typen = page.getByRole('region', { name: /nach Typ/ });
		await expect(typen.getByRole('table')).toBeVisible();
		await expect(typen.getByRole('columnheader', { name: 'Platz für' })).toBeVisible();
		const alt = await page.request.get(`${A}/auslastung`, { maxRedirects: 0 });
		expect(alt.status()).toBe(308);
		expect(alt.headers()['location']).toBe(`${A}/lager#typen-titel`);
		// fremder Bereich: 404 statt Weiterleitung
		const fremd = await page.request.get('/bereich/bereich-b/auslastung', { maxRedirects: 0 });
		expect(fremd.status()).toBe(404);
		await expect(page.getByRole('link', { name: 'Auslastung' })).toHaveCount(0);
		await keineA11yFehler(page);
		await nichtZuBreit(page);
		await expect(page.getByRole('link', { name: 'Lager einrichten' })).toHaveCount(0);
		expect((await page.goto(`${A}/lager/einrichten`))!.status()).toBe(403);
		await page.goto(`${A}/lager?q=1a1`);
		await expect(page.getByRole('heading', { level: 1, name: 'Fach 01 A 01' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Einlagern', exact: true })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Auslagern' })).toHaveCount(0);
	});

	test('Aktionen ohne Recht: 403; fremder Bereich: 404', async ({ request }) => {
		const post = (wer: 'ina' | 'tom', pfad: string, data: string) =>
			request.post(pfad, {
				headers: {
					cookie: `__Host-bestand-sitzung=${token(wer)}`,
					origin: BASE.origin,
					'content-type': 'application/x-www-form-urlencoded'
				},
				data
			});
		expect(
			(
				await post('ina', `${A}/lager/einrichten?/flaeche`, 'name=X&felder=Y&fassung=2&art=parts')
			).status()
		).toBe(403);
		expect(
			(
				await post('tom', `${A}/traeger?/serie`, 'typ=x&vorsilbe=WX-&von=1&bis=2&stellen=2')
			).status()
		).toBe(403);
		const fach = `${A}/lager/fach/00000000-0000-4000-8000-0000000000b4`;
		expect((await post('tom', `${fach}?/einlagern`, 'traeger=WG-0004')).status()).toBe(404);
		expect(
			(await post('ina', '/bereich/bereich-b/traeger?/typ', 'name=Typ&groesse=2')).status()
		).toBe(404);
	});

	test('Träger nur über die Nummer finden (0.59.1)', async ({ page }) => {
		await anmelden(page, 'ina');
		// eindeutige Nummer: öffnet direkt
		await page.goto(`${A}/lager?q=0007`);
		await expect(page).toHaveURL(new RegExp(`${A}/traeger/`));
		await expect(page.getByRole('heading', { level: 1, name: /WG-0007/ })).toBeVisible();
		// in der Liste: Anfang der Nummer
		await page.goto(`${A}/traeger?q=7`);
		await expect(page.getByRole('link', { name: /WG-0007/ }).first()).toBeVisible();
	});

	test('Fach aus einem anderen Bereich ist nicht sichtbar', async ({ page }) => {
		await anmelden(page, 'eva');
		expect(
			(await page.goto(`${A}/lager/fach/00000000-0000-4000-8000-0000000000b4`))!.status()
		).toBe(404);
		expect((await page.goto(`${A}/lager/00000000-0000-4000-8000-0000000000b3`))!.status()).toBe(
			404
		);
		await page.goto(`${A}/lager?q=Feld%20B`);
		await expect(page.getByRole('status')).toContainText('Nichts gefunden');
	});

	test('Regalansicht: Klick auf ein belegtes Fach listet den Inhalt gleich auf', async ({
		page
	}) => {
		await anmelden(page, 'ina');
		// Teil Eins steht auf WG-0001; das Fach über den Träger finden
		await page.goto(`${A}/teile/00000000-0000-4000-8000-000000000211`);
		const fach = await page.locator('main a[href*="/lager/fach/"]').first().getAttribute('href');
		await page.goto(`${A}/lager`);
		await page
			.getByRole('region', { name: 'Lagerorte' })
			.getByRole('link', { name: /Block 1/ })
			.click();
		await page.waitForURL(/\/lager\/[0-9a-f-]{36}$/);
		await page.goto(`${page.url().split('?')[0]}?fach=${fach!.split('/').pop()}`);
		const auswahl = page.getByRole('region', { name: /^\d\d [A-Z] \d\d$/ });
		await expect(auswahl.getByRole('link', { name: 'TL-0001' })).toBeVisible();
		await expect(auswahl).toContainText('Teil Eins');
		await keineA11yFehler(page);
		await nichtZuBreit(page);
		await auswahl.getByRole('link', { name: 'TL-0001' }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Teil Eins' })).toBeVisible();
	});

	test('Regalansicht: ?fach= zeigt nur Fächer dieses Lagerorts', async ({ page }) => {
		await anmelden(page, 'eva');
		await page.goto(`${A}/lager`);
		const orte = page.getByRole('region', { name: 'Lagerorte' });
		await orte.getByRole('link', { name: /Fläche 1/ }).click();
		const anderesFeld = await page.locator('[data-fach]').first().getAttribute('data-fach');
		await page.goto(`${A}/lager`);
		await orte.getByRole('link', { name: /Block 1/ }).click();
		const block = page.url().split('?')[0];
		const ohneBlatt = async (fach: string) => {
			const r = await page.goto(`${block}?fach=${encodeURIComponent(fach)}`);
			expect(r!.status()).toBe(200);
			await expect(page.getByRole('link', { name: 'Fach öffnen' })).toHaveCount(0);
			await expect(page.locator('#blatt-titel')).toHaveCount(0);
		};
		// fremder Bereich, anderer Lagerort desselben Bereichs, kaputt, überlang
		await ohneBlatt('00000000-0000-4000-8000-0000000000b4');
		await ohneBlatt(anderesFeld!);
		await ohneBlatt('kaputt');
		await ohneBlatt('x'.repeat(5000));
	});
});

test('Einlagern mit Rückfrage und Auslagern (Transport)', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc' && info.project.name !== 'handscanner', 'verändert Daten');
	const traeger = info.project.name === 'pc' ? 'WG-0004' : 'WG-0005';
	const fach = info.project.name === 'pc' ? '3b1' : '3b2';
	await anmelden(page, 'tom');
	await page.goto(`${A}/lager?q=${fach}`);
	await page.getByLabel('Kennung (Träger)').fill(traeger.toLowerCase().replace('-0', ' '));
	await page.getByRole('button', { name: 'Einlagern', exact: true }).click();
	await expect(page.getByRole('status')).toContainText(`Eingelagert: ${traeger}`);
	await page.getByLabel('Kennung (Träger)').fill('WG-0006');
	await page.getByRole('button', { name: 'Einlagern', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Fach überbelegt' });
	await expect(dialog).toBeVisible();
	await keineA11yFehler(page);
	await dialog.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(page.getByRole('link', { name: /WG-0006/ })).toHaveCount(0);
	await nichtZuBreit(page);
	await page.getByLabel(`Wohin für ${traeger}`).selectOption({ label: 'Bereitstellung' });
	await page.getByRole('button', { name: 'Auslagern' }).click();
	await expect(page.getByRole('status')).toContainText('Ausgelagert');
	await expect(
		page.getByRole('region', { name: 'Verlauf' }).getByText(`${traeger} nach Bereitstellung`)
	).toBeVisible();
});

test('Nicht zulässig: Träger in ein Feld für lose Teile', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'einmal reicht');
	await anmelden(page, 'tom');
	await page.goto(`${A}/traeger`);
	await page.getByLabel('Kennung').fill('WG-0007');
	await expect(page).toHaveURL(/q=WG-0007/);
	await page.getByRole('link', { name: /WG-0007/ }).click();
	await page.getByRole('textbox', { name: 'Fach' }).fill('feld 2');
	await page.getByRole('button', { name: 'Einlagern', exact: true }).click();
	await expect(page.getByRole('alert')).toContainText('nicht für Träger vorgesehen');
});

test('Lager einrichten: Fläche anlegen, Feld umbenennen, Fächer gemeinsam sperren', async ({
	page
}, info) => {
	const n = `${info.project.name}${info.retry}`;
	await anmelden(page, 'eva');
	await page.goto(`${A}/lager/einrichten`);
	const flaeche = page.locator('details', { hasText: 'Fläche anlegen' });
	await flaeche.locator('summary').click();
	await flaeche.getByLabel('Bezeichnung').fill(`Fläche ${n}`);
	await flaeche.getByLabel('Felder, eins je Zeile').fill(`Feld ${n}a\nFeld ${n}b`);
	await flaeche.getByRole('button', { name: 'Fläche anlegen' }).click();
	await expect(page.getByRole('heading', { level: 1, name: `Fläche ${n}` })).toBeVisible();
	await keineA11yFehler(page);

	await page.getByRole('link', { name: new RegExp(`Feld ${n}a`) }).click();
	await page.getByRole('link', { name: 'Feld öffnen' }).click();
	// Bearbeiten und Umbenennen stehen unten zugeklappt
	await page.locator('summary').filter({ hasText: 'Fach bearbeiten' }).click();
	await page.getByLabel('Neuer Name').fill(`Feld ${n}c`);
	await page.getByRole('button', { name: 'Umbenennen' }).click();
	await expect(page.getByRole('status')).toContainText('Umbenannt');
	await page.goto(`${A}/lager?q=${encodeURIComponent(`feld ${n}a`)}`);
	await expect(page.getByRole('heading', { level: 1, name: `Fach Feld ${n}c` })).toBeVisible();
	await expect(page.getByText(`„Feld ${n}a“`)).toBeVisible();

	await page.getByRole('link', { name: `Fläche ${n}` }).click();
	// Felder als Liste; ein Klick zeigt das Feld in der Leiste bzw. im Blatt
	await page.getByRole('link', { name: new RegExp(`Feld ${n}b`) }).click();
	await expect(page.getByRole('heading', { level: 2, name: `Feld ${n}b` })).toBeVisible();
	await expect(page).toHaveURL(/\?fach=[0-9a-f-]+$/);
	await expect(page.getByRole('link', { name: 'Feld öffnen' })).toBeVisible();
	await keineA11yFehler(page);
	// am Handy stehen die Knöpfe nicht oben: Abschnitt direkt aufklappen
	await page.locator('summary').filter({ hasText: 'Felder bearbeiten' }).click();
	await page.getByRole('checkbox', { name: `Feld ${n}b` }).check();
	await page.getByLabel('Sperre').selectOption('nein');
	await page.getByRole('button', { name: 'Ändern' }).click();
	await expect(page.getByRole('status')).toContainText('1 Fach geändert');
	await expect(page.getByRole('link', { name: new RegExp(`Feld ${n}b.*gesperrt`) })).toBeVisible();
	await nichtZuBreit(page);
});

test('Lagerblock mit Vorschau anlegen', async ({ page }, info) => {
	const n = { pc: 'P', tablet: 'T', handy: 'H', handscanner: 'S' }[info.project.name] ?? 'X';
	await anmelden(page, 'eva');
	await page.goto(`${A}/lager/einrichten`);
	const block = page.locator('details', { hasText: 'Lagerblock anlegen' });
	await block.getByLabel('Bezeichnung').fill(`Block ${n}${info.retry}`);
	await block.getByLabel('Reihen').fill('2');
	await block.getByLabel('Ebenen', { exact: true }).fill('2');
	await block.getByLabel('Plätze je Ebene').fill('2');
	await block.getByLabel('Vorsilbe (optional)').fill(`${n}${info.retry}`);
	await block.getByRole('button', { name: 'Vorschau' }).click();
	await expect(page.getByRole('status')).toContainText(`${n}${info.retry}01 A 01`);
	await expect(page.getByRole('status')).toContainText('8 Fächer');
	await block.getByRole('button', { name: 'Lagerblock anlegen' }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: `Block ${n}${info.retry}` })
	).toBeVisible();
	await expect(page.getByText('8 Fächer').filter({ visible: true })).toBeVisible();
	// Legende und Fächer als Raster mit Zustand im Namen (am Handy: Reihe aufklappen)
	// am Handy stehen die Farben aufklappbar unter der Liste
	const schmal = (await page.viewportSize())!.width < 700;
	if (schmal) await page.locator('summary').filter({ hasText: 'Farben' }).click();
	await expect(page.getByRole('list', { name: 'Legende' })).toContainText('gesperrt');
	// dichtes Raster nur mit Maus ab 1024 px, sonst Zeilen mit großen Fächern
	const handy = !(await page.locator('.raster-pc').isVisible());
	if (handy) await page.locator('summary').filter({ hasText: 'Reihe 1' }).click();
	const fach = page.getByRole('link', {
		name: `Fach ${n}${info.retry}01 A 01: frei · 1 Platz`
	});
	await expect(fach).toBeVisible();
	await expect(page.getByRole('group', { name: /^Ebene A/ }).first()).toBeAttached();
	if (!handy) {
		// ein Tab-Stopp im Raster, Pfeiltasten wechseln das Fach
		await fach.focus();
		await page.keyboard.press('ArrowRight');
		await expect(
			page.getByRole('link', { name: new RegExp(`^Fach ${n}${info.retry}01 A 02`) })
		).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(
			page.getByRole('link', { name: new RegExp(`^Fach ${n}${info.retry}02 A 02`) })
		).toBeFocused();
	}
	// Hervorheben findet ein Fach, Enter wählt es
	// am Handy liegt die Suche hinter der Lupe
	if (schmal) {
		await expect(page.getByLabel(/hervorheben/)).toBeHidden();
		await page.getByRole('button', { name: /suchen$/ }).click();
		await expect(page.getByLabel(/hervorheben/)).toBeFocused();
	}
	await page.getByLabel(/hervorheben/).fill(`${n}${info.retry}02b01`);
	await expect(page.getByText('1 Treffer hervorgehoben')).toBeVisible();
	await page.getByLabel(/hervorheben/).press('Enter');
	await expect(
		page.getByRole('heading', { level: 2, name: new RegExp(`^${n}${info.retry}02 B 01$`) })
	).toBeVisible();
	await expect(page.getByRole('link', { name: 'Fach öffnen' })).toHaveAttribute(
		'href',
		/\/lager\/fach\/[0-9a-f-]+$/
	);
	if (handy) {
		// Blatt von unten: Fokus hinein, Schließen gibt ihn an das Fach zurück
		await expect(page.locator('#blatt-titel')).toBeFocused();
		await keineA11yFehler(page);
		await page.getByRole('link', { name: 'Auswahl schließen' }).click();
		await expect(
			page.getByRole('link', { name: new RegExp(`^Fach ${n}${info.retry}02 B 01`) })
		).toBeFocused();
	} else {
		// Leiste am unteren Fensterrand, verdeckt das Fach auch bei kleinem Fenster nicht
		const leiste = page.getByRole('region', { name: new RegExp(`^${n}${info.retry}02 B 01$`) });
		const gewaehlt = page.locator('.raster-pc').getByRole('link', {
			name: new RegExp(`^Fach ${n}${info.retry}02 B 01`)
		});
		const vorher = page.viewportSize()!;
		await page.setViewportSize({ width: 1024, height: 420 });
		await gewaehlt.click();
		await keineA11yFehler(page);
		await nichtZuBreit(page);
		const l = (await leiste.boundingBox())!;
		const f = (await gewaehlt.boundingBox())!;
		expect(Math.round(l.y + l.height)).toBe(420);
		expect(f.y + f.height).toBeLessThanOrEqual(l.y);
		await page.setViewportSize(vorher);
		// Esc in der Suche schließt nicht, Esc aus dem Raster schon; der Fokus bleibt am Fach
		await page.getByLabel(/hervorheben/).press('Escape');
		await expect(leiste).toBeVisible();
		await leiste.getByRole('link', { name: 'Fach öffnen' }).press('Escape');
		await expect(leiste).toHaveCount(0);
		await expect(gewaehlt).toBeFocused();
	}
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	// Filter „Gesperrt“ blendet die übrigen Fächer nur ab
	await page.getByRole('button', { name: 'Gesperrt' }).click();
	await expect(page.getByRole('button', { name: 'Gesperrt' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.emulateMedia({ colorScheme: 'dark' });
	await keineA11yFehler(page);
});

test('Detailseiten: Fach und Träger gegliedert, mit Verlauf', async ({ page }) => {
	await anmelden(page, 'max');
	// Fach: Kopf mit Zustand, Karten mit Kopfzeile, Verlauf als Zeitleiste
	await page.goto(`${A}/lager?q=1a1`);
	await expect(page.getByRole('heading', { level: 1, name: 'Fach 01 A 01' })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Im Fach' })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Eigenschaften' })).toContainText('Fassung');
	await expect(page.getByRole('region', { name: 'Verlauf' })).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	// Träger: „Wo“ und „Darauf“ mit den Teilen auf dem Träger
	await page
		.getByRole('region', { name: 'Im Fach' })
		.getByRole('link', { name: /WG-/ })
		.first()
		.click();
	await expect(page.getByRole('region', { name: 'Wo' })).toContainText('Fach 01 A 01');
	const darauf = page.getByRole('region', { name: 'Darauf' });
	await expect(darauf.getByRole('link', { name: /Teil Eins/ })).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.emulateMedia({ colorScheme: 'dark' });
	await keineA11yFehler(page);
});
