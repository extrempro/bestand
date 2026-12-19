import { expect, test } from '@playwright/test';
import { anmelden, BASE, token, type Person } from './helpers';

const A = '/bereich/bereich-a';

const get = (
	request: import('@playwright/test').APIRequestContext,
	wer: Person,
	pfad: string,
	headers: Record<string, string> = {}
) =>
	request.get(pfad, {
		headers: { cookie: `__Host-bestand-sitzung=${token(wer)}`, ...headers },
		maxRedirects: 0
	});

test.describe('Export: Rechte und Inhalt', () => {
	test('Nur lesen darf exportieren; CSV mit BOM, Semikolon und sicheren Kopfzeilen', async ({
		request
	}) => {
		const r = await get(request, 'ina', `${A}/export/teile?status=stock`);
		expect(r.status()).toBe(200);
		expect(r.headers()['content-type']).toBe('text/csv; charset=utf-8');
		expect(r.headers()['content-disposition']).toMatch(
			/^attachment; filename="teile-bereich-a-\d{4}-\d\d-\d\d\.csv"$/
		);
		expect(r.headers()['x-content-type-options']).toBe('nosniff');
		expect(r.headers()['cache-control']).toContain('no-store');
		const text = (await r.body()).toString('utf8');
		expect(text.startsWith('﻿Kennung;Bezeichnung;Art')).toBe(true);
		expect(text).toContain('TL-0001;');
	});

	test('Listen Mengen und Träger; unbekannte Liste 404, fremder Bereich 404', async ({
		request
	}) => {
		expect(await (await get(request, 'tom', `${A}/export/mengen`)).text()).toContain('TL-0100');
		const t = await (await get(request, 'tom', `${A}/export/traeger?wo=aussen`)).text();
		expect(t).toContain('WG-0002');
		expect(t).not.toContain('WG-0001;');
		expect((await get(request, 'tom', `${A}/export/personen`)).status()).toBe(404);
		expect((await get(request, 'ina', '/bereich/bereich-b/export/teile')).status()).toBe(404);
		expect((await get(request, 'ada', `${A}/export/teile`)).status()).toBe(404);
		expect((await get(request, 'tom', `${A}/export/traeger?q=%27%3B--`)).status()).toBe(400);
		// „außerhalb“ und „bereit“ getrennt; Steuerzeichen im Ort kein Serverfehler
		const kennungen = (csv: string) =>
			csv
				.split('\n')
				.slice(1)
				.map((z) => z.split(';')[0])
				.filter(Boolean);
		const bereit = kennungen(
			await (await get(request, 'tom', `${A}/export/traeger?wo=bereit`)).text()
		);
		const aussen = kennungen(t);
		expect(bereit.filter((k) => aussen.includes(k))).toEqual([]);
		expect((await get(request, 'tom', `${A}/export/traeger?ort=%00`)).status()).toBe(200);
	});

	test('Ohne Anmeldung zur Anmeldung; von fremder Seite 403; HEAD 405', async ({ request }) => {
		const ohne = await request.get(`${A}/export/teile`, { maxRedirects: 0 });
		expect(ohne.status()).toBe(303);
		expect(
			(await get(request, 'ina', `${A}/export/teile`, { 'sec-fetch-site': 'cross-site' })).status()
		).toBe(403);
		const head = await request.head(`${A}/export/teile`, {
			headers: { cookie: `__Host-bestand-sitzung=${token('ina')}` },
			maxRedirects: 0
		});
		expect(head.status()).toBe(405);
		expect(BASE.origin).toBeTruthy();
	});
});

test('Knopf in der Teile-Liste lädt die gefilterte CSV', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'Download nur einmal prüfen');
	await anmelden(page, 'ina');
	await page.goto(`${A}/teile?q=Teil%20Eins`);
	// der Export steht unter „⋯“
	await page.getByTitle('Weitere Aktionen').click();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: 'Als CSV exportieren' }).click()
	]);
	expect(download.suggestedFilename()).toMatch(/^teile-bereich-a-.*\.csv$/);
	const inhalt = await (await download.createReadStream()).toArray();
	const text = Buffer.concat(inhalt).toString('utf8');
	expect(text.split('\r\n').filter(Boolean)).toHaveLength(2);
	expect(text).toContain('TL-0001;');
});

test('Export übernimmt den Zustandsfilter „Reparatur nötig“', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'Download nur einmal prüfen');
	await anmelden(page, 'ina');
	await page.goto(`${A}/teile?zustand=reparatur&status=all`);
	const zahl = Number((await page.locator('.anzahl').textContent())?.match(/\d+/)?.[0]);
	await page.getByTitle('Weitere Aktionen').click();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: 'Als CSV exportieren' }).click()
	]);
	const text = Buffer.concat(await (await download.createReadStream()).toArray()).toString('utf8');
	expect(text.split('\r\n').filter(Boolean)).toHaveLength(zahl + 1);
});
