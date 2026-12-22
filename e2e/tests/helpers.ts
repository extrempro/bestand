import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

/** Personen aus seed.sql. */
export type Person =
	| 'ina'
	| 'max'
	| 'ada'
	| 'eva'
	| 'tom'
	| 'uwe'
	| 'ida'
	| 'gina'
	| `neu-${'pc' | 'tablet' | 'handy' | 'handscanner'}`;

export const BASE = new URL(process.env.BASE_URL ?? 'http://localhost:3999');

export function token(wer: Person): string {
	return `e2e-${wer}`.padEnd(43, '0');
}

export async function anmelden(page: Page, wer: Person) {
	await page.context().addCookies([
		{
			name: '__Host-bestand-sitzung',
			value: token(wer),
			domain: BASE.hostname,
			path: '/',
			secure: true,
			httpOnly: true,
			sameSite: 'Lax'
		}
	]);
}

/** Keine Verstöße gegen WCAG 2.2 A/AA, die axe-core erkennt. */
export async function keineA11yFehler(page: Page) {
	const ergebnis = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
		.analyze();
	const kurz = ergebnis.violations.map(
		(v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`
	);
	expect(kurz, 'Barrierefreiheit').toEqual([]);
}

/** Die Seite ist nicht breiter als der Bildschirm. */
export async function nichtZuBreit(page: Page) {
	const [breite, sicht] = await page.evaluate(() => [
		document.documentElement.scrollWidth,
		window.innerWidth
	]);
	expect(breite, 'Seitenbreite').toBeLessThanOrEqual(sicht);
}

/**
 * Nichts läuft aus einem Element heraus (seit 0.66.4): Inhalt breiter als sein Kasten (außer
 * bewusst scrollbaren Bereichen), Text über den Rand des Elternelements, abgeschnittener Text
 * ohne Auslassungszeichen. Gewollte Ausnahmen: `data-ueberlauf-ok` am Element oder Vorfahren.
 * Gibt die Funde zurück; `pruefen = false` nur zum Sammeln.
 */
export async function nichtsLaeuftUeber(page: Page, pruefen = true): Promise<string[]> {
	const funde = await page.evaluate(() => {
		const aus: string[] = [];
		const name = (e: Element) => {
			const id = e.id ? `#${e.id}` : '';
			const kl = [...e.classList]
				.slice(0, 2)
				.map((c) => `.${c}`)
				.join('');
			const text = (e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
			return `${e.tagName.toLowerCase()}${id}${kl} „${text}“`;
		};
		const wurzel = document.querySelector('#inhalt') ?? document.body;
		const sichtbar = (e: Element) => {
			const r = e.getBoundingClientRect();
			const st = getComputedStyle(e);
			// nur für Screenreader versteckt (1 × 1 px, clip): kein Überlauf
			if (r.width <= 1 || r.height <= 1 || st.clipPath.startsWith('inset(50%')) return false;
			return st.visibility !== 'hidden' && st.display !== 'none';
		};
		// Maße für die Meldung (links, Breite, Innenbreite, Ränder)
		const mass = (x: Element) => {
			const r = x.getBoundingClientRect();
			const st = getComputedStyle(x);
			return `[x=${Math.round(r.left)} w=${Math.round(r.width)} cw=${x.clientWidth} m=${st.marginLeft}/${st.marginRight} p=${st.paddingLeft}/${st.paddingRight} d=${st.display}]`;
		};
		// Inhalt eines geschlossenen <details> (außer der Zusammenfassung) ist nicht zu sehen
		const zu = (e: Element) => !!e.closest('details:not([open]) > :not(summary)');
		const scrollbar = (e: Element | null): boolean => {
			for (let x = e; x && x !== wurzel.parentElement; x = x.parentElement) {
				const o = getComputedStyle(x).overflowX;
				if (o === 'auto' || o === 'scroll') return true;
			}
			return false;
		};
		for (const e of wurzel.querySelectorAll<HTMLElement>('*')) {
			if (e.closest('[data-ueberlauf-ok], svg, canvas, video, .unsichtbar')) continue;
			if (!sichtbar(e) || zu(e)) continue;
			const st = getComputedStyle(e);
			// 1. Inhalt breiter als der Kasten
			if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) {
				if (st.overflowX === 'auto' || st.overflowX === 'scroll') continue;
				if (st.overflowX === 'hidden' || st.overflowX === 'clip') {
					// abgeschnitten: nur mit Auslassungszeichen in Ordnung
					if (st.textOverflow !== 'ellipsis') aus.push(`abgeschnitten: ${name(e)}`);
				} else if (!['inline', 'contents'].includes(st.display)) {
					// nur sichtbare Kinder zählen (nicht Text für Screenreader)
					const innen = e.getBoundingClientRect().left + e.clientLeft + e.clientWidth;
					let weit = 0;
					// Kinder in einem eigenen Rollbereich oder abgeschnittenen Kasten zählen dort, nicht hier
					// … ebenso Überlagerungen (absolut oder fest positioniert, z. B. Info-Blasen)
					const eingefasst = (k: Element) => {
						for (let x: Element | null = k; x && x !== e; x = x.parentElement) {
							const xs = getComputedStyle(x);
							if (xs.position === 'absolute' || xs.position === 'fixed') return true;
							if (x !== k && xs.overflowX !== 'visible') return true;
						}
						return false;
					};
					let wer: Element | null = null;
					for (const k of e.querySelectorAll('*'))
						if (!k.closest('.unsichtbar') && sichtbar(k) && !zu(k) && !eingefasst(k)) {
							const r = k.getBoundingClientRect().right - innen;
							// bei gleichem Rand das tiefere Element (der eigentliche Verursacher)
							if (r > weit + 0.5 || (r > 1 && Math.abs(r - weit) <= 0.5)) [weit, wer] = [r, k];
						}
					if (weit > 1)
						aus.push(
							`läuft heraus (${Math.round(weit)}px): ${name(e)}${wer ? ` – durch ${name(wer)} ${mass(e)} / ${mass(wer)}` : ''}`
						);
				}
			}
		}
		// 2. Text über den Rand des Elternelements (z. B. Pillen, Knöpfe mit fester Breite)
		const tw = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT);
		const range = document.createRange();
		for (let n = tw.nextNode(); n; n = tw.nextNode()) {
			if (!n.textContent?.trim()) continue;
			const el = n.parentElement;
			if (!el || el.closest('[data-ueberlauf-ok], svg, .unsichtbar')) continue;
			if (!sichtbar(el) || zu(el) || scrollbar(el)) continue;
			// Kasten: nächster Vorfahre, der kein Inline-Element ist
			let box: Element = el;
			while (box.parentElement && getComputedStyle(box).display === 'inline')
				box = box.parentElement;
			const bst = getComputedStyle(box);
			if (bst.overflowX === 'hidden' || bst.overflowX === 'clip') continue; // schon oben
			range.selectNodeContents(n);
			const t = range.getBoundingClientRect();
			const b = box.getBoundingClientRect();
			if (t.width === 0) continue;
			if (t.right > b.right + 1 || t.left < b.left - 1)
				aus.push(
					`Text über den Rand (${Math.round(Math.max(t.right - b.right, b.left - t.left))}px): ${name(box)}`
				);
		}
		return [...new Set(aus)];
	});
	if (pruefen) expect(funde, 'Überlauf').toEqual([]);
	return funde;
}

