import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const A = '/bereich/bereich-a';

test.describe('Schlagworte: Rechte', () => {
	test('Pflege nur für die Bereichsverwaltung; fremder Bereich 404', async ({ page }) => {
		for (const wer of ['ina', 'max'] as const) {
			await anmelden(page, wer);
			expect((await page.goto(`${A}/einstellungen/schlagworte`))!.status(), wer).toBe(403);
		}
		await anmelden(page, 'eva');
		expect((await page.goto('/bereich/bereich-b/einstellungen/schlagworte'))!.status()).toBe(404);
	});

	test('Vorschlagen: Lesen 403, fremde Herkunft 403, fremder Bereich 404', async ({ request }) => {
		const post = (wer: 'ina' | 'max' | 'eva', pfad: string, extra: Record<string, string> = {}) =>
			request.post(pfad, {
				headers: {
					cookie: `__Host-bestand-sitzung=${token(wer)}`,
					origin: BASE.origin,
					'content-type': 'application/x-www-form-urlencoded',
					...extra
				},
				data: 'schlagwort=Rechte'
			});
		expect((await post('ina', `${A}/schlagworte`)).status()).toBe(403);
		expect(
			(await post('max', `${A}/schlagworte`, { 'sec-fetch-site': 'cross-site' })).status()
		).toBe(403);
		expect((await post('eva', '/bereich/bereich-b/schlagworte')).status()).toBe(404);
		const aktionen = ['gruppe_neu', 'schlagwort_neu', 'schlagwort_aendern', 'zusammenfuehren'];
		for (const a of aktionen) {
			const r = await request.post(`${A}/einstellungen/schlagworte?/${a}`, {
				headers: {
					cookie: `__Host-bestand-sitzung=${token('max')}`,
					origin: BASE.origin,
					'content-type': 'application/x-www-form-urlencoded'
				},
				data: 'name=X'
			});
			expect(r.status(), a).toBe(403);
		}
	});
});

test('Vorschlag übernehmen, Gruppe anlegen, je Gruppe ein Filter in der Liste', async ({
	page,
	request
}, info) => {
	test.skip(info.project.name !== 'pc' && info.project.name !== 'handy', 'verändert Daten');
	const n = `${info.project.name}${info.retry}-${Date.now() % 100_000}`;
	// „Bearbeiten“ schlägt vor (wie beim Erfassen)
	const r = await request.post(`${A}/schlagworte`, {
		headers: {
			cookie: `__Host-bestand-sitzung=${token('max')}`,
			origin: BASE.origin,
			'content-type': 'application/x-www-form-urlencoded'
		},
		form: { schlagwort: `Idee ${n}` }
	});
	expect(r.status()).toBe(200);
	expect(await r.json()).toMatchObject({ label: `Idee ${n}`, vorgeschlagen: true });

	await anmelden(page, 'eva');
	await page.goto(`${A}/einstellungen`);
	await page
		.getByRole('heading', { level: 3, name: /^Schlagworte/ })
		.getByRole('link')
		.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Schlagworte' })).toBeVisible();
	// Gruppe anlegen
	await page.getByLabel('Gruppe anlegen').fill(`Gruppe ${n}`);
	await page.getByRole('button', { name: 'Gruppe anlegen' }).click();
	await expect(page.getByRole('heading', { level: 2, name: `Gruppe ${n}` })).toBeVisible();
	// Vorschlag der Gruppe zuordnen und übernehmen
	const vorschlaege = page.locator('section.vorschlaege');
	// nur die Zeile mit diesem Namen (die Auswahl „Zusammenführen mit“ nennt ihn auch in anderen Zeilen)
	const kopfVon = (t: string) => page.locator('strong', { hasText: t });
	const zeile = vorschlaege.getByRole('listitem').filter({ has: kopfVon(`Idee ${n}`) });
	await expect(zeile).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await zeile.getByLabel('Gruppe').selectOption({ label: `Gruppe ${n}` });
	await zeile.getByRole('button', { name: `Übernehmen Idee ${n}` }).click();
	const gruppe = page.getByRole('region', { name: `Gruppe ${n}` });
	await expect(gruppe.getByRole('listitem').filter({ hasText: `Idee ${n}` })).toBeVisible();
	await expect(vorschlaege.getByRole('listitem').filter({ has: kopfVon(`Idee ${n}`) })).toHaveCount(
		0
	);

	// Liste: eigener Filter je Gruppe
	await page.goto(`${A}/teile`);
	await expect(page.getByLabel(`Gruppe ${n}`)).toBeAttached();
});
