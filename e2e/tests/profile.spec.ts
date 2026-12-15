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
		// Aktion mit höherer Rolle (Einrichten): ebenfalls 404, nicht 403
		const serie = await request.post(`${BASE.origin}${C}/traeger?/serie`, {
			headers: { ...headers, origin: BASE.origin },
			form: { x: '1' },
			maxRedirects: 0
		});
		expect(serie.status()).toBe(404);
		// Träger auch nicht über Export, Etiketten und Merklisten
		for (const pfad of [
			'export/traeger',
			'etiketten?q=WG',
			'etiketten?traeger=00000000-0000-4000-8000-000000000001'
		]) {
			const r = await request.get(`${BASE.origin}${C}/${pfad}`, { headers, maxRedirects: 0 });
			expect(r.status(), pfad).toBe(404);
		}
		const merken = await request.post(`${BASE.origin}${C}/merklisten?/merken`, {
			headers: { ...headers, origin: BASE.origin },
			form: { art: 'traeger', ziel: '00000000-0000-4000-8000-000000000001' },
			maxRedirects: 0
		});
		expect(merken.status()).toBe(404);
	});

	test('ungültige Kennung eines Teils ergibt 404', async ({ request }) => {
		const r = await request.get(`${BASE.origin}${C}/teile/x`, {
			headers: { cookie: `__Host-bestand-sitzung=${token('ida')}` }
		});
		expect(r.status()).toBe(404);
	});
});

test.describe('Öffentliche Pfade', () => {
	test('große Anfragen an die Anmeldung werden nicht eingelesen; Weiterleitung mit Headern', async ({
		request
	}) => {
		const r = await request.post(`${BASE.origin}/anmelden/notfall`, {
			headers: { origin: BASE.origin, 'content-type': 'application/x-www-form-urlencoded' },
			data: 'kennung=x&passwort=' + 'a'.repeat(20000),
			maxRedirects: 0
		});
		expect(r.status()).toBe(413);
		const w = await request.get(`${BASE.origin}/`, { maxRedirects: 0 });
		expect(w.status()).toBe(303);
		expect(w.headers()['x-content-type-options']).toBe('nosniff');
		expect(w.headers()['strict-transport-security']).toBeTruthy();
	});
});
