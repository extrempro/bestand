import { ein, gross, mehrDativ, type Begriffe } from './begriffe.ts';

/** Scan-Aufgaben (Spec Kap. 6.3) und welche Tätigkeit sie brauchen. */
export const TASKS = {
	einlagern: {
		label: 'Einlagern',
		zweck: (B: Begriffe) => `${gross(ein(B.traeger, 'akk'))} in ein Fach im Lager stellen.`,
		hilfe: (B: Begriffe) => `${B.traeger.ein}, dann Fach`,
		action: 'lagern',
		feature: 'carriers'
	},
	auslagern: {
		label: 'Auslagern',
		zweck: (B: Begriffe) =>
			`${gross(ein(B.traeger, 'akk'))} aus dem Lager holen und das Ziel festhalten.`,
		hilfe: (B: Begriffe) => `${B.traeger.ein}, dann Ziel`,
		action: 'lagern',
		feature: 'carriers'
	},
	beladen: {
		label: 'Beladen',
		zweck: (B: Begriffe) => `${B.teil.mehr} auf ${ein(B.traeger, 'akk')} laden.`,
		hilfe: (B: Begriffe) => `${B.traeger.ein}, dann ${B.teil.mehr}`,
		action: 'bearbeiten',
		feature: 'carriers'
	},
	alles: {
		label: 'Alles in einem',
		zweck: (B: Begriffe) =>
			`${gross(ein(B.traeger, 'akk'))} beladen und gleich einlagern oder wegbringen.`,
		hilfe: (B: Begriffe) => `${B.traeger.ein}, ${B.teil.mehr}, dann Fach oder Ort`,
		action: 'bearbeiten',
		feature: 'carriers'
	},
	status: {
		label: 'Status setzen',
		zweck: (B: Begriffe) => `Mehreren ${mehrDativ(B.teil)} nacheinander denselben Status geben.`,
		hilfe: (B: Begriffe) => `Status wählen, dann ${B.teil.mehr}`,
		action: 'bearbeiten',
		feature: null
	}
} as const;
export type Task = keyof typeof TASKS;
export const isTask = (v: string): v is Task => Object.hasOwn(TASKS, v);

/** Scanmodus je Gerät (im Browser gemerkt). */
export type ScanMode = 'kamera' | 'handscanner';
