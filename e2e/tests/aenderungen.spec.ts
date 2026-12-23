import { deflateSync, crc32 } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token, fotoWaehlen } from './helpers';

const A = '/bereich/bereich-a';
const TEIL = '00000000-0000-4000-8000-000000000211';

/** Einfarbiges PNG w × h (ohne weitere Pakete). */
function png(w: number, h: number): Buffer {
	const chunk = (type: string, data: Buffer) => {
		const len = Buffer.alloc(4);
		len.writeUInt32BE(data.length);
		const td = Buffer.concat([Buffer.from(type), data]);
		const crc = Buffer.alloc(4);
		crc.writeUInt32BE(crc32(td) >>> 0);
		return Buffer.concat([len, td, crc]);
	};
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(w, 0);
	ihdr.writeUInt32BE(h, 4);
	ihdr.set([8, 2, 0, 0, 0], 8);
	const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 0xa0)]);
	const raw = Buffer.concat(Array.from({ length: h }, () => row));
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', ihdr),
		chunk('IDAT', deflateSync(raw)),
		chunk('IEND', Buffer.alloc(0))
	]);
}

async function tippen(page: Page, fx: number, fy: number) {
	await page.getByLabel('Zeichenfläche über dem Foto').scrollIntoViewIfNeeded();
	const box = (await page.getByLabel('Zeichenfläche über dem Foto').boundingBox())!;
	await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
}

test('Änderungsschein: anlegen mit Foto und Nummern, Werkstatt setzt Status, Rechte', async ({
	page,
	browser,
	request
}, info) => {
	const text = `Kante ausbessern (${info.project.name})`;
	await anmelden(page, 'max');
	await page.goto(`${A}/teile/${TEIL}`);
	await page.getByRole('button', { name: 'Änderungsschein anlegen' }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: /Änderungsschein für TL-0001/ })
	).toBeVisible();
	// Aufbau nach Entwurf: erst Foto, dann Beschreibung
	const titel = await page.getByRole('heading', { level: 2 }).allTextContents();
	expect(titel.slice(0, 2)).toEqual(['1 · Foto (optional)', '2 · Beschreibung']);
	// Fehler vom Server: Seite und Teil bleiben, Eingaben bleiben
	await page.getByLabel('Was ist zu tun?').fill('x');
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.locator('#beschreibung')).toHaveAttribute('aria-invalid', 'true');
	await expect(
		page.getByRole('heading', { level: 1, name: /Änderungsschein für TL-0001/ })
	).toBeVisible();
	expect(new URL(page.url()).searchParams.get('teil')).toBe(TEIL);
	await page.getByLabel('Was ist zu tun?').fill(text);
	await page.getByText('Eilig', { exact: true }).click();
	await expect(page.getByLabel('Eilig')).toBeChecked();
	await fotoWaehlen(page, { name: 'teil.png', mimeType: 'image/png', buffer: png(400, 300) });
	await expect(page.getByRole('toolbar', { name: 'Markieren' })).toBeVisible();
	await expect
		.poll(() =>
			page
				.getByAltText('Foto zum Markieren')
				.evaluate((i: HTMLImageElement) => i.complete && i.clientWidth)
		)
		.toBeGreaterThan(100);
	// Nummern per Tippen (ohne Ziehen)
	await tippen(page, 0.3, 0.3);
	await tippen(page, 0.7, 0.6);
	await page.getByLabel('Nummer 1').fill('hier abgebrochen');
	await expect(page.getByLabel('Nummer 2')).toBeVisible();
	// Kreis ziehen und zurücknehmen
	await page.getByRole('button', { name: 'Kreis' }).click();
	await page.getByLabel('Zeichenfläche über dem Foto').scrollIntoViewIfNeeded();
	const box = (await page.getByLabel('Zeichenfläche über dem Foto').boundingBox())!;
	await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 4 });
	await page.mouse.up();
	await expect(page.getByText('3 Markierungen.')).toBeVisible();
	await page.getByRole('button', { name: 'Rückgängig' }).click();
	await expect(page.getByText('2 Markierungen.')).toBeVisible();
	// Farben als runde Punkte, Werkzeug als Gruppe
	await expect(page.getByRole('group', { name: 'Werkzeug' })).toBeVisible();
	await page.getByRole('button', { name: 'Gelb – für dunkle Teile' }).click();
	await expect(page.getByRole('button', { name: 'Gelb – für dunkle Teile' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.getByRole('button', { name: 'Rot', exact: true }).click();
	// „Alles entfernen“ fragt nach; Abbrechen lässt alles stehen
	await page.getByRole('button', { name: 'Alles entfernen' }).click();
	const frage = page.getByRole('dialog', { name: 'Alle Markierungen entfernen?' });
	await expect(frage).toBeVisible();
	await keineA11yFehler(page);
	await frage.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(page.getByRole('button', { name: 'Alles entfernen' })).toBeFocused();
	await expect(page.getByText('2 Markierungen.')).toBeVisible();
	// Vollbild: Fokus auf „Fertig“, Esc beendet, Fokus zurück auf „Vollbild“
	await page.getByRole('button', { name: 'Vollbild' }).click();
	const vollbild = page.getByRole('dialog', { name: 'Foto markieren' });
	await expect(vollbild).toBeVisible();
	await expect(vollbild.getByRole('button', { name: 'Fertig' })).toBeFocused();
	await expect(vollbild.getByLabel('Zeichenfläche über dem Foto')).toBeInViewport();
	await keineA11yFehler(page);
	await page.keyboard.press('Escape');
	await expect(vollbild).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Vollbild' })).toBeFocused();
	await expect(page.getByLabel('Nummer 1')).toHaveValue('hier abgebrochen');
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: /^Änderungsschein \d+$/ })
	).toBeVisible();
	const schein = page.url();
	await expect(page.getByText(text)).toBeVisible();
	await expect(page.getByText('hier abgebrochen')).toBeVisible();
	await expect(page.getByText(/angelegt · Max Muster/)).toBeVisible();
	await expect(page.getByText('Das Foto wird verarbeitet.', { exact: false })).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);

	// Werkstatt: Hinweis, Status setzen, nicht anlegen
	const uwe = await (await browser.newContext()).newPage();
	await anmelden(uwe, 'uwe');
	await uwe.goto('/benachrichtigungen');
	await expect(
		uwe.getByRole('button', { name: /Neuigkeiten zu Änderungsschein \d+/ }).first()
	).toBeVisible();
	await uwe.goto(schein);
	await uwe.getByRole('button', { name: 'in Arbeit' }).click();
	await expect(uwe.getByRole('status').filter({ hasText: 'Status gespeichert.' })).toBeVisible();
	await expect(uwe.getByText(/in Arbeit · Uwe Beispiel/)).toBeVisible();
	expect((await uwe.goto(`${A}/aenderungen/neu?teil=${TEIL}`))!.status()).toBe(403);
	await uwe.goto(`${A}/aenderungen`);
	await expect(
		uwe
			.locator('[data-eintrag]:visible')
			.filter({ hasText: 'TL-0001' })
			.filter({ hasText: 'in Arbeit' })
			.first()
	).toBeVisible();
	await uwe.close();

	// „Nur lesen“: sieht, setzt keinen Status
	await anmelden(page, 'ina');
	await page.goto(schein);
	await expect(page.getByRole('button', { name: 'erledigt' })).toHaveCount(0);
	const post = await request.post(`${schein}?/status`, {
		headers: {
			cookie: `__Host-bestand-sitzung=${token('ina')}`,
			origin: BASE.origin,
			'content-type': 'application/x-www-form-urlencoded'
		},
		data: 'status=erledigt',
		maxRedirects: 0
	});
	expect(post.status()).toBe(403);
	expect((await page.goto(schein.replace('bereich-a', 'bereich-b')))!.status()).toBe(404);
});

