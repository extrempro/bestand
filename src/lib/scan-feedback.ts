/** Rückmeldung beim Scannen: Ton und Vibration (Spec Kap. 6.3); still, wenn der Browser es nicht kann. */
let ctx: AudioContext | null = null;

export function signal(ok: boolean): void {
	try {
		navigator.vibrate?.(ok ? 60 : [120, 60, 120]);
	} catch {
		/* ohne Vibration */
	}
	try {
		ctx ??= new AudioContext();
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.frequency.value = ok ? 880 : 220;
		gain.gain.value = 0.08;
		osc.connect(gain).connect(ctx.destination);
		osc.start();
		osc.stop(ctx.currentTime + (ok ? 0.08 : 0.3));
	} catch {
		/* ohne Ton */
	}
}

/** Bildschirm auf Scan-Seiten anlassen (Wake Lock); gibt eine Aufräumfunktion zurück. */
export function keepAwake(): () => void {
	let lock: WakeLockSentinel | null = null;
	const request = async () => {
		try {
			if (document.visibilityState === 'visible')
				lock = await navigator.wakeLock?.request('screen');
		} catch {
			/* nicht erlaubt oder nicht vorhanden */
		}
	};
	void request();
	document.addEventListener('visibilitychange', request);
	return () => {
		document.removeEventListener('visibilitychange', request);
		void lock?.release().catch(() => undefined);
	};
}

const MODE_KEY = 'bestand.scanmodus';

export function loadMode(): 'kamera' | 'handscanner' {
	try {
		const v = localStorage.getItem(MODE_KEY);
		if (v === 'kamera' || v === 'handscanner') return v;
	} catch {
		/* kein Speicher */
	}
	return matchMedia('(pointer: coarse)').matches ? 'kamera' : 'handscanner';
}

export function saveMode(mode: 'kamera' | 'handscanner'): void {
	try {
		localStorage.setItem(MODE_KEY, mode);
	} catch {
		/* kein Speicher */
	}
}
