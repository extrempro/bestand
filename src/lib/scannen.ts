/** Scan-Aufgaben (Spec Kap. 6.3) und welche Tätigkeit sie brauchen. */
export const TASKS = {
	einlagern: { label: 'Einlagern', hilfe: 'Träger, dann Fach', action: 'lagern' },
	auslagern: { label: 'Auslagern', hilfe: 'Träger, dann Ziel', action: 'lagern' },
	beladen: { label: 'Beladen', hilfe: 'Träger, dann Teile', action: 'bearbeiten' },
	alles: {
		label: 'Alles in einem',
		hilfe: 'Träger, Teile, dann Fach oder Ort',
		action: 'bearbeiten'
	},
	status: { label: 'Status setzen', hilfe: 'Status wählen, dann Teile', action: 'bearbeiten' }
} as const;
export type Task = keyof typeof TASKS;
export const isTask = (v: string): v is Task => Object.hasOwn(TASKS, v);

/** Scanmodus je Gerät (im Browser gemerkt). */
export type ScanMode = 'kamera' | 'handscanner';
