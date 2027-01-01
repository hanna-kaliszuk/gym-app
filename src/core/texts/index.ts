/**
 * Every text of the core that the user can read: `T.errors.wrongDate`. No text is written straight in
 * the code (tests/coreTexts.test.ts checks it). Each language is a file with the shape of `Texts`.
 */
import { LANGUAGE } from '../language';
import { en } from './en';
import { pl } from './pl';

export type Texts = typeof pl;
export const T: Texts = { pl, en }[LANGUAGE];
