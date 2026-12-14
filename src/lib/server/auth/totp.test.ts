import { generateHOTP } from '@oslojs/otp';
import { describe, expect, it } from 'vitest';
import { generateTotpKey, verifyTotpStep } from './totp.ts';

const NOW = 1_800_000_000_000;
const step = Math.floor(NOW / 1000 / 30);

describe('TOTP', () => {
	const key = generateTotpKey();
	const code = (s: number) => generateHOTP(key, BigInt(s), 6);

	it('nimmt den aktuellen Code und einen Schritt Abweichung an', () => {
		expect(verifyTotpStep(key, code(step), null, NOW)).toBe(step);
		expect(verifyTotpStep(key, code(step - 1), null, NOW)).toBe(step - 1);
		expect(verifyTotpStep(key, code(step + 1), null, NOW)).toBe(step + 1);
	});
	it('lehnt ältere Codes und denselben Code ein zweites Mal ab', () => {
		expect(verifyTotpStep(key, code(step - 2), null, NOW)).toBeNull();
		expect(verifyTotpStep(key, code(step), step, NOW)).toBeNull();
	});
	it('lehnt falsches Format ab', () => {
		expect(verifyTotpStep(key, 'abcdef', null, NOW)).toBeNull();
		expect(verifyTotpStep(key, '1234567', null, NOW)).toBeNull();
	});
});
