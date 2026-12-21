/**
 * Angaben zur laufenden Anfrage, die tief im Code gebraucht werden, ohne sie durch jede
 * Funktion zu reichen (seit 0.62.0). Gesetzt in hooks.server.ts.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

export interface Anfrage {
	/** Gäste sehen keine Namen anderer Personen (Verlauf, Bewegungen, Transporte) */
	ohneNamen: boolean;
}

export const anfrage = new AsyncLocalStorage<Anfrage>();

/** Ohne Namen? Außerhalb einer Anfrage (Worker, Tests): mit Namen. */
export function ohneNamen(): boolean {
	return anfrage.getStore()?.ohneNamen === true;
}
