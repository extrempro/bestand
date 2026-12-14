import type { HandleClientError } from '@sveltejs/kit/hooks';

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
