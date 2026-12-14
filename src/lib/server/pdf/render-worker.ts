/**
 * Eigener Thread für die PDF-Erzeugung: QR-Codes kosten Rechenzeit (bei 2000
 * Etiketten mehrere Sekunden) und sollen die App nicht blockieren.
 * Läuft ohne Build direkt aus TypeScript (wie Worker und Notfall-Skript).
 */
import { parentPort, workerData } from 'node:worker_threads';
import { labelsPdf, type Label } from './pdf.ts';
import type { LabelFormat } from '../../etiketten.ts';

const { labels, format } = workerData as { labels: Label[]; format: LabelFormat };
labelsPdf(labels, format).then(
	(pdf) => parentPort!.postMessage({ ok: true, pdf }),
	(err: unknown) => parentPort!.postMessage({ ok: false, error: String(err) })
);
