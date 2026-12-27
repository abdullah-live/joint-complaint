import { z } from 'zod';
import { cleanLine, HIDDEN } from './text';

export const LOCALES = ['de', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export const CONSENT_VERSION = '1';
/** The drawing pad shrinks larger drawings until they fit, so nobody is refused for a long signature. */
export const MAX_SIGNATURE_BYTES = 100_000;
/** In pixels. The PDF prints a drawing at most 34 x 11 mm large, so this is still over 600 dpi. */
export const MAX_SIGNATURE_SIZE = { width: 900, height: 360 };
/** Drawings per answer. Together they stay below the 4.5 MB that hosts like Vercel allow. */
export const SIGNATURE_BATCH = 20;

const line = (min: number, max: number) =>
  z
    .string()
    .max(max * 4)
    .transform(cleanLine)
    .pipe(z.string().min(min).max(max));

const text = (min: number, max: number) =>
  z
    .string()
    .max(max * 2)
    .transform((v) =>
      v
        .normalize('NFC')
        .replace(/\r\n?/g, '\n')
        .replace(HIDDEN, (c) => (c === '\n' ? c : ' '))
        .replace(/\n{3,}/g, '\n\n')
        .trim(),
    )
    .pipe(z.string().min(min).max(max));

/** Languages a letter can be translated into, each under its own name. */
export const LETTER_LANGUAGES = {
  de: 'Deutsch', en: 'English', es: 'Español', fr: 'Français', it: 'Italiano', pl: 'Polski',
  ro: 'Română', ru: 'Русский', tr: 'Türkçe', uk: 'Українська',
} as const;
export type LetterLanguage = keyof typeof LETTER_LANGUAGES;
export const LETTER_LANGUAGE_KEYS = Object.keys(LETTER_LANGUAGES) as LetterLanguage[];
export const MAX_TRANSLATIONS = 5;
export const MAX_GOAL = 10_000;

const complaintFields = z.strictObject({
  lang: z.enum(LOCALES),
  subject: line(3, 150),
  recipient: text(2, 400),
  place: line(2, 150),
  letter: text(20, 10_000),
  organiser: line(2, 120),
  contact: line(3, 200),
  deadline: z.union([z.iso.date(), z.null()]),
  goal: z.number().int().min(2).max(MAX_GOAL).nullable().default(null),
  /** Reading aids. People sign the letter itself. */
  translations: z
    .array(z.strictObject({ lang: z.enum(LETTER_LANGUAGE_KEYS), subject: line(3, 150), letter: text(20, 10_000) }))
    .max(MAX_TRANSLATIONS)
    .default([]),
});
export const complaintSchema = complaintFields.refine(
  (c) => new Set([c.lang, ...c.translations.map((t) => t.lang)]).size === c.translations.length + 1,
);
export type ComplaintInput = z.output<typeof complaintSchema>;

export const signSchema = z.strictObject({
  name: line(2, 100),
  unit: line(1, 100),
  consent: z.literal(true),
  version: z.number().int().positive(),
  signature: z
    .string()
    .max(Math.ceil((MAX_SIGNATURE_BYTES * 4) / 3) + 100)
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/),
});
export type SignInput = z.infer<typeof signSchema>;

/** Text in [brackets], as in the templates, still has to be replaced. */
export const hasPlaceholders = (c: Omit<ComplaintInput, 'lang' | 'deadline' | 'goal'>) =>
  [c.subject, c.recipient, c.place, c.letter, c.organiser, c.contact, ...c.translations.flatMap((t) => [t.subject, t.letter])].some((text) => /\[[^\]\n]+\]/.test(text));

/** Compares a typed confirmation with the real text, ignoring case and extra spaces. */
export const sameText = (a: string, b: string) => {
  const plain = (v: string) => v.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
  return plain(a) === plain(b);
};

export const MAX_BLANK_ROWS = 100;
export const MAX_HEADLINE = 80;

export const MAX_PHOTOS = 6;
export const MAX_PHOTO_BYTES = 800_000;
export const MAX_PHOTO_SIDE = 1600;
export const photoSchema = z.strictObject({
  caption: line(2, 150),
  photo: z
    .string()
    .max(Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + 100)
    .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/),
});

/** What the organiser can record once the letter is out. */
export const progressSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('sent'), day: z.iso.date() }),
  z.strictObject({ action: z.enum(['resolved', 'unresolved', 'undo']) }),
]);
export type ProgressInput = z.infer<typeof progressSchema>;
export const copySchema = z.strictObject({ kind: z.enum(['revision', 'followup']) });

export const loginSchema = z.strictObject({ password: z.string().min(1).max(200) });
export const withdrawSchema = z.strictObject({ token: z.string().regex(/^[\w-]{43}$/) });
export const deleteSchema = z.strictObject({ subject: z.string().max(600) });
export const statusSchema = z.strictObject({ status: z.enum(['open', 'closed']) });
