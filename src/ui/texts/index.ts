/**
 * Every text of the screens: `T.plan.create`. No text is written straight in a screen
 * (tests/uiTexts.test.ts checks it). Another language = another file with the shape of `Texts`.
 */
import { pl } from './pl';

export type Texts = typeof pl;
export const T: Texts = pl;
