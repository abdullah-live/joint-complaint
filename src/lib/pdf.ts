import type { jsPDF as JsPdf } from 'jspdf';
import type { Locale } from './schemas';
import { isPrintable } from './text';

export type PdfData = {
  lang: Locale;
  subject: string;
  recipient: string;
  place: string;
  letter: string;
  organiser: string;
  contact: string;
  date: string;
  signatures: { name: string; unit: string; date: string; png: string }[];
  /** Empty rows for people who sign the printed letter by hand. */
  blankRows?: number;
  photos?: { jpeg: string; caption: string; width: number; height: number }[];
};

type Fonts = { regular: string; bold: string };

const TEXT = {
  de: {
    place: 'Ort', date: 'Datum', from: 'Eingereicht von', signatures: 'Unterschriften',
    enclosed: (n: number) => (n === 1 ? 'Anlage: 1 Unterschrift' : `Anlage: ${n} Unterschriften`),
    list: 'Anlage: Unterschriftenliste', photos: 'Fotos',
    enclosedPhotos: (n: number) => (n === 1 ? 'Anlage: 1 Foto' : `Anlage: ${n} Fotos`),
    intro: 'Diese Personen unterstützen die Beschwerde:',
    paper: (contact: string) => `Wer auf Papier unterschreibt, unterstützt die Beschwerde und willigt ein, dass Name, Anschrift und Unterschrift an den Empfänger weitergegeben werden. Die Teilnahme ist freiwillig. Kontakt für Fragen und Widerruf: ${contact}`,
    none: 'Es liegen noch keine Unterschriften vor.',
    name: 'Name', unit: 'Anschrift / Wohnung', signature: 'Unterschrift',
    page: (n: number, of: number) => `Seite ${n} von ${of}`,
  },
  en: {
    place: 'Place', date: 'Date', from: 'Submitted by', signatures: 'Signatures',
    enclosed: (n: number) => (n === 1 ? 'Enclosed: 1 signature' : `Enclosed: ${n} signatures`),
    list: 'Enclosed: list of signatures', photos: 'Photos',
    enclosedPhotos: (n: number) => (n === 1 ? 'Enclosed: 1 photo' : `Enclosed: ${n} photos`),
    intro: 'These people support the complaint:',
    paper: (contact: string) => `By signing on paper, you support the complaint and agree that your name, address and signature are passed to the recipient. Signing is voluntary. Contact for questions and withdrawal: ${contact}`,
    none: 'There are no signatures yet.',
    name: 'Name', unit: 'Address / apartment', signature: 'Signature',
    page: (n: number, of: number) => `Page ${n} of ${of}`,
  },
};

type Rgb = [number, number, number];
const INK: Rgb = [22, 22, 22];
const MUTED: Rgb = [87, 87, 87];
const LINE: Rgb = [190, 190, 190];

const [W, H, M] = [210, 297, 22];
const BOTTOM = H - 22;

/** Joins letters typed as "u" plus separate dots into one "ü"; the PDF would print the dots beside the letter. */
const composed = (text: string) => text.normalize('NFC');

function addFonts(doc: JsPdf, fonts: Fonts) {
  doc.addFileToVFS('NotoSans-Regular.ttf', fonts.regular);
  doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
  doc.addFileToVFS('NotoSans-Bold.ttf', fonts.bold);
  doc.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');
}

