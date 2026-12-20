import { expect, test } from '@playwright/test';
import { deflateSync } from 'node:zlib';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token, type Person } from './helpers';

test('Rückmeldung geben, Admin sieht sie, erledigt und löscht', async ({ browser }, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	const text = `Knopf reagiert nicht ${Date.now()}`;

	const ctxIna = await browser.newContext();
	const ina = await ctxIna.newPage();
	await anmelden(ina, 'ina');
	// Seite ohne JavaScript bzw. aus einem Link (das Menü öffnet seit 0.57.0 einen Dialog)
	await ina.goto('/rueckmeldung?von=/bereich/bereich-a/teile');
	await expect(ina.getByRole('heading', { level: 1, name: 'Rückmeldung geben' })).toBeVisible();
	await keineA11yFehler(ina);
	// zu kurz: Fehler am Feld
	await ina.getByRole('main').getByLabel('Was ist passiert').fill('x');
	await ina
		.getByRole('main')
		.getByLabel('Was ist passiert')
		.evaluate((el) => el.removeAttribute('required'));
	await ina.getByRole('button', { name: 'Rückmeldung senden' }).click();
	await expect(ina.getByRole('main').getByLabel('Was ist passiert')).toHaveAttribute(
		'aria-invalid',
		'true'
	);
	await ina.getByRole('main').getByLabel('Was ist passiert').fill(text);
	await ina.getByRole('button', { name: 'Rückmeldung senden' }).click();
	await expect(ina.getByText('Deine Rückmeldung ist angekommen.')).toBeVisible();
	await expect(ina.getByRole('link', { name: 'Zurück zur Seite' })).toHaveAttribute(
		'href',
		'/bereich/bereich-a/teile'
	);
	await ctxIna.close();

	const ctxAda = await browser.newContext();
	const ada = await ctxAda.newPage();
	await anmelden(ada, 'ada');
	await ada.goto('/benachrichtigungen');
	await expect(ada.getByText('Neue Rückmeldung').first()).toBeVisible();
	await ada.goto('/verwaltung/rueckmeldungen');
	const eintrag = ada.getByRole('listitem').filter({ hasText: text });
	await expect(eintrag).toContainText('Ina Beispiel');
	await expect(eintrag).toContainText('offen');
	await expect(eintrag.getByRole('link', { name: '/bereich/bereich-a/teile' })).toBeVisible();
	await keineA11yFehler(ada);
	await nichtZuBreit(ada);
	await eintrag.getByRole('button', { name: 'Als erledigt markieren' }).click();
	await expect(eintrag).toContainText('erledigt');
	await eintrag.getByRole('button', { name: 'Löschen' }).click();
	const dialog = ada.getByRole('dialog', { name: 'Rückmeldung löschen?' });
	await dialog.getByRole('button', { name: 'Löschen' }).click();
	await expect(ada.getByText('Rückmeldung gelöscht.')).toBeVisible();
	await expect(ada.getByText(text)).toHaveCount(0);
	await ctxAda.close();
});

test('Rückmeldungen: nur System-Admins sehen und ändern sie', async ({ page, request }) => {
	await anmelden(page, 'ina');
	expect((await page.goto('/verwaltung/rueckmeldungen'))!.status()).toBe(403);
	const post = (wer: Person, pfad: string, data: string) =>
		request.post(pfad, {
			headers: {
				cookie: `__Host-bestand-sitzung=${token(wer)}`,
				origin: BASE.origin,
				'content-type': 'application/x-www-form-urlencoded'
			},
			data,
			maxRedirects: 0
		});
	const id = 'id=00000000-0000-4000-8000-000000000999';
	for (const a of ['erledigt', 'offen', 'loeschen'])
		expect((await post('ina', `/verwaltung/rueckmeldungen?/${a}`, id)).status()).toBe(403);
	expect((await post('ada', '/verwaltung/rueckmeldungen?/loeschen', id)).status()).toBe(404);
	// fremde Herkunft: abgelehnt
	const fremd = await request.post('/rueckmeldung?/senden', {
		headers: {
			cookie: `__Host-bestand-sitzung=${token('ina')}`,
			origin: 'https://example.com',
			'content-type': 'application/x-www-form-urlencoded'
		},
		data: 'art=idee&text=Hallo%20Welt',
		maxRedirects: 0
	});
	expect(fremd.status()).toBe(403);
});

/** Kleines PNG (einfarbig) ohne zusätzliche Abhängigkeit */
function png(breite: number, hoehe: number): Buffer {
	const crcTab = Array.from({ length: 256 }, (_, n) => {
		let c = n;
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		return c >>> 0;
	});
	const crc = (b: Buffer) => {
		let c = 0xffffffff;
		for (const x of b) c = crcTab[(c ^ x) & 0xff] ^ (c >>> 8);
		return (c ^ 0xffffffff) >>> 0;
	};
	const chunk = (typ: string, daten: Buffer) => {
		const len = Buffer.alloc(4);
		len.writeUInt32BE(daten.length);
		const td = Buffer.concat([Buffer.from(typ, 'ascii'), daten]);
		const c = Buffer.alloc(4);
		c.writeUInt32BE(crc(td));
		return Buffer.concat([len, td, c]);
	};
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(breite, 0);
	ihdr.writeUInt32BE(hoehe, 4);
	ihdr[8] = 8;
	ihdr[9] = 2;
	const zeile = Buffer.concat([Buffer.from([0]), Buffer.alloc(breite * 3, 0x7a)]);
	const roh = Buffer.concat(Array.from({ length: hoehe }, () => zeile));
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', ihdr),
		chunk('IDAT', deflateSync(roh)),
		chunk('IEND', Buffer.alloc(0))
	]);
}

