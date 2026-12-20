/**
 * Fehler für das Log: Name, erste Zeile der Meldung (gekürzt) und bis zu fünf Stapelzeilen,
 * alles ohne Steuerzeichen und Zeilenumbrüche aus Eingaben. Datenbankfehler nur mit Code und
 * Constraint, nie mit Abfrage oder Parametern (darin stehen Eingaben und Personen-IDs).
 */
export function fehlerKurz(error: unknown): string {
	const sauber = (t: string, max: number) =>
		Array.from(t.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' '))
			.slice(0, max)
			.join('');
	if (!(error instanceof Error)) return 'unbekannt';
	const ursache = (error as { cause?: unknown }).cause;
	if (ursache && typeof ursache === 'object' && 'code' in ursache) {
		const u = ursache as { code?: unknown; constraint_name?: unknown };
		return sauber(
			`${error.name} (Datenbank) code=${String(u.code)} constraint=${String(u.constraint_name ?? '-')}`,
			200
		);
	}
	const kopf = sauber(`${error.name}: ${error.message.split('\n')[0]}`, 200);
	// der Stapel beginnt mit der ganzen Meldung: die zählt nicht zu den Stapelzeilen
	const voll = `${error.name}: ${error.message}`;
	const roh = error.stack ?? '';
	const stapel = (roh.startsWith(voll) ? roh.slice(voll.length) : '')
		.split('\n')
		.filter((z) => /^\s+at /.test(z))
		.slice(0, 5)
		.map((z) => sauber(z.trim(), 200));
	return [kopf, ...stapel].join(' | ');
}
