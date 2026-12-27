import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { jsPDF } from 'jspdf';
import { describe, expect, it } from 'vitest';
import QRCode from 'qrcode';
import { layoutNotice, layoutPdf, layoutReceipt, type PdfData } from '@/lib/pdf';
import { templates } from '@/lib/templates';
import { cleanLine, isPrintable } from '@/lib/text';
import { dataUrl, jpeg, jpegUrl, signaturePng } from '../helpers';

const font = (name: string) => readFileSync(`public/fonts/NotoSans-${name}.ttf`).toString('base64');
const fonts = { regular: font('Regular'), bold: font('Bold') };
const png = dataUrl(signaturePng());
const names = ['Jürgen Müßig', 'Şule Yıldız Çağlar', 'Łukasz Żółć', 'Ελένη Παππά', 'Олена Шевченко'];

function build(count: number, change: Partial<PdfData> = {}) {
  const data: PdfData = {
    lang: 'de', subject: 'Wiederholter Paketdiebstahl im Eingangsbereich', recipient: 'Muster Hausverwaltung GmbH\nBeispielweg 5\n12345 Musterstadt',
    place: 'Musterstraße 1, 12345 Musterstadt', organiser: 'Bewohnerinnen und Bewohner der Musterstraße 1',
    contact: 'datenschutz@example.org', letter: templates.de.landlord.letter, date: '26.12.2026',
    signatures: Array.from({ length: count }, (_, i) => ({ name: names[i % 5]!, unit: `Wohnung ${i + 1}`, date: '26.12.2026', png })),
    ...change,
  };
  return layoutPdf(new jsPDF({ unit: 'mm', format: 'a4', compress: true }), fonts, data);
}

describe('layoutPdf', () => {
  it.each([[0, 2], [1, 2], [17, 2], [18, 3], [40, 4]])('puts %i signatures on %i pages', (count, pages) => {
    const doc = build(count);
    expect(doc.getNumberOfPages()).toBe(pages);
    if (process.env.PDF_OUT) {
      mkdirSync(process.env.PDF_OUT, { recursive: true });
      writeFileSync(`${process.env.PDF_OUT}/${count}.pdf`, Buffer.from(doc.output('arraybuffer')));
    }
  });

  it('continues long letters and very long names', () => {
    const doc = build(1, {
      letter: 'Ein längerer Absatz mit Umlauten: äöüß. '.repeat(240),
      signatures: [{ name: 'Donaudampfschifffahrt'.repeat(4), unit: 'W'.repeat(100), date: '26.12.2026', png }],
    });
    expect(doc.getNumberOfPages()).toBeGreaterThan(3);
    if (process.env.PDF_OUT) writeFileSync(`${process.env.PDF_OUT}/long.pdf`, Buffer.from(doc.output('arraybuffer')));
  });
});

const save = (name: string, doc: jsPDF) => {
  if (process.env.PDF_OUT) writeFileSync(`${process.env.PDF_OUT}/${name}.pdf`, Buffer.from(doc.output('arraybuffer')));
  return doc;
};

it.each([[0, 10, 2], [18, 10, 3], [3, 100, 7]])('adds %i signatures and %i blank rows on %i pages', (signed, blankRows, pages) => {
  expect(save(`blank-${signed}-${blankRows}`, build(signed, { blankRows })).getNumberOfPages()).toBe(pages);
});

it.each([['short', 'Aufzug seit Monaten außer Betrieb'], ['long', 'Sehr langer Betreff über den Aufzug '.repeat(5).slice(0, 150)]])(
  'keeps the notice with a %s subject on one page',
  (name, subject) => {
    const url = `https://a-rather-long-host-name.example.org/c/${'x'.repeat(22)}`;
    const notice = { lang: 'de' as const, subject, recipient: 'Muster Hausverwaltung GmbH\nBeispielweg 5', deadline: '31.01.2027', url, headline: '', signed: null };
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    expect(save(`notice-${name}`, layoutNotice(doc, fonts, notice, QRCode.create(url, { errorCorrectionLevel: 'M' }).modules)).getNumberOfPages()).toBe(1);
  },
);

it('puts photos with captions on their own pages after the signatures', () => {
  const [wide, tall] = [{ width: 1600, height: 1200 }, { width: 900, height: 1600 }];
  const photos = [wide, tall, wide].map((size, i) => ({ ...size, jpeg: jpegUrl(jpeg), caption: `Beschädigte Tür ${i + 1} `.repeat(i === 1 ? 9 : 1).trim() }));
  const doc = save('photos', build(2, { photos }));
  expect(doc.getNumberOfPages()).toBe(4);
  // jsPDF keeps each page's drawing commands: signatures are PNG images on page 2, photos follow on pages 3 and 4.
  const pages = (doc.internal as unknown as { pages: string[][] }).pages.slice(1).map((p) => p.join('\n').match(/\/I\d+ Do/g)?.length ?? 0);
  expect(pages).toEqual([0, 2, 2, 1]);
});