/** Lays out the letter and the signature table. `doc` must be an empty A4 jsPDF document in mm. */
export function layoutPdf(doc: JsPdf, fonts: Fonts, data: PdfData): JsPdf {
  const t = TEXT[data.lang];
  const width = W - 2 * M;
  const blank = data.blankRows ?? 0;
  const photos = data.photos ?? [];
  let y = M;

  addFonts(doc, fonts);
  doc.setProperties({ title: data.subject });

  const font = (style: 'normal' | 'bold', size: number, color: Rgb) => {
    doc.setFont('NotoSans', style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  // The font must be set before splitting, because the line width depends on it.
  const split = (text: string, max: number): string[] => doc.splitTextToSize(text, max);
  const page = () => {
    doc.addPage();
    y = M;
  };

  const rows = (text: string[], step: number) => {
    for (const row of text) {
      if (y > BOTTOM) page();
      doc.text(row, M, y);
      y += step;
    }
  };

  // Address on the left and date on the right, as in a business letter
  y = 34;
  font('normal', 10.5, INK);
  doc.text(data.date, W - M, y, { align: 'right' });
  rows(split(data.recipient, 95), 5.2);
  y = Math.max(y + 14, 72);

  font('bold', 11.5, INK);
  rows(split(data.subject, width), 5.8);
  font('normal', 10, INK);
  rows(split(`${t.place}: ${data.place}`, width), 5.2);
  y += 7;

  // Letter
  font('normal', 10, INK);
  for (const paragraph of data.letter.split('\n\n')) {
    const lines = split(paragraph, width);
    lines.forEach((row, i) => {
      // Do not leave the first line of a longer paragraph alone at the page end.
      const needed = i === 0 && lines.length > 1 ? 5.2 : 0;
      if (y + needed > BOTTOM) page();
      doc.text(row, M, y);
      y += 5.2;
    });
    y += 3.2;
  }

  y += 5;
  font('normal', 9, MUTED);
  rows([
    ...split(`${t.from}: ${data.organiser}`, width),
    blank ? t.list : t.enclosed(data.signatures.length),
    ...(photos.length ? [t.enclosedPhotos(photos.length)] : []),
  ], 4.8);

  // Signature table
  const x = { n: M + 5, name: M + 12, unit: M + 62, sign: M + 107, date: M + width - 2 };
  const tableHead = () => {
    font('bold', 8.5, INK);
    doc.text('#', x.n, y + 5.3, { align: 'center' });
    doc.text(t.name, x.name, y + 5.3);
    doc.text(t.unit, x.unit, y + 5.3);
    doc.text(t.signature, x.sign, y + 5.3);
    doc.text(t.date, x.date, y + 5.3, { align: 'right' });
    y += 8;
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.4);
    doc.line(M, y, W - M, y);
  };

  page();
  font('bold', 11.5, INK);
  // With blank rows the final number is not known yet.
  doc.text(blank ? t.signatures : `${t.signatures} (${data.signatures.length})`, M, y);
  y += 7;
  font('normal', 9, MUTED);
  rows(split(blank ? t.paper(data.contact) : data.signatures.length ? t.intro : t.none, width), 4.6);
  y += 1.4;
  if (data.signatures.length || blank) tableHead();

  data.signatures.forEach((s, i) => {
    font('normal', 8.5, INK);
    const name = split(s.name, x.unit - x.name - 3);
    const unit = split(s.unit, x.sign - x.unit - 3);
    const height = Math.max(13, Math.max(name.length, unit.length) * 4 + 5);
    if (y + height > BOTTOM) {
      page();
      tableHead();
      font('normal', 8.5, INK);
    }
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.line(M, y + height, W - M, y + height);
    doc.text(name, x.name, y + 6);
    doc.text(unit, x.unit, y + 6);
    doc.text(s.date, x.date, y + 6, { align: 'right' });

    const size = doc.getImageProperties(s.png);
    const scale = Math.min(34 / size.width, 11 / size.height);
    const [w, h] = [size.width * scale, size.height * scale];
    // Every picture gets its own name. Otherwise jsPDF names it by a short checksum, and a signature
    // made to match the checksum of a photo would be printed in place of that photo.
    doc.addImage(s.png, 'PNG', x.sign, y + (height - h) / 2, w, h, `signature-${i}`, 'FAST');

    font('normal', 8.5, MUTED);
    doc.text(String(i + 1), x.n, y + 6, { align: 'center' });
    y += height;
  });

  for (let i = 0; i < blank; i++) {
    const height = 13;
    if (y + height > BOTTOM) {
      page();
      tableHead();
    }
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.line(M, y + height, W - M, y + height);
    font('normal', 8.5, MUTED);
    doc.text(String(data.signatures.length + i + 1), x.n, y + 6, { align: 'center' });
    y += height;
  }

  // Photos come last, on their own pages, so they can be stapled behind the letter and the signatures.
  photos.forEach((photo, i) => {
    const scale = Math.min(width / photo.width, 100 / photo.height);
    const [w, h] = [photo.width * scale, photo.height * scale];
    font('normal', 9, INK);
    const caption = split(`${i + 1}. ${photo.caption}`, width);
    if (i === 0 || y + h + 6 + caption.length * 4.6 > BOTTOM) page();
    if (i === 0) {
      font('bold', 11.5, INK);
      doc.text(`${t.photos} (${photos.length})`, M, y);
      y += 7;
    }
    doc.addImage(photo.jpeg, 'JPEG', M, y, w, h, `photo-${i}`, 'FAST');
    y += h + 5;
    font('normal', 9, INK);
    rows(caption, 4.6);
    y += 5;
  });

  const pages = doc.getNumberOfPages();
  for (let n = 1; n <= pages; n++) {
    doc.setPage(n);
    font('normal', 8, MUTED);
    doc.text(t.page(n, pages), W - M, H - 11, { align: 'right' });
  }
  return doc;
}

export type ReceiptData = {
  lang: Locale;
  subject: string;
  recipient: string;
  place: string;
  letter: string;
  name: string;
  signedAt: string;
  withdrawUrl: string;
  statusUrl: string;
};

const RECEIPT = {
  de: {
    title: 'Bestätigung Ihrer Unterschrift', name: 'Name', signed: 'Unterschrieben am', to: 'An', place: 'Ort',
    withdraw: 'Mit diesem privaten Link können Sie Ihre Unterschrift widerrufen. Geben Sie ihn nicht weiter:',
    status: 'Hier sehen Sie, wie es mit der Beschwerde weitergeht:', letter: 'Der Brief, den Sie unterschrieben haben',
  },
  en: {
    title: 'Confirmation of your signature', name: 'Name', signed: 'Signed on', to: 'To', place: 'Place',
    withdraw: 'With this private link you can withdraw your signature. Do not pass it on:',
    status: 'Here you can see how the complaint progresses:', letter: 'The letter you signed',
  },
};

/** For one signer: what they signed and how to withdraw it. Contains nobody else's details. */
export function layoutReceipt(doc: JsPdf, fonts: Fonts, data: ReceiptData): JsPdf {
  const t = RECEIPT[data.lang];
  addFonts(doc, fonts);
  doc.setProperties({ title: t.title });
  let y = 34;
  const write = (text: string, style: 'normal' | 'bold', size: number, step: number, link?: string) => {
    doc.setFont('NotoSans', style);
    doc.setFontSize(size);
    doc.setTextColor(...INK);
    for (const row of doc.splitTextToSize(composed(text), W - 2 * M) as string[]) {
      if (y > BOTTOM) {
        doc.addPage();
        y = M;
      }
      if (link) doc.textWithLink(row, M, y, { url: link });
      else doc.text(row, M, y);
      y += step;
    }
  };
  write(t.title, 'bold', 16, 9);
  if (isPrintable(data.name)) write(`${t.name}: ${data.name}`, 'normal', 10, 5.4);
  write(`${t.signed}: ${data.signedAt}`, 'normal', 10, 5.4);
  y += 5;
  write(t.withdraw, 'normal', 10, 5.4);
  write(data.withdrawUrl, 'normal', 9, 5.4, data.withdrawUrl);
  y += 3;
  write(t.status, 'normal', 10, 5.4);
  write(data.statusUrl, 'normal', 9, 5.4, data.statusUrl);
  y += 5;
  doc.setDrawColor(...LINE);
  doc.line(M, y, W - M, y);
  y += 10;
  write(t.letter, 'bold', 11.5, 8);
  write(data.subject, 'bold', 10, 5.4);
  write(`${t.to}: ${data.recipient.replace(/\n/g, ', ')}`, 'normal', 10, 5.4);
  write(`${t.place}: ${data.place}`, 'normal', 10, 5.4);
  y += 5;
  for (const paragraph of data.letter.split('\n\n')) {
    write(paragraph, 'normal', 10, 5.2);
    y += 3.2;
  }
  return doc;
}

export type NoticeData = {
  lang: Locale;
  subject: string;
  recipient: string;
  deadline: string | null;
  url: string;
  /** A question or slogan in the organiser's own words. */
  headline: string;
  signed: { count: number; day: string } | null;
};
type QrModules = { size: number; data: ArrayLike<number | boolean> };

const NOTICE = {
  de: {
    collect: 'Wir sammeln Unterschriften für eine gemeinsame Beschwerde.', to: 'An', until: 'Unterschreiben bis',
    how: 'Code mit dem Handy scannen, Brief lesen, unterschreiben.', link: 'Oder diese Adresse öffnen:',
    signed: (n: number, day: string) => (n === 1 ? `1 Person hat schon unterschrieben (Stand ${day}).` : `${n} Personen haben schon unterschrieben (Stand ${day}).`),
  },
  en: {
    collect: 'We are collecting signatures for a joint complaint.', to: 'To', until: 'Sign by',
    how: 'Scan the code with your phone, read the letter, sign it.', link: 'Or open this address:',
    signed: (n: number, day: string) => (n === 1 ? `1 person has already signed (as of ${day}).` : `${n} people have already signed (as of ${day}).`),
  },
};

/** One A4 page with a large QR code to hang up in the building. */
export function layoutNotice(doc: JsPdf, fonts: Fonts, data: NoticeData, qr: QrModules): JsPdf {
  const t = NOTICE[data.lang];
  const width = W - 2 * M;
  addFonts(doc, fonts);
  doc.setProperties({ title: data.subject });
  doc.setTextColor(...INK);
  let y = 40;
  const write = (text: string, style: 'normal' | 'bold', size: number, step: number) => {
    doc.setFont('NotoSans', style);
    doc.setFontSize(size);
    for (const row of doc.splitTextToSize(composed(text), width) as string[]) {
      doc.text(row, M, y);
      y += step;
    }
  };

  // Long subjects get smaller type, so everything stays on one page.
  if (data.headline) {
    write(data.headline, 'bold', 30, 13.5);
    y += 1;
  }
  const size = data.headline ? 16 : data.subject.length > 90 ? 22 : 30;
  write(data.subject, 'bold', size, size * 0.45);
  y += data.headline ? 3 : 5;
  write(t.collect, 'normal', 15, 7.5);
  write(`${t.to}: ${data.recipient.split('\n')[0]}`, 'normal', 15, 7.5);
  if (data.signed) write(t.signed(data.signed.count, data.signed.day), 'normal', 15, 7.5);
  if (data.deadline) write(`${t.until}: ${data.deadline}`, 'bold', 15, 7.5);

  // Drawn as shapes instead of a picture, so it prints sharply.
  const top = Math.max(y + 4, 112);
  const side = Math.min(100, H - 54 - top);
  const cell = side / qr.size;
  doc.setFillColor(0, 0, 0);
  for (let row = 0; row < qr.size; row++) {
    for (let start = 0; start < qr.size; start++) {
      if (!qr.data[row * qr.size + start]) continue;
      let end = start + 1;
      while (end < qr.size && qr.data[row * qr.size + end]) end++;
      // Rows overlap slightly. Without that, hairline gaps can make the code unreadable.
      doc.rect(M + start * cell, top + row * cell, (end - start) * cell, cell + 0.12, 'F');
      start = end;
    }
  }

  y = top + side + 13;
  write(t.how, 'bold', 15, 7.5);
  y += 1;
  write(t.link, 'normal', 10, 5);
  write(data.url, 'normal', 10, 5);
  return doc;
}
