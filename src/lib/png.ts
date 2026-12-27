import 'server-only';
import { crc32, inflateSync } from 'node:zlib';
import { MAX_SIGNATURE_BYTES, MAX_SIGNATURE_SIZE } from './schemas';

const MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Accepts only the kind of PNG a browser canvas creates (8-bit RGBA, not interlaced),
 * checks every byte of its structure, and returns it without metadata.
 * Returns null for anything else, including an empty drawing.
 */
export function cleanSignaturePng(dataUrl: string): Buffer | null {
  const input = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
  if (input.length > MAX_SIGNATURE_BYTES || !input.subarray(0, 8).equals(MAGIC)) return null;

  const kept: Buffer[] = [MAGIC];
  const data: Buffer[] = [];
  let width = 0;
  let height = 0;
  let ended = false;

  for (let at = 8; at < input.length; ) {
    if (ended || at + 12 > input.length) return null;
    const length = input.readUInt32BE(at);
    const end = at + 12 + length;
    if (end > input.length) return null;
    const type = input.toString('latin1', at + 4, at + 8);
    const body = input.subarray(at + 8, end - 4);
    if (crc32(input.subarray(at + 4, end - 4)) !== input.readUInt32BE(end - 4)) return null;

    if (at === 8) {
      if (type !== 'IHDR' || length !== 13) return null;
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const format = body.subarray(8).toString('hex');
      if (!width || !height || width > MAX_SIGNATURE_SIZE.width || height > MAX_SIGNATURE_SIZE.height) return null;
      if (format !== '0806000000') return null;
      kept.push(input.subarray(at, end));
    } else if (type === 'IDAT') {
      data.push(body);
      kept.push(input.subarray(at, end));
    } else if (type === 'IEND') {
      if (length !== 0) return null;
      ended = true;
      kept.push(input.subarray(at, end));
    } else if (/^[A-Z]/.test(type)) {
      return null;
    }
    at = end;
  }
  if (!ended) return null;

  const stride = width * 4 + 1;
  let pixels: Buffer;
  try {
    pixels = inflateSync(Buffer.concat(data), { maxOutputLength: stride * height });
  } catch {
    return null;
  }
  if (pixels.length !== stride * height) return null;

  let hasInk = false;
  for (let i = 0; i < pixels.length; i++) {
    if (i % stride === 0) {
      if (pixels[i]! > 4) return null;
    } else if (pixels[i] !== 0) {
      hasInk = true;
    }
  }
  return hasInk ? Buffer.concat(kept) : null;
}
