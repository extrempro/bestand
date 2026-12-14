import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler } from './helpers';

test('Manifest und Icons ohne Anmeldung abrufbar', async ({ request }) => {
	const m = await request.get('/manifest.webmanifest');
	expect(m.status()).toBe(200);
	const json = await m.json();
	expect(json).toMatchObject({ name: 'Bestand', start_url: '/', display: 'standalone' });
	for (const i of json.icons as { src: string }[]) {
		const r = await request.get(i.src);
		expect(r.status(), i.src).toBe(200);
		expect(r.headers()['content-type']).toBe('image/png');
	}
	expect((await request.get('/service-worker.js')).status()).toBe(200);
	// Unter /_app/ sind nur Build-Dateien frei, alles andere braucht eine Sitzung
	// (SvelteKit verpackt die Weiterleitung für Remote-Pfade als JSON)
	const remote = await request.get('/_app/remote/abc/def', { maxRedirects: 0 });
	expect(await remote.json()).toMatchObject({
		type: 'redirect',
		location: expect.stringMatching(/^\/anmelden/)
	});
	expect((await request.get('/_app/version.json')).status()).toBe(200);
	// Keine Pfadtricks über die Icon-Ausnahme
	expect((await request.get('/icons/../bereich/bereich-a', { maxRedirects: 0 })).status()).not.toBe(
		200
	);
});

test('Service Worker speichert nur Build-Dateien, nie Seiten, Daten oder Exporte', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc', 'einmal prüfen');
	await anmelden(page, 'max');
	await page.goto('/bereich/bereich-a');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.reload();
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
	// Seiten, Liste, Foto-Route und Export über den Service Worker abrufen
	await page.goto('/bereich/bereich-a/teile');
	await page.goto('/bereich/bereich-a/teile/00000000-0000-4000-8000-000000000211');
	await page.evaluate(async () => {
		await fetch('/bereich/bereich-a/export/mengen');
		await fetch('/bereich/bereich-a/teile?q=TL');
	});
	const inhalt = await page.evaluate(async () => {
		const out: string[] = [];
		for (const k of await caches.keys()) {
			for (const r of await (await caches.open(k)).keys())
				out.push(`${k} ${new URL(r.url).pathname}${new URL(r.url).search}`);
		}
		return out;
	});
	expect(inhalt.length).toBeGreaterThan(5);
	for (const e of inhalt) {
		const [cache, pfad] = e.split(' ');
		expect(cache).toMatch(/^bestand-build-/);
		expect(pfad, e).toMatch(
			/^\/(_app\/immutable\/|_app\/version\.json$|favicon\.svg$|manifest\.webmanifest$|offline\.(html|css)$|icons\/[a-z0-9-]+\.png$)/
		);
		expect(pfad).not.toContain('?');
	}
});

test('Ohne Verbindung: Offline-Seite statt Fehler', async ({ page, context }, info) => {
	test.skip(
		info.project.name !== 'pc' && info.project.name !== 'handscanner',
		'zwei Profile reichen'
	);
	await anmelden(page, 'tom');
	await page.goto('/bereich/bereich-a');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.reload();
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
	await context.setOffline(true);
	// Seitenwechsel in der App: deutscher Hinweis statt „Internal Error“
	await page.getByRole('link', { name: 'Scannen' }).first().click();
	await expect(page.getByRole('heading', { level: 1, name: 'Keine Verbindung' })).toBeVisible();
	await expect(page.getByText('Internal Error')).toHaveCount(0);
	await keineA11yFehler(page);
	// Neues Laden: Offline-Seite aus dem Cache mit strengen Headern
	const antwort = await page.goto('/bereich/bereich-a/scannen');
	await expect(page.getByRole('heading', { level: 1, name: 'Keine Verbindung' })).toBeVisible();
	expect(antwort?.headers()['content-security-policy']).toContain("script-src 'none'");
	expect(antwort?.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
	await keineA11yFehler(page);
	await context.setOffline(false);
	await page.getByRole('link', { name: 'Erneut versuchen' }).click();
	await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Keine Verbindung');
});
