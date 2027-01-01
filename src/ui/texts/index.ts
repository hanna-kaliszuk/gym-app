/**
 * Every text of the screens: `T.plan.create`. No text is written straight in a screen
 * (tests/uiTexts.test.ts checks it). Each language is a file with the shape of `Texts`.
 */
import { LANGUAGE } from '../../core';
import { en } from './en';
import { pl } from './pl';

export type Texts = typeof pl;
export const T: Texts = { pl, en }[LANGUAGE];
