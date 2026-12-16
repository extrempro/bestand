import { expect, test, type Page } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const A = '/bereich/bereich-a';
const S = `${A}/scannen`;

/** Simulates a hand scanner: types the code and finishes with Enter. */
async function scan(page: Page, code: string) {
	const feld = page.locator('#scan');
	await expect(feld).toBeEditable();
	await feld.fill(code);
	await feld.press('Enter');
}

async function handscanner(page: Page) {
	await page.getByRole('button', { name: 'Handscanner' }).click();
	await expect(page.getByRole('button', { name: 'Handscanner' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.locator('#scan')).toBeFocused();
}

const letzter = (page: Page) => page.locator('.letzter');

test.describe('Scannen: Rechte und Bereichstrennung', () => {
	test('Nur lesen: kein Menüpunkt, Seiten 403', async ({ page }) => {
		await anmelden(page, 'ina');
		await page.goto(`${A}/teile`);
		await expect(page.getByRole('link', { name: 'Scannen' })).toHaveCount(0);
		expect((await page.goto(S))!.status()).toBe(403);
		expect((await page.goto(`${S}/einlagern`))!.status()).toBe(403);
	});

	test('Transport: nur Ein- und Auslagern; unbekannte Aufgabe 404; fremder Bereich 404', async ({
		page
	}) => {
		await anmelden(page, 'tom');
		await page.goto(S);
		await expect(page.getByRole('link', { name: /Einlagern/ })).toBeVisible();
		await expect(page.getByRole('link', { name: /Auslagern/ })).toBeVisible();
		await expect(page.getByRole('link', { name: /Beladen/ })).toHaveCount(0);
		for (const a of ['beladen', 'alles', 'status']) {
			expect((await page.goto(`${S}/${a}`))!.status(), a).toBe(403);
		}
		expect((await page.goto(`${S}/gibtsnicht`))!.status()).toBe(404);
		expect((await page.goto('/bereich/bereich-b/scannen'))!.status()).toBe(404);
	});

	test('Aktionen: falsche Rolle 403, falsche Aufgabe abgelehnt, fremder Origin 403', async ({
		request
	}) => {
		const post = (wer: 'ina' | 'tom' | 'max', pfad: string, data: string, origin = BASE.origin) =>
			request.post(pfad, {
				headers: {
					cookie: `__Host-bestand-sitzung=${token(wer)}`,
					origin,
					'content-type': 'application/x-www-form-urlencoded'
				},
				data,
				maxRedirects: 0
			});
		expect((await post('ina', `${S}/einlagern?/erkennen`, 'code=WG-0001')).status()).toBe(403);
		expect((await post('tom', `${S}/status?/status`, 'item=x&status=out')).status()).toBe(403);
		expect((await post('tom', `${S}/einlagern?/beladen`, 'item=x&carrier=y')).status()).not.toBe(
			200
		);
		expect(
			(await post('max', '/bereich/bereich-b/scannen/einlagern?/erkennen', 'code=WG-0001')).status()
		).not.toBe(200);
		expect(
			(
				await post('tom', `${S}/einlagern?/erkennen`, 'code=WG-0001', 'https://evil.example.com')
			).status()
		).toBe(403);
		const zuLang = await post('tom', `${S}/einlagern?/erkennen`, `code=${'W'.repeat(500)}`);
		expect(zuLang.status()).toBe(404);
		expect(await zuLang.text()).toContain('Unbekannt');
	});
});

test.describe('Scannen: Abläufe', () => {
	test('Übersicht und Aufgaben barrierefrei, nicht zu breit', async ({ page }) => {
		await anmelden(page, 'max');
		await page.goto(S);
		await expect(page.getByRole('heading', { level: 1, name: 'Scannen' })).toBeVisible();
		// jede Kachel sagt, wozu die Aufgabe dient, und den Ablauf
		const einlagern = page.getByRole('link', { name: /^Einlagern/ });
		await expect(einlagern).toContainText('in ein Fach im Lager stellen');
		await expect(einlagern).toContainText('Ablauf:');
		await keineA11yFehler(page);
		await nichtZuBreit(page);
		for (const a of ['einlagern', 'auslagern', 'beladen', 'alles', 'status']) {
			await page.goto(`${S}/${a}`);
			await handscanner(page);
			await keineA11yFehler(page);
			await nichtZuBreit(page);
		}
	});

	test('Unbekannter Code wird rot gemeldet, Feld behält den Fokus', async ({ page }) => {
		await anmelden(page, 'tom');
		await page.goto(`${S}/einlagern`);
		await handscanner(page);
		await scan(page, 'XX-9999');
		await expect(letzter(page)).toContainText('XX-9999: Unbekannt');
		await expect(letzter(page)).toHaveClass(/fehler/);
		await expect(page.locator('#scan')).toBeFocused();
		await expect(page.locator('#scan')).toHaveValue('');
	});

	test('Einlagern mit Rückfrage, dann Auslagern (Transport)', async ({ page }, info) => {
		test.skip(info.project.name !== 'pc' && info.project.name !== 'handscanner', 'verändert Daten');
		const [traeger, fach] = info.project.name === 'pc' ? ['WH-0001', '3A3'] : ['WH-0002', '3A2'];
		await anmelden(page, 'tom');
		await page.goto(`${S}/einlagern`);
		await handscanner(page);
		await scan(page, traeger);
		await expect(page.getByText(`Fach für ${traeger} scannen`).first()).toBeVisible();
		await scan(page, fach.toLowerCase());
		await expect(letzter(page)).toContainText('Eingelagert in');
		await expect(letzter(page)).toHaveClass(/ok/);

		// The large carrier does not fit next to the half one without overfilling.
		await scan(page, 'WG-0008');
		await scan(page, fach);
		const dialog = page.getByRole('alertdialog', { name: 'Fach überbelegen?' });
		await expect(dialog).toBeVisible();
		await keineA11yFehler(page);
		await dialog.getByRole('button', { name: 'Abbrechen' }).click();
		await expect(dialog).toHaveCount(0);

		await page.goto(`${S}/auslagern`);
		await handscanner(page);
		await scan(page, traeger);
		await expect(page.getByRole('region', { name: 'Aktuell: Träger' })).toContainText(`Fach 03 A`);
		await page.getByRole('button', { name: 'Bereitstellung' }).click();
		await expect(letzter(page)).toContainText('Ausgelagert');
		await page.goto(`${A}/lager?q=${traeger}`);
		await expect(page.getByText(/Bereitstellung/).first()).toBeVisible();
	});

	test('Beladen und als bereit melden; Status setzen', async ({ page }, info) => {
		test.skip(info.project.name !== 'pc' && info.project.name !== 'handscanner', 'verändert Daten');
		const pc = info.project.name === 'pc';
		const [traeger, teil, status] = pc
			? ['WH-0003', 'TL-0020', 'TL-0022']
			: ['WH-0004', 'TL-0021', 'TL-0023'];
		await anmelden(page, 'max');
		await page.goto(`${S}/beladen`);
		await handscanner(page);
		await scan(page, traeger);
		await scan(page, teil);
		await expect(letzter(page)).toContainText(`${teil} geladen`);
		await scan(page, teil);
		await expect(letzter(page)).toContainText('liegt schon darauf');
		await page.getByRole('button', { name: 'Fertig: bereit zum Einlagern' }).click();
		await expect(letzter(page)).toContainText('Bereit zum Einlagern');
		await page.goto(`${A}/teile?q=${teil}`);
		await expect(
			page.locator('[data-eintrag]:visible').filter({ hasText: `auf ${traeger}` })
		).toBeVisible();

		await page.goto(`${S}/status`);
		await handscanner(page);
		await scan(page, status);
		await expect(letzter(page)).toContainText('Erst den Status');
		await page.getByRole('button', { name: 'außer Haus' }).click();
		await scan(page, status);
		await expect(letzter(page)).toContainText(`${status}: Status gesetzt`);
	});

	test('Person wechseln meldet ab', async ({ page }) => {
		// Logging out deletes the session, so a fresh one from the emergency access would be needed;
		// here only the form target is checked, the logout itself is covered in anmeldung.spec.
		await anmelden(page, 'tom');
		await page.goto(`${S}/einlagern`);
		const knopf = page.getByRole('button', { name: 'Person wechseln' });
		await expect(knopf).toBeVisible();
		await expect(page.locator('form:has(button:text("Person wechseln"))')).toHaveAttribute(
			'action',
			'/abmelden'
		);
	});
});