it('never prints one picture in place of another', () => {
  // The checksum that jsPDF names pictures by when they have no name of their own
  const checksum = (bytes: Buffer) => bytes.reduce((sum, byte) => (Math.imul(sum, 31) + byte) | 0, 0);
  // Bytes after the end of a JPEG are ignored, so they can give the photo the checksum of the signature.
  const signature = signaturePng();
  let [rest, tail] = [(checksum(signature) - checksum(Buffer.concat([jpeg, Buffer.alloc(8)]))) >>> 0, [] as number[]];
  for (let i = 0; i < 8; i++) [rest, tail] = [Math.floor(rest / 31), [rest % 31, ...tail]];
  const photo = Buffer.concat([jpeg, Buffer.from(tail)]);
  expect(checksum(photo)).toBe(checksum(signature));

  const doc = build(1, { photos: [{ width: 16, height: 12, jpeg: jpegUrl(photo), caption: '' }] });
  const { pages } = doc.internal as unknown as { pages: string[][] };
  const drawn = pages.slice(1).flatMap((page) => page.join('\n').match(/\/I\d+ Do/g) ?? []);
  expect(drawn).toHaveLength(2);
  expect(new Set(drawn).size).toBe(2);
  // The photo itself is in the file.
  expect(doc.output().match(/\/Filter \/DCTDecode/g)).toHaveLength(1);
});

it('fits everything on the notice, also with the longest texts', () => {
  const url = `https://a-rather-long-host-name.example.org/c/${'x'.repeat(22)}`;
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'M' });
  for (const [name, headline, subject] of [
    ['headline', 'Funktioniert Ihre Heizung auch nicht?', 'Heizung im Lindenhof reparieren'],
    ['longest', 'W'.repeat(38) + ' ' + 'W'.repeat(41), 'Sehr langer Betreff über den Aufzug '.repeat(5).slice(0, 150)],
  ] as const) {
    // Not compressed, so the position of every line can be read from the file.
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: false });
    const data = { lang: 'de' as const, subject, recipient: 'Muster GmbH', deadline: '31.01.2027', url, headline, signed: { count: 18, day: '26.12.2026' } };
    save(`notice-${name}`, layoutNotice(doc, fonts, data, modules));
    const rows = [...doc.output().matchAll(/([\d.]+) Td/g)].map((m) => Number(m[1]));
    expect(rows.length).toBeGreaterThan(6);
    expect(Math.min(...rows)).toBeGreaterThan(20);
  }
});

it('gives signers a confirmation with their private link', () => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const receipt = {
    lang: 'de' as const, subject: 'Heizung reparieren', recipient: 'Muster GmbH\nBeispielweg 5', place: 'Musterstraße 1', letter: templates.de.heating.letter,
    name: names[1]!, signedAt: '26.12.2026, 19:30', withdrawUrl: `https://example.org/withdraw#${'x'.repeat(43)}`, statusUrl: 'https://example.org/c/x',
  };
  expect(save('receipt', layoutReceipt(doc, fonts, receipt)).getNumberOfPages()).toBe(1);
});

it('prints umlauts the same however they were typed', () => {
  const print = (form: 'NFC' | 'NFD') => {
    const [notice, receipt] = [new jsPDF({ unit: 'mm', format: 'a4' }), new jsPDF({ unit: 'mm', format: 'a4' })];
    const base = { lang: 'de' as const, subject: 'Tür überprüfen', recipient: 'Müller GmbH' };
    const url = 'https://example.org/c/x';
    layoutNotice(notice, fonts, { ...base, deadline: null, url, headline: 'Fällt sie ständig aus?'.normalize(form), signed: null }, QRCode.create(url, {}).modules);
    layoutReceipt(receipt, fonts, {
      ...base, place: 'Köln', letter: 'Schöne Grüße', name: 'Jürgen Größmann'.normalize(form), signedAt: '1.1.2027', withdrawUrl: url, statusUrl: url,
    });
    return [notice, receipt].map((doc) => (doc.internal as unknown as { pages: string[][] }).pages[1]);
  };
  expect(print('NFD')).toEqual(print('NFC'));
});

it('has every letter that it accepts, in both weights', () => {
  const doc = build(1);
  const accepted = Array.from({ length: 0x3000 }, (_, code) => code).filter((code) => /\p{L}/u.test(String.fromCodePoint(code)) && isPrintable(String.fromCodePoint(code)));
  expect(accepted.length).toBeGreaterThan(1000);
  for (const style of ['normal', 'bold']) {
    doc.setFont(doc.getFont().fontName, style);
    const { codeMap } = (doc.getFont() as unknown as { metadata: { cmap: { unicode: { codeMap: Record<number, number> } } } }).metadata.cmap.unicode;
    expect(accepted.filter((code) => !codeMap[code]).map((code) => String.fromCodePoint(code))).toEqual([]);
  }
});

it('accepts special letters of European languages, but no other alphabets', () => {
  for (const letter of 'äÄöÖüÜßẞéÉèêçÇşŞğĞıİłŁčČőŐűŰžŽšŠćĆńŃřŘåÅøØæÆœŒñÑðÐþÞșȘțȚģķļņāēīūėųąęőŵŷ') {
    for (const form of ['NFC', 'NFD'] as const) expect(isPrintable(cleanLine(letter.normalize(form)))).toBe(true);
  }
  for (const other of ['محمد', 'שרה', '王伟', 'さくら', 'カナ', '김민수', 'राम', 'রহিম', 'தமிழ்', 'สมชาย', 'გიორგი', 'Արամ', 'ሰላም', 'Ϣϣ']) expect(isPrintable(other)).toBe(false);
});

it('knows which characters the font can print', () => {
  for (const name of [...names, 'Zoë O’Brien-Smith', 'Ægir Þór', 'STRAẞE 5 § 2. OG', 'Nguyễn Văn Ân', 'José Muñoz Ñandú']) expect(isPrintable(name)).toBe(true);
  for (const name of ['محمد', '王芳', 'Ann 🙂', 'علی', '山田', '김민수', 'Ann 王']) expect(isPrintable(name)).toBe(false);
});
