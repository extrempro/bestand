import { appName } from '#lib/server/marke.ts';
import type { RequestHandler } from './$types';

/**
 * Manifest der App (seit 0.58.0 vom Server, vorher eine feste Datei): Name und Kurzname aus
 * „Verwaltung › Darstellung“. Ohne Anmeldung abrufbar (public-paths.ts), nichts Vertrauliches.
 * Installierte Apps übernehmen einen neuen Namen erst, wenn der Browser das Manifest neu prüft.
 */
export const GET: RequestHandler = async () => {
	const { name, kurz } = await appName();
	const manifest = {
		name,
		short_name: kurz,
		description: 'Lagerorte, Träger, Teile und Scannen',
		lang: 'de',
		start_url: '/',
		scope: '/',
		display: 'standalone',
		orientation: 'any',
		background_color: '#f5f7fa',
		theme_color: '#2d5b9a',
		icons: [
			{
				src: '/icons/icon-192.png',
				sizes: '192x192',
				type: 'image/png',
				purpose: 'any'
			},
			{
				src: '/icons/icon-512.png',
				sizes: '512x512',
				type: 'image/png',
				purpose: 'any'
			},
			{
				src: '/icons/maskable-192.png',
				sizes: '192x192',
				type: 'image/png',
				purpose: 'maskable'
			},
			{
				src: '/icons/maskable-512.png',
				sizes: '512x512',
				type: 'image/png',
				purpose: 'maskable'
			}
		]
	};
	return new Response(JSON.stringify(manifest), {
		headers: {
			'content-type': 'application/manifest+json; charset=utf-8',
			'cache-control': 'no-cache'
		}
	});
};
