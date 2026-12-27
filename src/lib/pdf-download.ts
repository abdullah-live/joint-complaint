import { layoutNotice, layoutPdf, layoutReceipt, type NoticeData, type PdfData, type ReceiptData } from './pdf';
import { SIGNATURE_BATCH } from './schemas';

/** Pictures are fetched in parts, because together they could be too large for one answer. */
export type ExportData = Omit<PdfData, 'photos' | 'signatures'> & {
  photos: { src: string; caption: string; width: number; height: number }[];
  signatures: { id: string; name: string; unit: string; date: string }[];
};

async function loadSignatures(id: string, list: ExportData['signatures']): Promise<PdfData['signatures']> {
  const images: Record<string, string> = {};
  for (let i = 0; i < list.length; i += SIGNATURE_BATCH) {
    const ids = list.slice(i, i + SIGNATURE_BATCH).map((s) => s.id).join(',');
    const response = await fetch(`/api/complaints/${id}/signatures?ids=${ids}`);
    if (!response.ok) throw new Error('signatures');
    Object.assign(images, ((await response.json()) as { images: Record<string, string> }).images);
  }
  // Someone may have withdrawn a moment ago; their entry is then left out.
  return list.flatMap(({ id: key, ...signer }) => (images[key] ? [{ ...signer, png: images[key] }] : []));
}

async function loadBase64(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('file');
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

async function start() {
  const [{ jsPDF }, regular, bold] = await Promise.all([
    import('jspdf'),
    loadBase64('/fonts/NotoSans-Regular.ttf'),
    loadBase64('/fonts/NotoSans-Bold.ttf'),
  ]);
  return { doc: new jsPDF({ unit: 'mm', format: 'a4', compress: true }), fonts: { regular, bold } };
}

const fileName = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'complaint';

/** Builds the PDF in the organiser's browser, so no server ever stores the finished document. */
export async function downloadPdf(id: string, data: ExportData) {
  const [{ doc, fonts }, signatures, photos] = await Promise.all([
    start(),
    loadSignatures(id, data.signatures),
    Promise.all(data.photos.map(async ({ src, ...photo }) => ({ ...photo, jpeg: `data:image/jpeg;base64,${await loadBase64(src)}` }))),
  ]);
  layoutPdf(doc, fonts, { ...data, signatures, photos }).save(`${fileName(data.subject)}.pdf`);
}

/** For the signer. Made in their own browser; the app keeps no copy. */
export async function downloadReceipt(data: ReceiptData) {
  const { doc, fonts } = await start();
  layoutReceipt(doc, fonts, data).save(`${fileName(data.subject)}-${data.lang === 'de' ? 'Bestaetigung' : 'confirmation'}.pdf`);
}

export async function downloadNotice(data: NoticeData) {
  const [{ doc, fonts }, { default: QRCode }] = await Promise.all([start(), import('qrcode')]);
  const { modules } = QRCode.create(data.url, { errorCorrectionLevel: 'M' });
  layoutNotice(doc, fonts, data, modules).save(`${fileName(data.subject)}-QR.pdf`);
}
