import 'server-only';
import { MAX_PHOTO_BYTES, MAX_PHOTO_SIDE } from './schemas';

const JFIF = Buffer.from('ffe000104a46494600010100000100010000', 'hex');
// Tables, baseline or progressive frame, restart interval, scan.
const KEEP = new Set([0xdb, 0xc4, 0xc0, 0xc2, 0xdd, 0xda]);

export type Photo = { jpeg: Buffer; width: number; height: number };

/**
 * Checks the structure of a JPEG and returns it without any metadata, so no camera data
 * or GPS position is ever stored. Returns null for anything that is not a plain photo.
 */
export function cleanJpeg(dataUrl: string): Photo | null {
  const input = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
  if (input.length > MAX_PHOTO_BYTES || input.length < 4 || input.readUInt16BE(0) !== 0xffd8) return null;

  const kept: Buffer[] = [input.subarray(0, 2), JFIF];
  let size: { width: number; height: number } | null = null;
  let scans = 0;

  for (let at = 2; at + 2 <= input.length; ) {
    if (input[at] !== 0xff) return null;
    const marker = input[at + 1]!;
    if (marker === 0xd9) {
      if (!size || !scans) return null;
      kept.push(input.subarray(at, at + 2));
      return { jpeg: Buffer.concat(kept), ...size };
    }
    if (at + 4 > input.length) return null;
    const length = input.readUInt16BE(at + 2);
    let end = at + 2 + length;
    if (length < 2 || end > input.length) return null;
    const metadata = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;
    if (!metadata && !KEEP.has(marker)) return null;

    if (marker === 0xc0 || marker === 0xc2) {
      if (size || length < 8) return null;
      const [height, width, parts] = [input.readUInt16BE(at + 5), input.readUInt16BE(at + 7), input[at + 9]!];
      if (!width || !height || width > MAX_PHOTO_SIDE || height > MAX_PHOTO_SIDE || (parts !== 1 && parts !== 3)) return null;
      size = { width, height };
    }
    if (marker === 0xda) {
      if (!size) return null;
      scans++;
      // Picture data runs until the next marker that is neither escaped data nor a restart mark.
      while (end + 1 < input.length && !(input[end] === 0xff && input[end + 1] !== 0 && !(input[end + 1]! >= 0xd0 && input[end + 1]! <= 0xd7))) end++;
    }
    if (!metadata) kept.push(input.subarray(at, end));
    at = end;
  }
  return null;
}
