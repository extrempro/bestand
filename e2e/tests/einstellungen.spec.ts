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
		expect((await page.goto(`${A}/einstellungen`))!.status()).toBe(403);
		await anmelden(page, 'eva');
		expect((await page.goto('/bereich/bereich-b/einstellungen'))!.status()).toBe(404);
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
		for (const wer of ['ina', 'tom'] as const) {
			const r = await post(wer, `${A}/einstellungen?/katalog_neu`, 'katalog=tag&eintraege=X');
			expect(r.status(), wer).toBe(403);
		}
		const fremd = await post(
			'eva',
			'/bereich/bereich-b/einstellungen?/katalog_neu',
			'katalog=place&eintraege=X'
		);
		expect(fremd.status()).toBe(404);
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
	// Gruppen nach Zweck, jede mit Überschrift
	for (const g of ['Erfassen', 'Wohin es geht', 'Belege und Mails', 'Bezeichnungen']) {
		await expect(page.getByRole('heading', { level: 2, name: g })).toBeVisible();
	}

	const abschnitt = (titel: RegExp) =>
		page.locator('details.abschnitt').filter({ has: page.locator('summary', { hasText: titel }) });
	const arten = abschnitt(/^Arten/);
	if (!(await arten.evaluate((d) => (d as HTMLDetailsElement).open))) {
		await arten.locator('> summary').click();
	}
	await page.locator('#art-name').fill(`Art ${n}`);
	await page.locator('#art-vs').fill('WG');
	await page.getByRole('button', { name: 'Art anlegen' }).click();
	await expect(page.getByRole('alert')).toContainText('nutzen schon Träger');
	await page.locator('#art-name').fill(`Art ${n}`);
	await page.locator('#art-vs').fill(vs);
	// Vorschau zeigt die erste Kennung vor dem Anlegen
	await expect(arten.locator('.kennung-vorschau')).toContainText(`${vs}-0001`);
	await page.locator('#art-st').selectOption('3');
	await expect(arten.locator('.kennung-vorschau')).toContainText(`${vs}-001`);
	await page.locator('#art-st').selectOption('4');
	// Erklärung „i“ lässt sich öffnen und mit Esc schließen
	const iKnopf = arten.getByRole('button', { name: 'Erklärung zu Aufbau der Kennung' });
	await iKnopf.click();
	await expect(iKnopf).toHaveAttribute('aria-expanded', 'true');
	await expect(arten.getByText('lässt sich nach dem Anlegen nicht mehr ändern')).toBeVisible();
	await keineA11yFehler(page);
	await iKnopf.press('Escape');
	await expect(iKnopf).toHaveAttribute('aria-expanded', 'false');
	await expect(iKnopf).toBeFocused();
	// Tab führt zu „Mehr im Handbuch“ in der Blase; Tab weiter und Klick daneben schließen sie
	await iKnopf.click();
	await iKnopf.press('Tab');
	const mehr = arten.getByRole('link', { name: /Mehr im Handbuch/ });
	await expect(mehr).toBeFocused();
	await expect(iKnopf).toHaveAttribute('aria-expanded', 'true');
	await mehr.press('Tab');
	await expect(iKnopf).toHaveAttribute('aria-expanded', 'false');
	await iKnopf.click();
	await page.getByRole('heading', { level: 1 }).click();
	await expect(iKnopf).toHaveAttribute('aria-expanded', 'false');
	await page.getByRole('button', { name: 'Art anlegen' }).click();
	await expect(page.getByRole('status')).toContainText('Art angelegt.');
	await expect(page.getByText(`${vs}-0001`)).toBeVisible();

	const orte = abschnitt(/^Orte außerhalb/);
	await orte.locator('> summary').click();
	await page.locator('#k-neu-place').fill(`Ort ${n}`);
	await orte.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(page.getByRole('status')).toContainText('1 hinzugefügt');
	await keineA11yFehler(page);
	await nichtZuBreit(page);

	await page.goto(`${A}/lager?q=1a1`);
	await expect(
		page.getByLabel('Wohin für WG-0001').locator('option', { hasText: `Ort ${n}` })
	).toHaveCount(1);
});
