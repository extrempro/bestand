import { anfrage } from '#lib/server/anfrage.ts';
import { redirect } from '@sveltejs/kit';
import { fehlerKurz } from '#lib/server/fehler-log.ts';
import { inSeite } from '#lib/darstellung.ts';
import { akzentStyle } from '#lib/server/marke.ts';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { randomInt } from 'node:crypto';
import { loadPrincipal } from '#lib/server/auth/access.ts';
import { deleteSessionCookie, SESSION_COOKIE, validateSession } from '#lib/server/auth/session.ts';
import { featureForRoute } from '#lib/server/funktionen.ts';
import { isAsset, isPublic, publicBodyRejection } from '#lib/server/public-paths.ts';

/** Beim Start ausstehende Migrationen einspielen (abschaltbar mit MIGRATE_ON_START=false). */
export const init: ServerInit = async () => {
	if (!process.env.ENCRYPTION_KEY) {
		console.warn('ENCRYPTION_KEY fehlt: Der Notfallzugang kann nicht genutzt werden.');
	}
	if (process.env.MIGRATE_ON_START === 'false') return;
	const { runMigrations } = await import('#lib/server/db/migrate.ts');
	await runMigrations();
	const { checkEmergencyKeys } = await import('#lib/server/auth/local.ts');
	await checkEmergencyKeys();
};

/**
 * Sicherheits-Header für jede Antwort. Die Content Security Policy setzt
 * SvelteKit selbst (vite.config.ts). Kamera nur für die eigene Herkunft
 * (Scannen, Fotos ab Etappe 2); Bildschirmaufnahme nur für die eigene Herkunft
 * (Screenshot zur Rückmeldung, seit 0.57.0; der Browser fragt jedes Mal).
 */
const securityHeaders: Record<string, string> = {
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'Permissions-Policy':
		'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), display-capture=(self)',
	'Cross-Origin-Opener-Policy': 'same-origin',
	'Cross-Origin-Resource-Policy': 'same-origin',
	'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
	'X-Frame-Options': 'DENY'
};

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.person = null;
	event.locals.session = null;
	event.locals.principal = null;
	event.locals.feature = featureForRoute(event.route.id);

	// Öffentliche Pfade (Anmeldung): große Inhalte gar nicht erst einlesen
	const abweisen = publicBodyRejection(
		event.request.method,
		event.url.pathname,
		event.request.headers.get('content-length')
	);
	if (abweisen) {
		return new Response(abweisen === 413 ? 'Anfrage zu groß.' : 'Länge fehlt.', {
			status: abweisen,
			headers: securityHeaders
		});
	}

	const token = event.cookies.get(SESSION_COOKIE);
	if (token) {
		const session = await validateSession(token);
		if (session) {
			event.locals.person = session.person;
			event.locals.session = { id: session.id, authMethod: session.authMethod };
			event.locals.principal = await loadPrincipal(session.person.id, session.person.systemAdmin);
		} else {
			deleteSessionCookie(event.cookies);
		}
	}

	const { pathname, search } = event.url;
	if (!event.locals.person && !isPublic(pathname) && !isAsset(pathname)) {
		// Formulare und Abrufe ohne Sitzung: 401 statt Weiterleitung
		const lesend = event.request.method === 'GET' || event.request.method === 'HEAD';
		if (!lesend || event.request.headers.get('accept')?.includes('json')) {
			return new Response('Bitte melde dich an.', { status: 401, headers: securityHeaders });
		}
		const ziel = `/anmelden?ziel=${encodeURIComponent(pathname + search)}`;
		// Daten-Anfragen der App: SvelteKit verpackt redirect() als JSON, damit der
		// Browser sauber zur Anmeldung wechselt
		if (pathname.endsWith('/__data.json') || pathname.startsWith('/_app/')) redirect(303, ziel);
		// Seiten: Weiterleitung mit den Sicherheits-Headern (redirect() überspringt resolve)
		return new Response(null, {
			status: 303,
			headers: {
				...securityHeaders,
				location: ziel
			}
		});
	}

	// Darstellung aus dem Konto schon im ausgelieferten HTML (kein Aufblitzen, kein Skript)
	const d = event.locals.person?.appearance ?? 'auto';
	const response = await anfrage.run(
		{ ohneNamen: event.locals.session?.authMethod === 'gast' },
		() =>
			resolve(event, {
				// nur für ausgelieferte HTML-Seiten: Akzentfarbe des Betreibers (Verwaltung › Darstellung),
				// nur geprüfte Hex-Werte; braucht 'unsafe-inline' in style-src (vite.config.ts)
				transformPageChunk: async ({ html }) => {
					const mitDarstellung = inSeite(html, d);
					if (!mitDarstellung.includes('</head>')) return mitDarstellung;
					const akzent = await akzentStyle();
					return akzent
						? mitDarstellung.replace('</head>', `<style id="akzent">${akzent}</style></head>`)
						: mitDarstellung;
				}
			})
	);
	for (const [name, value] of Object.entries(securityHeaders)) {
		// Eine Seite darf die Referrer-Policy nur verschärfen (Einrichtungslink: no-referrer)
		if (name.toLowerCase() === 'referrer-policy' && response.headers.get(name) === 'no-referrer')
			continue;
		response.headers.set(name, value);
	}
	// Angemeldete Seiten nie in gemeinsamen Caches ablegen; die Anmeldeseite auch nicht
	// (Texte und Logo der Marke ändern sich, seit 0.56.0)
	if ((event.locals.person || isPublic(pathname)) && !isAsset(pathname)) {
		response.headers.set('Cache-Control', 'private, no-store');
	}
	return response;
};

const NUMMER_ZEICHEN = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Unerwartete Fehler (seit 0.57.0): Fehlernummer erzeugen, mit Pfad und Fehlerart ins Log,
 * der Person nur die Nummer zeigen. Sie kann sie mit einer Rückmeldung schicken; die IT findet
 * damit den Eintrag im Log. Keine Abfrage, keine Eingaben, kein Stack in der Antwort.
 */
export const handleError: HandleServerError = (caught) => {
	// Eigene Fehler (error(…)), Fehler von SvelteKit (z. B. 404) und Prüffehler bleiben, wie sie sind
	if (caught.kind !== 'unknown') return;
	const { error, event } = caught;
	const id = `F-${Array.from({ length: 6 }, () => NUMMER_ZEICHEN[randomInt(NUMMER_ZEICHEN.length)]).join('')}`;
	// Einrichtungslinks enthalten ein Geheimnis: nicht ins Log
	const pfad = event.url.pathname.replace(/^(\/anmelden\/gast\/einrichten\/)[^/]+/, '$1…');
	console.error(`Fehler ${id} ${event.request.method} ${pfad}: ${fehlerKurz(error)}`);
	return { message: 'Etwas ist schiefgegangen.', id };
};
