import { error } from '@sveltejs/kit';

/** Formulardaten lesen; ein unlesbarer Body (falscher Content-Type, abgeschnitten) ergibt 400 statt 500. */
export async function readForm(request: Request): Promise<FormData> {
	try {
		return await request.formData();
	} catch {
		error(400, 'Ungültige Anfrage.');
	}
}
