import { z } from 'zod';

/** Ghana Card PIN: GHA-XXXXXXXXX-X */
export const ghanaCardNumber = z.string().regex(/^GHA-\d{9}-\d$/, 'must look like GHA-XXXXXXXXX-X');
/** Ghana mobile number in E.164 form: +233 and 9 digits. */
export const ghanaPhone = z.string().regex(/^\+233\d{9}$/, 'must look like +233XXXXXXXXX');
/** Money in whole pesewas (GH¢1 = 100). */
export const amountPesewas = z.number().int('must be whole pesewas').positive().max(1_000_000_000);
/** The caller's own reference for a request; repeating it never repeats the effect. */
export const externalRef = z.string().min(6).max(64).regex(/^[\w-]+$/);
