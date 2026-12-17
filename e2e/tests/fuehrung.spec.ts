import { expect, test, type Page } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, type Person } from './helpers';

const fuehrung = (page: Page) => page.locator('dialog.fuehrung');

/** Alle Stationstitel bis zum Ende durchklicken; prüft dabei, dass der Ring auf dem Ziel liegt. */
async function durchklicken(page: Page): Promise<string[]> {
	const schritt = fuehrung(page).locator('.schritt');
	const gesamt = Number((await schritt.textContent())!.match(/von (\d+)/)![1]);
	const titel = [(await fuehrung(page).locator('h2').textContent())!];
	for (let i = 2; i <= gesamt; i++) {
		await fuehrung(page).getByRole('button', { name: 'Weiter' }).click();
		await expect(schritt).toHaveText(`Schritt ${i} von ${gesamt}`);
		titel.push((await fuehrung(page).locator('h2').textContent())!);
		await expect(fuehrung(page).getByRole('button', { name: /^(Weiter|Fertig)$/ })).toBeFocused();
		// der Ring umschließt ein sichtbares Element und liegt im Fenster
		const ring = (await page.locator('.ring').boundingBox())!;
		const sicht = page.viewportSize()!;
		expect(ring, `Schritt ${i}`).not.toBeNull();
		expect(ring.x).toBeGreaterThanOrEqual(0);
		expect(ring.x + ring.width).toBeLessThanOrEqual(sicht.width);
		// hinter dem modalen Dialog ist die Seite inert, daher Lage statt Treffertest
		const mitte = await page.evaluate(
			([x, y]) =>
				[...document.querySelectorAll('[data-fuehrung]')].some((e) => {
					const r = e.getBoundingClientRect();
					return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
				}),
			[ring.x + ring.width / 2, ring.y + ring.height / 2]
		);
		expect(mitte, `Ring auf dem Ziel in Schritt ${i}`).toBe(true);
	}
	return titel;
}

test('Führung beim ersten Anmelden: nicht auf Scan-Seiten, Schritte mit Ziel, danach nicht wieder', async ({
	page
}, info) => {
	await anmelden(page, `neu-${info.project.name}` as Person);

	// Scan-Seite: kein Autostart
	await page.goto('/bereich/bereich-a/scannen/einlagern');
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await expect(fuehrung(page)).not.toBeVisible();

	await page.goto('/bereich/bereich-a/teile');
	const dialog = page.getByRole('dialog', { name: 'Willkommen bei Bestand' });
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Weiter' })).toBeFocused();
	await keineA11yFehler(page);

	const titel = await durchklicken(page);
	expect(titel.length).toBeGreaterThanOrEqual(6);
	expect(titel).not.toContain('Einstellungen');
	expect(titel).not.toContain('Verwaltung');
	expect(titel.at(-1)).toBe('Hilfe und Einstellungen');
	await fuehrung(page).getByRole('button', { name: 'Fertig' }).click();
	await expect(fuehrung(page)).not.toBeVisible();
	// Fokus geht nicht verloren
	await expect(page.locator('[data-fuehrung="konto"]')).toBeFocused();

	// gemerkt: kommt nicht wieder
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await expect(fuehrung(page)).not.toBeVisible();
});

test('Führung neu starten: nur Stationen der eigenen Rolle, Esc beendet mit Fokus', async ({
	page
}) => {
	await anmelden(page, 'ina'); // Nur lesen
	await page.goto('/bereich/bereich-a/teile');
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await expect(fuehrung(page)).not.toBeVisible();

	await page.locator('[data-fuehrung="konto"]').click();
	await page.getByRole('button', { name: 'Führung starten' }).click();
	await expect(fuehrung(page)).toBeVisible();
	const titel = await durchklicken(page);
	expect(titel).not.toContain('Einstellungen');
	expect(titel).not.toContain('Verwaltung');

	await page.keyboard.press('Escape');
	await expect(fuehrung(page)).not.toBeVisible();
	await expect(page.locator('[data-fuehrung="konto"]')).toBeFocused();
});

test('System-Admin sieht die Station Verwaltung', async ({ page }) => {
	await anmelden(page, 'ada'); // ohne Rolle in Bereich A
	await page.goto('/benachrichtigungen');
	await expect(page.locator('html')).toHaveAttribute('data-bereit');
	await page.locator('[data-fuehrung="konto"]').click();
	await page.getByRole('button', { name: 'Führung starten' }).click();
	expect(await durchklicken(page)).toContain('Verwaltung');
});

test('/fuehrung: ohne Anmeldung 401, fremde Herkunft 403', async ({ request }) => {
	const ohne = await request.post('/fuehrung', { headers: { origin: BASE.origin } });
	expect(ohne.status()).toBe(401);
	const fremd = await request.post('/fuehrung', {
		headers: { origin: 'https://example.com', 'content-type': 'text/plain' },
		data: 'x'
	});
	expect(fremd.status()).toBe(403);
});
