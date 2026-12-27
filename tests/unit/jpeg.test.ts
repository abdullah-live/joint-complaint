import { describe, expect, it } from 'vitest';
import { cleanJpeg } from '@/lib/jpeg';
import { MAX_PHOTO_BYTES } from '@/lib/schemas';
import { jpeg, jpegUrl, progressiveJpeg } from '../helpers';

const clean = (bytes: Buffer) => cleanJpeg(jpegUrl(bytes));
const segment = (marker: number, body: Buffer) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
};
const insert = (extra: Buffer) => Buffer.concat([jpeg.subarray(0, 2), extra, jpeg.subarray(2)]);

describe('cleanJpeg', () => {
  it('accepts baseline and progressive photos, and its own result', () => {
    for (const photo of [jpeg, progressiveJpeg]) {
      const result = clean(photo)!;
      expect(result).toMatchObject({ width: 16, height: 12 });
      expect(clean(result.jpeg)!.jpeg).toEqual(result.jpeg);
    }
  });

  it('removes camera data, comments and anything after the picture', () => {
    const secret = Buffer.from('Exif\0\0GPS 52.5200 13.4050');
    const dirty = Buffer.concat([insert(Buffer.concat([segment(0xe1, secret), segment(0xfe, secret)])), secret]);
    const result = clean(dirty)!.jpeg;
    expect(result.includes('GPS')).toBe(false);
    expect(result).toEqual(clean(jpeg)!.jpeg);
  });

  it('refuses other files, damaged files and oversized pictures', () => {
    const huge = Buffer.from(jpeg);
    huge.writeUInt16BE(9000, huge.indexOf(Buffer.from([0xff, 0xc0])) + 5);
    for (const bad of [
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), Buffer.from([0xff, 0xd8]), jpeg.subarray(0, 60), jpeg.subarray(0, -2),
      insert(segment(0xc1, Buffer.alloc(9))), huge, Buffer.concat([jpeg.subarray(0, -2), Buffer.alloc(MAX_PHOTO_BYTES), jpeg.subarray(-2)]),
    ]) expect(clean(bad)).toBeNull();
  });
});
