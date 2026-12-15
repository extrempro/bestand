import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

const C = '/bereich/bereich-c';

test.describe('Profile schalten Funktionen', () => {
	test('Bereich ohne Träger: keine Träger-Funktionen in Navigation, Übersicht und Scannen', async ({
		page
	}) => {
		await anmelden(page, 'ida');
		await page.goto(C);
		await expect(page.getByRole('heading', { level: 1, name: 'Bereich C' })).toBeVisible();
		const kacheln = page.locator('.kacheln');
		await expect(kacheln.getByText('Auslastung')).toHaveCount(0);
		await expect(kacheln.getByText('Träger im Bereich')).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Transporte' })).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Träger', exact: true })).toHaveCount(0);
		await keineA11yFehler(page);
		await nichtZuBreit(page);

		await page.goto(`${C}/scannen`);
		await expect(page.getByText('Status setzen')).toBeVisible();
		await expect(page.getByText('Einlagern')).toHaveCount(0);
		await expect(page.getByText('Alles in einem')).toHaveCount(0);

		await page.goto(`${C}/teile/neu`);
		await expect(page.getByLabel('Ort: Fach')).toBeVisible();
	});

	test('Träger-Seiten und -Aktionen antworten mit 404', async ({ request }) => {
		const headers = { cookie: `__Host-bestand-sitzung=${token('ida')}` };
		for (const pfad of [
			'traeger',
			'auslastung',
			'transporte',
			'transporte/neu',
			'stapler',
			'scannen/einlagern'
		]) {
			const r = await request.get(`${BASE.origin}${C}/${pfad}`, { headers, maxRedirects: 0 });
			expect(r.status(), pfad).toBe(404);
		}
		const post = await request.post(`${BASE.origin}${C}/transporte/neu`, {
			headers: { ...headers, origin: BASE.origin },
			form: { k: 'X' },
			maxRedirects: 0
		});
		expect(post.status()).toBe(404);
	});
});
