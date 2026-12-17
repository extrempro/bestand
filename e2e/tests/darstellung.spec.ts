import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, token } from './helpers';

const html = (page: import('@playwright/test').Page) => page.locator('html');
const hintergrund = (page: import('@playwright/test').Page) =>
	page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

// max zurück auf „Automatisch“, auch wenn der Test abbricht (andere Tests nutzen max)
test.afterEach(async ({ request }) => {
	await request.post('/darstellung', {
		headers: {
			cookie: `__Host-bestand-sitzung=${token('max')}`,
			origin: BASE.origin,
			'content-type': 'application/x-www-form-urlencoded'
		},
		data: 'darstellung=auto',
		maxRedirects: 0
	});
});

test('Darstellung im Konto: dunkel, hell, automatisch – sofort und nach dem Neuladen', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc', 'verändert das Konto');
	await anmelden(page, 'max');
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/benachrichtigungen');
	await expect(html(page)).toHaveAttribute('data-bereit');
	const hell = await hintergrund(page);

	const waehlen = async (name: string) => {
		// Menü bleibt nach der Wahl offen, damit man die Wirkung sieht
		if ((await page.locator('details.konto').getAttribute('open')) === null)
			await page.locator('summary', { hasText: 'Konto' }).click();
		await page.getByRole('button', { name, exact: true }).click();
	};
	await waehlen('Dunkel');
	await expect(html(page)).toHaveAttribute('data-darstellung', 'dunkel');
	await expect(page.getByRole('button', { name: 'Dunkel', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	const dunkel = await hintergrund(page);
	expect(dunkel).not.toBe(hell);
	await keineA11yFehler(page);
	// Server schreibt die Darstellung in die Seite
	await page.reload();
	await expect(html(page)).toHaveAttribute('data-darstellung', 'dunkel');
	expect(await hintergrund(page)).toBe(dunkel);

	// Hell gilt auch, wenn das System dunkel ist
	await page.emulateMedia({ colorScheme: 'dark' });
	await waehlen('Hell');
	await expect(html(page)).toHaveAttribute('data-darstellung', 'hell');
	expect(await hintergrund(page)).toBe(hell);

	// Automatisch folgt dem System
	await waehlen('Automatisch');
	await expect(html(page)).toHaveAttribute('data-darstellung', 'auto');
	expect(await hintergrund(page)).toBe(dunkel);
	await page.emulateMedia({ colorScheme: 'light' });
	expect(await hintergrund(page)).toBe(hell);
});

test('Darstellung: ohne JavaScript zurück zur Seite; nur bekannte Werte; nur eigene Herkunft', async ({
	request
}) => {
	const post = (data: string, origin = BASE.origin) =>
		request.post('/darstellung', {
			headers: {
				cookie: `__Host-bestand-sitzung=${token('ina')}`,
				origin,
				'content-type': 'application/x-www-form-urlencoded'
			},
			data,
			maxRedirects: 0
		});
	const ok = await post('darstellung=auto&zurueck=%2Fneuigkeiten');
	expect(ok.status()).toBe(303);
	expect(ok.headers()['location']).toBe('/neuigkeiten');
	const fremdesZiel = await post('darstellung=auto&zurueck=%2F%2Fexample.com');
	expect(fremdesZiel.headers()['location']).toBe('/');
	expect((await post('darstellung=lila')).status()).toBe(400);
	expect((await post('darstellung=auto', 'https://example.com')).status()).toBe(403);
	const ohne = await request.post('/darstellung', {
		headers: { origin: BASE.origin, 'content-type': 'application/x-www-form-urlencoded' },
		data: 'darstellung=dunkel',
		maxRedirects: 0
	});
	expect(ohne.status()).toBe(401);
});
