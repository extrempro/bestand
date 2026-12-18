import { deflateSync, crc32 } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { anmelden, fotoWaehlen, keineA11yFehler, nichtZuBreit } from './helpers';

const A = '/bereich/bereich-a';
/** je Geräteprofil ein eigenes Teil, damit sich die Läufe nicht stören */
const TEIL: Record<string, string> = {
	pc: 'TL-0021',
	tablet: 'TL-0022',
	handy: 'TL-0023',
	handscanner: 'TL-0024'
};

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
	const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 0x80)]);
	const raw = Buffer.concat(Array.from({ length: h }, () => row));
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', ihdr),
		chunk('IDAT', deflateSync(raw)),
		chunk('IEND', Buffer.alloc(0))
	]);
}
const FOTO = { name: 'teil.png', mimeType: 'image/png', buffer: png(64, 48) };
const PDF = { name: 'liste.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n') };

async function zumTeil(page: Page, code: string) {
	await page.goto(`${A}/teile?q=${code}`);
	await page
		.getByRole('main')
		.getByRole('link', { name: new RegExp(`Teil ${Number(code.slice(3))}\\b`) })
		.first()
		.click();
	await expect(page.getByRole('heading', { level: 1, name: new RegExp(code) })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
}

test('Dateiwahl: wählen, Fehler am Gerät, entfernen, hochladen', async ({ page }, info) => {
	await anmelden(page, 'max');
	await zumTeil(page, TEIL[info.project.name]);
	await page.getByText('Foto hinzufügen').click();
	const gruppe = page.getByRole('group', { name: 'Foto' });
	await expect(gruppe.getByRole('button', { name: 'Foto wählen' })).toBeVisible();
	// „Foto aufnehmen“ nur mit Touchbedienung
	await expect(gruppe.getByRole('button', { name: 'Foto aufnehmen' })).toHaveCount(
		info.project.name === 'pc' ? 0 : 1
	);
	// das rohe Dateifeld ist nicht bedienbar sichtbar
	await expect(page.locator('#foto')).toHaveAttribute('aria-hidden', 'true');
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.emulateMedia({ colorScheme: 'dark' });
	await keineA11yFehler(page);
	await page.emulateMedia({ colorScheme: 'light' });

	// ohne Foto absenden: Fehler vom Server am Feld, Fokus auf den Knopf, der ihn nennt
	await page.getByRole('button', { name: 'Hochladen' }).click();
	await expect(page.getByText('Bitte ein Foto wählen.')).toBeVisible();
	const waehlen = gruppe.getByRole('button', { name: 'Foto wählen' });
	await expect(waehlen).toBeFocused();
	await expect(waehlen).toHaveAccessibleDescription(/Bitte ein Foto wählen\./);
	// Inhalt ist kein Bild: nur der Server merkt es; danach neue Wahl blendet den Fehler aus
	await fotoWaehlen(page, {
		name: 'falsch.png',
		mimeType: 'image/png',
		buffer: Buffer.from('kein bild')
	});
	await page.getByRole('button', { name: 'Hochladen' }).click();
	await expect(page.getByText(/Nur Fotos/)).toBeVisible();
	await fotoWaehlen(page, FOTO, 'Anderes Foto');
	await expect(page.getByText(/Nur Fotos/)).toHaveCount(0);
	await gruppe.getByRole('button', { name: 'Entfernen' }).click();

	// falscher Typ: Fehler schon auf dem Gerät, Fokus auf „Anderes Foto“
	await fotoWaehlen(page, PDF);
	await expect(page.getByRole('alert').filter({ hasText: 'kein Foto' })).toBeVisible();
	await expect(gruppe.getByRole('button', { name: 'Anderes Foto' })).toBeFocused();
	expect(await page.locator('#foto').evaluate((i: HTMLInputElement) => i.files?.length)).toBe(0);
	await keineA11yFehler(page);

	// passendes Foto: Vorschau mit Name und Größe
	await fotoWaehlen(page, FOTO, 'Anderes Foto');
	await expect(gruppe.getByText('teil.png')).toBeVisible();
	await expect(gruppe.getByText(/KB · bereit/)).toBeVisible();
	expect(await page.locator('#foto').evaluate((i: HTMLInputElement) => i.files?.length)).toBe(1);

	// entfernen: zurück zur Auswahl, Fokus auf „Foto wählen“
	await gruppe.getByRole('button', { name: 'Entfernen' }).click();
	await expect(gruppe.getByRole('button', { name: 'Foto wählen' })).toBeFocused();
	expect(await page.locator('#foto').evaluate((i: HTMLInputElement) => i.files?.length)).toBe(0);

	// hochladen: danach ist die Auswahl wieder leer
	await fotoWaehlen(page, FOTO);
	await page.getByRole('button', { name: 'Hochladen' }).click();
	await expect(page.getByText('Foto hochgeladen; es wird gleich angezeigt.')).toBeVisible();
	await expect(gruppe.getByRole('button', { name: 'Foto wählen' })).toBeVisible();
});

test('Dateiwahl: Ziehen und Ablegen am PC', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'Ziehen nur am PC');
	await anmelden(page, 'max');
	await page.goto(`${A}/teile/neu`);
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await expect(page.getByText('oder hierher ziehen')).toBeVisible();
	await page.locator('.ablage').evaluate(
		(el, bytes) => {
			const dt = new DataTransfer();
			dt.items.add(new File([new Uint8Array(bytes)], 'gezogen.png', { type: 'image/png' }));
			el.dispatchEvent(
				new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })
			);
		},
		[...FOTO.buffer]
	);
	await expect(page.getByText('gezogen.png')).toBeVisible();
	expect(await page.locator('#foto').evaluate((i: HTMLInputElement) => i.files?.[0]?.name)).toBe(
		'gezogen.png'
	);
	// abgelegtes Foto zählt als Eingabe: Verlassen fragt nach
	await page.getByRole('navigation', { name: 'Pfad' }).getByRole('link').first().click();
	await expect(page.getByRole('dialog', { name: 'Seite verlassen?' })).toBeVisible();
	await page.getByRole('button', { name: 'Bleiben' }).click();
	// mehrere Dateien: nur die erste, mit Hinweis
	await page.getByRole('button', { name: 'Entfernen' }).click();
	await page.locator('.ablage').evaluate(
		(el, bytes) => {
			const dt = new DataTransfer();
			dt.items.add(new File([new Uint8Array(bytes)], 'erste.png', { type: 'image/png' }));
			dt.items.add(new File([new Uint8Array(bytes)], 'zweite.png', { type: 'image/png' }));
			el.dispatchEvent(
				new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })
			);
		},
		[...FOTO.buffer]
	);
	await expect(page.getByText('erste.png')).toBeVisible();
	await expect(page.getByText('nur die erste wird genommen')).toBeVisible();
});

