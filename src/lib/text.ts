// Control characters and invisible direction marks could disguise names in the PDF.
export const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;

/** One tidy line: no invisible characters or double spaces, and "ü" always stored as one letter. */
export const cleanLine = (text: string) => text.normalize('NFC').replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim();

/** True if the embedded PDF font (Latin, Greek, Cyrillic) can print every character. */
export const isPrintable = (text: string) =>
  /^[\s\u0020-\u02ff\u0300-\u03e1\u03f0-\u052f\u1e00-\u1fff\u2010-\u2027\u2030-\u205e\u20a0-\u20bf\u2116\u2122]*$/.test(text);
