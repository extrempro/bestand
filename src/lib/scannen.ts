import type { Begriffe } from './begriffe.ts';

/** Scan-Aufgaben (Spec Kap. 6.3) und welche Tätigkeit sie brauchen. */
export const TASKS = {
	einlagern: {
		label: 'Einlagern',
		hilfe: (B: Begriffe) => `${B.traeger.ein}, dann Fach`,
		action: 'lagern',
		feature: 'carriers'
	},
	auslagern: {
		label: 'Auslagern',
		hilfe: (B: Begriffe) => `${B.traeger.ein}, dann Ziel`,
		action: 'lagern',
		feature: 'carriers'
	},
	beladen: {
		label: 'Beladen',
		hilfe: (B: Begriffe) => `${B.traeger.ein}, dann ${B.teil.mehr}`,
		action: 'bearbeiten',
		feature: 'carriers'
	},
	alles: {
		label: 'Alles in einem',
		hilfe: (B: Begriffe) => `${B.traeger.ein}, ${B.teil.mehr}, dann Fach oder Ort`,
		action: 'bearbeiten',
		feature: 'carriers'
	},
	status: {
		label: 'Status setzen',
		hilfe: (B: Begriffe) => `Status wählen, dann ${B.teil.mehr}`,
		action: 'bearbeiten',
		feature: null
	}
} as const;
export type Task = keyof typeof TASKS;
export const isTask = (v: string): v is Task => Object.hasOwn(TASKS, v);

/** Scanmodus je Gerät (im Browser gemerkt). */
export type ScanMode = 'kamera' | 'handscanner';