test('Änderungsschein: Fehler behält Foto und Markierungen; alles entfernen; Hochformat', async ({
	page
}) => {
	await anmelden(page, 'max');
	await page.goto(`${A}/aenderungen/neu?teil=${TEIL}`);
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	// Hochformat: Bild und Zeichenfläche decken sich, Nummer landet an der getippten Stelle
	await fotoWaehlen(page, { name: 'hoch.png', mimeType: 'image/png', buffer: png(300, 800) });
	await expect
		.poll(() =>
			page
				.getByAltText('Foto zum Markieren')
				.evaluate((i: HTMLImageElement) => i.complete && i.clientWidth)
		)
		.toBeGreaterThan(20);
	const bild = (await page.getByAltText('Foto zum Markieren').boundingBox())!;
	const flaeche = (await page.getByLabel('Zeichenfläche über dem Foto').boundingBox())!;
	expect(Math.abs(bild.width - flaeche.width)).toBeLessThan(2);
	expect(Math.abs(bild.height - flaeche.height)).toBeLessThan(2);
	await tippen(page, 0.5, 0.25);
	const json = JSON.parse(await page.locator('input[name="markierungen"]').inputValue());
	expect(json[0].points[0][0]).toBeCloseTo(0.5, 1);
	expect(json[0].points[0][1]).toBeCloseTo(0.25, 1);
	await page.getByLabel('Nummer 1').fill('Stelle oben');
	await page.getByText('Sofort', { exact: true }).click();
	// Fehler vom Server: alles bleibt
	await page.getByLabel('Was ist zu tun?').fill('x');
	await page.getByRole('button', { name: 'Anlegen' }).click();
	await expect(page.locator('#beschreibung')).toHaveAttribute('aria-invalid', 'true');
	await expect(page.getByLabel('Nummer 1')).toHaveValue('Stelle oben');
	await expect(page.getByLabel('Sofort')).toBeChecked();
	expect(await page.locator('#foto').evaluate((i: HTMLInputElement) => i.files?.length)).toBe(1);
	// alles entfernen: bestätigen, Fokus auf das erste Werkzeug
	await page.getByRole('button', { name: 'Alles entfernen' }).click();
	await page.getByRole('button', { name: 'Markierungen entfernen' }).click();
	await expect(page.getByText('0 Markierungen.')).toBeVisible();
	await expect(page.getByLabel('Nummer 1')).toHaveCount(0);
	await expect(
		page.getByRole('group', { name: 'Werkzeug' }).getByRole('button').first()
	).toBeFocused();
	// Stift und Pfeil zeichnen Markierungen
	for (const w of ['Stift', 'Pfeil']) {
		await page.getByRole('button', { name: w, exact: true }).click();
		await page.getByLabel('Zeichenfläche über dem Foto').scrollIntoViewIfNeeded();
		const b = (await page.getByLabel('Zeichenfläche über dem Foto').boundingBox())!;
		await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.5);
		await page.mouse.down();
		await page.mouse.move(b.x + b.width * 0.7, b.y + b.height * 0.6, { steps: 5 });
		await page.mouse.up();
	}
	await expect(page.getByText('2 Markierungen.')).toBeVisible();
	await page.emulateMedia({ colorScheme: 'dark' });
	await keineA11yFehler(page);
});