test('Rückmeldung (0.57.0): Dialog aus dem Menü mit Bild, Schwärzen und technischen Angaben', async ({
	page
}, info) => {
	const text = `Dialog ${info.project.name} ${Date.now()}`;
	await anmelden(page, 'ina');
	await page.goto('/bereich/bereich-a/teile');
	await page.locator('summary', { hasText: 'Konto' }).click();
	await page.getByRole('link', { name: 'Rückmeldung geben' }).click();
	const dialog = page.getByRole('dialog', { name: 'Rückmeldung geben' });
	await expect(dialog).toBeVisible();
	await expect(page).toHaveURL(/\/bereich\/bereich-a\/teile$/);
	await expect(dialog.getByRole('button', { name: 'Bild einfügen oder wählen' })).toBeVisible();
	await keineA11yFehler(page);
	await dialog.getByLabel('Was ist passiert?').fill(text);
	await dialog.locator('input[type=file]').setInputFiles({
		name: 'bild.png',
		mimeType: 'image/png',
		buffer: png(320, 200)
	});
	await expect(dialog.getByLabel('Bild zur Rückmeldung')).toBeVisible();
	const feld = dialog.getByRole('button', { name: 'Feld 1 in Zeile 1 schwärzen' });
	await feld.click();
	await expect(feld).toHaveAttribute('aria-pressed', 'true');
	await keineA11yFehler(page);
	await expect(
		dialog.getByRole('checkbox', { name: /Technische Angaben mitschicken/ })
	).toBeChecked();
	await dialog.getByText('Was genau?').click();
	await expect(dialog.getByText('/bereich/bereich-a/teile')).toBeVisible();
	await expect(dialog.getByText('Browser', { exact: true })).toBeVisible();
	await nichtZuBreit(page);
	await dialog.getByRole('button', { name: 'Senden' }).click();
	await expect(page.getByRole('dialog', { name: 'Danke, ist angekommen.' })).toBeVisible();
	await page.getByRole('button', { name: 'Schließen' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);

	if (info.project.name !== 'pc') return;
	const ctx = await page.context().browser()!.newContext();
	const ada = await ctx.newPage();
	await anmelden(ada, 'ada');
	await ada.goto('/verwaltung/rueckmeldungen');
	const eintrag = ada.getByRole('listitem').filter({ hasText: text });
	await expect(eintrag).toContainText(/Bild wird aufbereitet|Bild/);
	await eintrag.getByText('Technische Angaben').click();
	await expect(eintrag.getByText('Browser', { exact: true })).toBeVisible();
	await expect(eintrag.getByRole('button', { name: 'Angaben kopieren' })).toBeVisible();
	await keineA11yFehler(ada);
	await eintrag.getByRole('button', { name: 'Löschen' }).click();
	await ada
		.getByRole('dialog', { name: 'Rückmeldung löschen?' })
		.getByRole('button', { name: 'Löschen' })
		.click();
	await expect(ada.getByText('Rückmeldung gelöscht.')).toBeVisible();
	await ctx.close();
});

test('Rückmeldung (0.57.0): ohne technische Angaben und ohne Bild; Bild nur für System-Admins', async ({
	page,
	request
}, info) => {
	test.skip(info.project.name !== 'pc', 'verändert Daten');
	const text = `Ohne Angaben ${Date.now()}`;
	await anmelden(page, 'ina');
	await page.goto('/neuigkeiten');
	await page.locator('summary', { hasText: 'Konto' }).click();
	await page.getByRole('link', { name: 'Rückmeldung geben' }).click();
	const dialog = page.getByRole('dialog', { name: 'Rückmeldung geben' });
	await dialog.getByText('Ich habe eine Idee').click();
	await dialog.getByLabel('Was wünschst du dir?').fill(text);
	await dialog.getByRole('checkbox', { name: /Technische Angaben mitschicken/ }).uncheck();
	await dialog.getByRole('button', { name: 'Senden' }).click();
	await expect(page.getByRole('dialog', { name: 'Danke, ist angekommen.' })).toBeVisible();

	await anmelden(page, 'ada');
	await page.goto('/verwaltung/rueckmeldungen');
	const eintrag = page.getByRole('listitem').filter({ hasText: text });
	await expect(eintrag).toContainText('Idee');
	await expect(eintrag.getByText('Technische Angaben')).toHaveCount(0);

	const holen = (wer: Person, id: string) =>
		request.get(`/verwaltung/rueckmeldungen/bild/${id}`, {
			headers: { cookie: `__Host-bestand-sitzung=${token(wer)}` },
			maxRedirects: 0
		});
	const unbekannt = '00000000-0000-4000-8000-000000000999';
	expect((await holen('ina', unbekannt)).status()).toBe(403);
	expect((await holen('eva', unbekannt)).status()).toBe(403);
	expect((await holen('ada', unbekannt)).status()).toBe(404);
	expect((await holen('ada', 'kein-uuid')).status()).toBe(404);
});
