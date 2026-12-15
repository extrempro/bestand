/** Scan-Aufgaben (Spec Kap. 6.3) und welche Tätigkeit sie brauchen. */
export const TASKS = {
	einlagern: {
		label: 'Einlagern',
		hilfe: 'Träger, dann Fach',
		action: 'lagern',
		feature: 'carriers'
	},
	auslagern: {
		label: 'Auslagern',
		hilfe: 'Träger, dann Ziel',
		action: 'lagern',
		feature: 'carriers'
	},
	beladen: {
		label: 'Beladen',
		hilfe: 'Träger, dann Teile',
		action: 'bearbeiten',
		feature: 'carriers'
	},
	alles: {
		label: 'Alles in einem',
		hilfe: 'Träger, Teile, dann Fach oder Ort',
		action: 'bearbeiten',
		feature: 'carriers'
	},
	status: {
		label: 'Status setzen',
		hilfe: 'Status wählen, dann Teile',
		action: 'bearbeiten',
		feature: null
	}
} as const;
export type Task = keyof typeof TASKS;
export const isTask = (v: string): v is Task => Object.hasOwn(TASKS, v);

/** Scanmodus je Gerät (im Browser gemerkt). */
export type ScanMode = 'kamera' | 'handscanner';
