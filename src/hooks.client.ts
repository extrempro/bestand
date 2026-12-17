import type { ClientInit, HandleClientError } from '@sveltejs/kit/hooks';
import { merken } from '#lib/vorLaden.ts';

/** Before hydration: keep what is typed or scanned until the page is interactive. */
export const init: ClientInit = () => {
	merken();
};

/**
 * Fehler im Browser (z. B. Seitenwechsel ohne Verbindung): verständliche
 * deutsche Meldung statt „Internal Error“; keine Details aus dem Fehler.
 */
export const handleError: HandleClientError = ({ error }) => {
	const offline = !navigator.onLine || error instanceof TypeError;
	return {
		message: offline
			? 'Keine Verbindung. Prüfe WLAN bzw. VPN und versuche es noch einmal.'
			: 'Etwas ist schiefgegangen.'
	};
};
