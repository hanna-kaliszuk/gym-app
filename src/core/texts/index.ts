/**
 * Every text of the core that the user can read: `T.errors.wrongDate`. No text is written straight in
 * the code (tests/coreTexts.test.ts checks it). Another language = another file with the shape of `Texts`.
 */
import { pl } from './pl';

export type Texts = typeof pl;
export const T: Texts = pl;