/**
 * Bausteine stoßen nicht aneinander (seit 0.66.5): Untereinanderliegende Geschwister außerhalb
 * von Karten, Listen und Tabellen haben mindestens 4 px Abstand, gemessen an ihren sichtbaren
 * Rändern (Rahmen, Fläche, Schatten auch von Kindern). Innerhalb von Karten und Listen gehören
 * Teile bewusst zusammen. Gewollte Ausnahmen: `data-abstand-ok`.
 */
export async function nichtsStoesstAn(page: Page, pruefen = true): Promise<string[]> {
	const funde = await page.evaluate(() => {
		const aus: string[] = [];
		const wurzel = document.querySelector('#inhalt') ?? document.body;
		const name = (e: Element) => {
			const kl = [...e.classList]
				.slice(0, 2)
				.map((c) => `.${c}`)
				.join('');
			const text = (e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30);
			return `${e.tagName.toLowerCase()}${kl} „${text}“`;
		};
		const sichtbar = (e: Element) => {
			const r = e.getBoundingClientRect();
			const st = getComputedStyle(e);
			return r.width > 1 && r.height > 1 && st.visibility !== 'hidden' && st.display !== 'none';
		};
		// sichtbarer Kasten: Rahmen, eigene Fläche oder Schatten
		const kasten = (e: Element) => {
			const st = getComputedStyle(e);
			return (
				parseFloat(st.borderTopWidth) + parseFloat(st.borderBottomWidth) > 0 ||
				st.boxShadow !== 'none' ||
				(st.backgroundColor !== 'rgba(0, 0, 0, 0)' && st.backgroundColor !== 'transparent')
			);
		};
		// senkrechte Ausdehnung der sichtbaren Kästen in e (oder null, wenn keiner)
		const ausdehnung = (e: Element): [number, number] | null => {
			let oben = Infinity;
			let unten = -Infinity;
			// Überlagerungen (fest oder absolut positioniert), geschlossene Abschnitte und Dialoge
			// gehören nicht zum Fluss
			const imFluss = (k: Element) => {
				for (let x: Element | null = k; x && x !== e.parentElement; x = x.parentElement) {
					const xs = getComputedStyle(x);
					if (xs.position === 'fixed' || xs.position === 'absolute') return false;
					if (x.tagName === 'DIALOG' && !(x as HTMLDialogElement).open) return false;
					if (x.parentElement?.matches('details:not([open])') && x.tagName !== 'SUMMARY')
						return false;
				}
				return true;
			};
			for (const k of [e, ...e.querySelectorAll('*')]) {
				if (!sichtbar(k) || !kasten(k) || k.closest('.unsichtbar, [hidden], svg') || !imFluss(k))
					continue;
				const r = k.getBoundingClientRect();
				oben = Math.min(oben, r.top);
				unten = Math.max(unten, r.bottom);
			}
			return oben === Infinity ? null : [oben, unten];
		};
		const verbunden = (eltern: Element) =>
			kasten(eltern) ||
			[
				'UL',
				'OL',
				'TABLE',
				'TBODY',
				'THEAD',
				'TR',
				'DL',
				'DETAILS',
				'FIELDSET',
				'svg',
				'g'
			].includes(eltern.tagName) ||
			!!eltern.closest('[data-abstand-ok], .karte, .karten, .zeilen, dialog, details.abschnitt');
		for (const eltern of [wurzel, ...wurzel.querySelectorAll('*')]) {
			if (!sichtbar(eltern) || verbunden(eltern)) continue;
			const kinder = [...eltern.children].filter(
				(k) =>
					sichtbar(k) &&
					!k.matches('[data-abstand-ok], script, style, .unsichtbar') &&
					// Überlagerungen und haftende Leisten (sticky) liegen bewusst über dem Fluss
					!['absolute', 'fixed', 'sticky'].includes(getComputedStyle(k).position)
			);
			for (let i = 1; i < kinder.length; i++) {
				// aufeinanderfolgende Abschnitte bilden bewusst eine Fläche (app.css)
				if (kinder[i - 1].matches('details.abschnitt') && kinder[i].matches('details.abschnitt'))
					continue;
				const a = kinder[i - 1].getBoundingClientRect();
				const b = kinder[i].getBoundingClientRect();
				// nur untereinander (b beginnt unter dem Anfang von a, waagerecht überlappend)
				if (
					b.top < a.top + a.height / 2 ||
					Math.min(a.right, b.right) - Math.max(a.left, b.left) < 8
				)
					continue;
				const ea = ausdehnung(kinder[i - 1]);
				const eb = ausdehnung(kinder[i]);
				if (!ea || !eb) continue;
				const abstand = eb[0] - ea[1];
				if (abstand < 4)
					aus.push(
						`${Math.round(abstand)}px zwischen ${name(kinder[i - 1])} und ${name(kinder[i])}`
					);
			}
		}
		return [...new Set(aus)];
	});
	if (pruefen) expect(funde, 'Bausteine stoßen aneinander').toEqual([]);
	return funde;
}

