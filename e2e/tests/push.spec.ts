import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { anmelden, BASE, keineA11yFehler, nichtZuBreit, token } from './helpers';

function sub(endpoint: string) {
	const p = randomBytes(65);
	p[0] = 4;
	return `endpoint=${encodeURIComponent(endpoint)}&p256dh=${p.toString('base64url')}&auth=${randomBytes(16).toString('base64url')}`;
}

test('Seite mit Push-Bereich ist barrierefrei und nicht zu breit', async ({ page }) => {
	await anmelden(page, 'ina');
	await page.goto('/benachrichtigungen');
	await expect(
		page.getByRole('heading', { level: 2, name: 'Push auf diesem Gerät' })
	).toBeVisible();
	await expect(page.getByLabel(/nur bis zum Abmelden/)).toBeChecked();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
});

test('Anmelden prüft den Push-Dienst; Status nur für die eigene Person; alle ausschalten', async ({
	request
}, info) => {
	test.skip(info.project.name !== 'pc', 'einmal prüfen');
	const post = (wer: 'ina' | 'max', aktion: string, data: string, origin = BASE.origin) =>
		request.post(`/benachrichtigungen?/${aktion}`, {
			headers: {
				cookie: `__Host-bestand-sitzung=${token(wer)}`,
				origin,
				'content-type': 'application/x-www-form-urlencoded',
				'x-sveltekit-action': 'true'
			},
			data,
			maxRedirects: 0
		});
	const ep = 'https://fcm.googleapis.com/fcm/send/e2e-pc';
	expect(
		(await post('ina', 'push_an', `dauer=dauerhaft&${sub('https://example.com/x')}`)).status()
	).toBe(400);
	expect(
		(await post('ina', 'push_an', `dauer=dauerhaft&${sub('http://127.0.0.1:5432/x')}`)).status()
	).toBe(400);
	expect((await post('ina', 'push_an', `dauer=immer&${sub(ep)}`)).status()).toBe(400);
	expect(
		(
			await post('ina', 'push_an', `dauer=dauerhaft&${sub(ep)}`, 'https://evil.example.com')
		).status()
	).toBe(403);
	const an = await post('ina', 'push_an', `dauer=sitzung&${sub(ep)}`);
	expect(an.status()).toBe(200);
	expect(await an.text()).toContain('bis zum Abmelden');
	const status = async (wer: 'ina' | 'max') =>
		JSON.parse(
			(await (await post(wer, 'push_status', `endpoint=${encodeURIComponent(ep)}`)).json()).data
		);
	expect(JSON.stringify(await status('ina'))).toContain('sitzung');
	expect(JSON.stringify(await status('max'))).not.toContain('sitzung');
	// Fremdes Gerät ausschalten wirkt nicht
	await post('max', 'push_aus', `endpoint=${encodeURIComponent(ep)}`);
	expect(JSON.stringify(await status('ina'))).toContain('sitzung');
	expect(await (await post('ina', 'push_alle_aus', '')).text()).toContain('einem Gerät');
	expect(JSON.stringify(await status('ina'))).not.toContain('sitzung');
});

test('Service Worker zeigt Push nur mit Links auf die eigene App', async ({
	page,
	context,
	browserName
}, info) => {
	test.skip(info.project.name !== 'pc' || browserName !== 'chromium', 'nur Chromium (DevTools)');
	await anmelden(page, 'ina');
	await page.goto('/benachrichtigungen');
	await page.evaluate(() => navigator.serviceWorker.ready);
	const cdp = await context.newCDPSession(page);
	const regId = new Promise<string>((resolve) =>
		cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => {
			const r = e.registrations.find((x) => x.scopeURL.startsWith(BASE.origin));
			if (r) resolve(r.registrationId);
		})
	);
	await cdp.send('ServiceWorker.enable');
	const id = await regId;
	const zustellen = (data: unknown) =>
		cdp.send('ServiceWorker.deliverPushMessage', {
			origin: BASE.origin,
			registrationId: id,
			data: JSON.stringify(data)
		});
	// Im Service Worker mitlesen, was angezeigt werden soll (unabhängig davon, ob
	// der Browser – z. B. ohne Oberfläche in der CI – Systemhinweise zeigen kann)
	await expect.poll(() => context.serviceWorkers().length).toBeGreaterThan(0);
	const worker = context.serviceWorkers()[0];
	await worker.evaluate(() => {
		const g = self as unknown as { gezeigt: unknown[]; registration: ServiceWorkerRegistration };
		g.gezeigt = [];
		g.registration.showNotification = async (title: string, opt?: NotificationOptions) => {
			g.gezeigt.push([title, opt?.body, (opt?.data as { url: string }).url]);
		};
	});
	const liste = () =>
		worker.evaluate(() =>
			((self as unknown as { gezeigt: string[][] }).gezeigt ?? [])
				.slice()
				.sort((x, y) => x[1].localeCompare(y[1]))
		);
	// Zustellen, bis beide angekommen sind (das erste Ereignis kann zu früh kommen)
	await expect(async () => {
		await zustellen({
			web_push: 8030,
			notification: {
				title: 'Testwerk',
				body: 'Neuigkeiten zu Transport 3',
				navigate: `${BASE.origin}/bereich/bereich-a/transporte`,
				tag: '/t3'
			}
		});
		await zustellen({
			notification: {
				title: 'a\u202eb',
				body: 'Fremd',
				navigate: 'https://evil.example.com/',
				tag: '/fremd'
			}
		});
		const l = await liste();
		expect(l.some((x) => x[1] === 'Fremd') && l.some((x) => x[1].startsWith('Neuigkeiten'))).toBe(
			true
		);
	}).toPass({ timeout: 15_000 });
	const eindeutig = [...new Map((await liste()).map((x) => [x[1], x])).values()];
	expect(eindeutig).toEqual([
		['Bestand', 'Fremd', `${BASE.origin}/benachrichtigungen`],
		// Titel = Name der Anwendung vom Server (seit 0.58.0); mit Steuerzeichen die Vorgabe
		['Testwerk', 'Neuigkeiten zu Transport 3', `${BASE.origin}/bereich/bereich-a/transporte`]
	]);
});