test('Dateiwahl ohne JavaScript: das Dateifeld funktioniert', async ({ browser }, info) => {
	test.skip(info.project.name !== 'pc', 'einmal reicht');
	const ctx = await browser.newContext({ javaScriptEnabled: false });
	const page = await ctx.newPage();
	await anmelden(page, 'max');
	await page.goto(`${A}/teile/neu`);
	await expect(page.getByLabel('Foto (optional)')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Foto wählen' })).toHaveCount(0);
	await ctx.close();
});

test('Dateiwahl: „Foto aufnehmen“ legt das Foto ins Formular (Touch)', async ({ page }, info) => {
	test.skip(info.project.name === 'pc', 'nur mit Touchbedienung');
	await anmelden(page, 'max');
	await page.goto(`${A}/teile/neu`);
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await fotoWaehlen(page, FOTO, 'Foto aufnehmen');
	await expect(page.getByText('teil.png')).toBeVisible();
	expect(await page.locator('#foto').evaluate((i: HTMLInputElement) => i.files?.[0]?.name)).toBe(
		'teil.png'
	);
	await page.getByRole('navigation', { name: 'Pfad' }).getByRole('link').first().click();
	await expect(page.getByRole('dialog', { name: 'Seite verlassen?' })).toBeVisible();
});