/** Zugangsdaten des Notfallzugangs, die e2e/start.sh beim Einrichten abgelegt hat. */
export function notfallZugang(): { kennung: string; passwort: string; schluessel: string } {
	return JSON.parse(readFileSync(new URL('../.notfall.json', import.meta.url), 'utf8'));
}

function base32(input: string): Buffer {
	const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
	let bits = '';
	for (const c of input.replace(/[\s=]/g, '').toUpperCase()) {
		bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
	}
	const bytes = bits.match(/.{8}/g) ?? [];
	return Buffer.from(bytes.map((b) => parseInt(b, 2)));
}

/** TOTP-Code (RFC 6238, SHA-1, 6 Ziffern) für einen Zeitschritt relativ zu jetzt. */
export function totp(schluessel: string, versatz = 0): string {
	const step = BigInt(Math.floor(Date.now() / 1000 / 30) + versatz);
	const msg = Buffer.alloc(8);
	msg.writeBigUInt64BE(step);
	const h = createHmac('sha1', base32(schluessel)).update(msg).digest();
	const o = h[h.length - 1] & 0xf;
	const n = (h.readUInt32BE(o) & 0x7fffffff) % 1_000_000;
	return String(n).padStart(6, '0');
}

/** Foto über den Baustein Dateiwahl wählen (Knopf „Foto wählen“ bzw. „Anderes Foto“). */
export async function fotoWaehlen(
	page: Page,
	datei: { name: string; mimeType: string; buffer: Buffer },
	knopf = 'Foto wählen'
) {
	const [auswahl] = await Promise.all([
		page.waitForEvent('filechooser'),
		page.getByRole('button', { name: knopf, exact: true }).click()
	]);
	await auswahl.setFiles(datei);
}
