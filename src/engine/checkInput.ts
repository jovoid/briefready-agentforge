import type { Finding } from './types';

/** Common Hindi words typed in Latin letters. None is an English word. */
const ROMAN_HINDI = /\b(?:chahiye|chahie|mujhe|mujhko|hume|humein|humko|karna|karni|karo|kardo|banana hai|banao|banwana|bhai|kitna|kitne|paisa|paise|lagega|jaldi|nahi|nahin|aur|hai|hain|mera|meri|mere|hamara|hamari|apna|liye|sakte|sakta|wala|wali|accha|acha|kripya|dhanyavaad)\b/gi;

/**
 * Says when the results should not be relied on: text that is largely not
 * English, or text in which nothing at all was recognised.
 */
export function checkInput(text: string, findings: Finding[]): 'language' | 'nothing' | null {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  const words = text.match(/[\p{L}\p{M}]+/gu)?.length ?? 0;
  const hindi = text.match(ROMAN_HINDI)?.length ?? 0;
  if (letters && latin / letters < 0.6) return 'language';
  if (hindi >= 2 && hindi / words >= 0.1) return 'language';
  return findings.some((f) => f.status !== 'missing') ? null : 'nothing';
}
