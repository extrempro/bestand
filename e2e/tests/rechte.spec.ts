import { expect, test } from '@playwright/test';
import { anmelden, BASE, token } from './helpers';

test.describe('Rechte und Bereichstrennung', () => {
	test('ohne Anmeldung zur Anmeldeseite, mit Rücksprungziel', async ({ page }) => {
		await page.goto('/verwaltung/rollen');
		await expect(page).toHaveURL(/\/anmelden\?ziel=%2Fverwaltung%2Frollen$/);
	});

	test('fremder Bereich: 404, unbekannter Bereich: 404', async ({ page }) => {
		await anmelden(page, 'ina');
		expect((await page.goto('/bereich/bereich-b'))!.status()).toBe(404);
		expect((await page.goto('/bereich/gibt-es-nicht'))!.status()).toBe(404);
		expect((await page.goto('/bereich/..%2Fverwaltung'))!.status()).toBe(404);
	});

	test('Bereichswahl zeigt nur eigene Bereiche', async ({ page }) => {
		await anmelden(page, 'ina');
		await page.goto('/');
		await expect(page.getByRole('link', { name: 'Bereich A' }).first()).toBeVisible();
		await expect(page.getByRole('link', { name: 'Bereich B' })).toHaveCount(0);
	});

	test('System-Admin ohne Bereichsrolle sieht keinen Bereich', async ({ page }) => {
		await anmelden(page, 'ada');
		expect((await page.goto('/bereich/bereich-a'))!.status()).toBe(404);
	});

	test('Verwaltung ohne System-Admin: 403, auch für Aktionen', async ({ page, request }) => {
		await anmelden(page, 'max');
		for (const pfad of [
			'/verwaltung',
			'/verwaltung/bereiche',
			'/verwaltung/rollen',
			'/verwaltung/protokoll',
			'/verwaltung/terminplan',
			'/verwaltung/betrieb'
		]) {
			expect((await page.goto(pfad))!.status(), pfad).toBe(403);
		}
		const antwort = await request.post('/verwaltung/bereiche/neu', {
			headers: {
				cookie: `__Host-bestand-sitzung=${token('max')}`,
				origin: BASE.origin,
				'content-type': 'application/x-www-form-urlencoded'
			},
			data: 'name=Fremd&slug=fremd'
		});
		expect(antwort.status()).toBe(403); // Umstieg von Gruppen (0.61.0): nicht umkehrbar, nur System-Admins
		for (const aktion of ['uebernehmen', 'entfernen']) {
			const r = await request.post(`/verwaltung/rollen?/${aktion}`, {
				headers: {
					cookie: `__Host-bestand-sitzung=${token('max')}`,
					origin: BASE.origin,
					'content-type': 'application/x-www-form-urlencoded'
				},
				data: 'id=00000000-0000-4000-8000-000000000000'
			});
			expect(r.status(), aktion).toBe(403);
			const ohne = await request.post(`/verwaltung/rollen?/${aktion}`, {
				headers: { origin: BASE.origin, 'content-type': 'application/x-www-form-urlencoded' },
				data: ''
			});
			expect(ohne.status(), aktion).toBe(401);
		}
	});

	test('Formulare ohne Anmeldung: 401, fremde Herkunft: abgelehnt', async ({ request }) => {
		const ohne = await request.post('/verwaltung/bereiche/neu', {
			headers: { origin: BASE.origin, 'content-type': 'application/x-www-form-urlencoded' },
			data: 'name=X&slug=x'
		});
		expect(ohne.status()).toBe(401);
		const fremd = await request.post('/verwaltung/bereiche/neu', {
			headers: {
				cookie: `__Host-bestand-sitzung=${token('ada')}`,
				origin: 'https://fremd.example',
				'content-type': 'application/x-www-form-urlencoded'
			},
			data: 'name=Fremd&slug=fremd'
		});
		expect(fremd.status()).toBe(403);
	});

	test('Sicherheits-Header und kein Cache für angemeldete Seiten', async ({ page }) => {
		await anmelden(page, 'ina');
		const antwort = (await page.goto('/'))!;
		const h = antwort.headers();
		expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
		expect(h['content-security-policy']).toContain("script-src 'self'");
		expect(h['x-content-type-options']).toBe('nosniff');
		expect(h['x-frame-options']).toBe('DENY');
		expect(h['cache-control']).toBe('private, no-store');
	});

	test('Rücksprungziel nach außen wird verworfen', async ({ page }) => {
		await anmelden(page, 'max');
		await page.goto('/anmelden?ziel=//fremd.example/x');
		await expect(page).toHaveURL(new RegExp(`^${BASE.origin}/$`));
	});
});