test('Empfänger: Bereichsverwaltung pflegt die Liste, Wahl beim Anlegen, „Fertig bis“, Drucken', async ({
	page
}, info) => {
	const einst = `${A}/einstellungen/belege`;
	const zeile = page.getByRole('listitem').filter({ hasText: 'Uwe Beispiel' });
	await anmelden(page, 'eva');
	await page.goto(einst);
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	if (!(await zeile.count())) {
		await page.getByLabel('Person mit Rolle in diesem Bereich').selectOption('Uwe Beispiel');
		await page.getByLabel('beim Anlegen vorausgewählt').first().check();
		await page.getByRole('button', { name: 'Person hinzufügen' }).click();
	}
	await expect(zeile.getByText('vorausgewählt', { exact: true })).toBeVisible();
	// schon in der Liste: nicht noch einmal wählbar, Gäste nie
	const wahl = await page.locator('#person option').allTextContents();
	expect(wahl).not.toContain('Uwe Beispiel');
	expect(wahl.join()).not.toMatch(/Gina/);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	// Postfach: ohne eingerichteten Mailversand Meldung am Feld, Eingaben bleiben
	await page.getByRole('textbox', { name: 'Bezeichnung' }).fill('Lager');
	await page.getByLabel('Mailadresse').fill('lager@example.com');
	await page.getByRole('button', { name: 'Postfach hinzufügen' }).click();
	await expect(page.locator('#adresse')).toHaveAttribute('aria-invalid', 'true');
	await expect(page.getByLabel('Mailadresse')).toHaveValue('lager@example.com');

	// Anlegen: vorausgewählt, Frist, Empfänger auf dem Schein
	const text = `Rolle tauschen (${info.project.name})`;
	await anmelden(page, 'max');
	await page.goto(`${A}/aenderungen/neu?teil=${TEIL}`);
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await expect(page.getByText('Eilig: innerhalb einer Woche.', { exact: false })).toBeVisible();
	await expect(page.getByLabel('Uwe Beispiel')).toBeChecked();
	await page.getByLabel('Was ist zu tun?').fill(text);
	const tag = new Date(Date.now() + 5 * 86_400_000).toLocaleDateString('sv-SE', {
		timeZone: 'Europe/Berlin'
	});
	await page.getByLabel('Fertig bis').fill(tag);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.getByRole('button', { name: 'Anlegen und senden' }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: /^Änderungsschein \d+$/ })
	).toBeVisible();
	const anzeige = `${tag.slice(8)}.${tag.slice(5, 7)}.${tag.slice(0, 4)}`;
	const angaben = page.locator('dl.angaben');
	await expect(angaben).toContainText(anzeige);
	await expect(angaben).toContainText('Uwe Beispiel');
	await expect(page.getByRole('button', { name: 'Drucken' })).toBeVisible();
	await keineA11yFehler(page);
	// Druck: Inhalt ja, Bedienung und Verlauf nein
	await page.emulateMedia({ media: 'print' });
	await expect(page.getByText(text)).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Verlauf' })).toBeHidden();
	await expect(page.getByRole('button', { name: 'Drucken' })).toBeHidden();
	await page.emulateMedia({ media: null });
	await page.goto(`${A}/aenderungen`);
	await expect(
		page
			.locator('[data-eintrag]:visible')
			.filter({ hasText: `fertig bis ${anzeige}` })
			.first()
	).toBeVisible();

	// Entfernen mit Rückfrage; danach nicht mehr wählbar
	await anmelden(page, 'eva');
	await page.goto(einst);
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await zeile.getByRole('button', { name: /^Nicht vorauswählen/ }).click();
	await expect(zeile.getByText('vorausgewählt', { exact: true })).toHaveCount(0);
	await zeile.getByRole('button', { name: 'Entfernen' }).click();
	const frage = page.getByRole('dialog', { name: 'Uwe Beispiel entfernen?' });
	await keineA11yFehler(page);
	await frage.getByRole('button', { name: 'Entfernen' }).click();
	await expect(zeile).toHaveCount(0);
});
