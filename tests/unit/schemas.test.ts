import { describe, expect, it } from 'vitest';
import { findDuplicates } from '@/lib/duplicates';
import { complaintSchema, signSchema } from '@/lib/schemas';
import { dataUrl, signaturePng } from '../helpers';

const sign = { name: 'Zoë Müßig', unit: '12', consent: true, version: 1, signature: dataUrl(signaturePng()) };
const complaint = {
  lang: 'en', subject: 'Broken lift', recipient: 'Example Housing', place: 'Sample Street 1',
  letter: 'The lift has been broken for months.', organiser: 'Residents', contact: 'a@example.org', deadline: null,
};

describe('signSchema', () => {
  it('accepts a normal signature', () => expect(signSchema.safeParse(sign).success).toBe(true));
  it.each([
    ['no consent', { consent: false }],
    ['blank name', { name: '   ' }],
    ['long name', { name: 'x'.repeat(101) }],
    ['object as name', { name: { $ne: null } }],
    ['unknown field', { admin: true }],
    ['other image type', { signature: 'data:image/svg+xml;base64,AAAA' }],
  ])('rejects %s', (_name, change) => expect(signSchema.safeParse({ ...sign, ...change }).success).toBe(false));
  it('removes hidden direction characters from names', () =>
    expect(signSchema.parse({ ...sign, name: 'Ann\u202e  Lee\n' }).name).toBe('Ann Lee'));
});

describe('complaintSchema', () => {
  it('keeps paragraphs but tidies line endings', () => {
    const letter = 'First long paragraph.\r\n\r\n\r\n\r\nSecond.';
    expect(complaintSchema.parse({ ...complaint, letter }).letter).toBe('First long paragraph.\n\nSecond.');
  });
  it('allows each language once and never the language of the letter', () => {
    const tr = { lang: 'tr', subject: 'Asansör bozuk', letter: 'Asansör aylardır çalışmıyor.' };
    const accepts = (translations: object[]) => complaintSchema.safeParse({ ...complaint, translations }).success;
    expect(accepts([tr, { ...tr, lang: 'uk' }])).toBe(true);
    for (const bad of [[tr, tr], [{ ...tr, lang: 'en' }], [{ ...tr, lang: 'ar' }], [{ ...tr, letter: '' }]]) expect(accepts(bad)).toBe(false);
  });
  it('accepts only sensible goals', () => {
    for (const [goal, valid] of [[25, true], [null, true], [1, false], [2.5, false], [10_001, false]] as const) {
      expect(complaintSchema.safeParse({ ...complaint, goal }).success).toBe(valid);
    }
  });
  it('rejects impossible dates', () =>
    expect(complaintSchema.safeParse({ ...complaint, deadline: '2026-02-30' }).success).toBe(false));
});

describe('findDuplicates', () => {
  it('ignores case, accents and punctuation', () => {
    const found = findDuplicates([
      { id: 'a', name: 'José Straße', unit: 'No. 4' },
      { id: 'b', name: 'jose  strasse', unit: 'no 4' },
      { id: 'c', name: 'José Straße', unit: 'No. 5' },
    ]);
    expect([...found]).toEqual(['a', 'b']);
  });
});
