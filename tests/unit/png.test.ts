import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { cleanSignaturePng } from '@/lib/png';
import { chunk, dataUrl, header, MAGIC, signaturePng } from '../helpers';

const clean = (png: Buffer) => cleanSignaturePng(dataUrl(png));
const end = chunk('IEND', Buffer.alloc(0));

describe('cleanSignaturePng', () => {
  it('accepts a drawn signature unchanged', () => {
    const png = signaturePng();
    expect(clean(png)?.equals(png)).toBe(true);
  });
  it('removes metadata', () => {
    const png = signaturePng({ extra: [chunk('tEXt', Buffer.from('GPS secret'))] });
    expect(clean(png)?.includes('GPS secret')).toBe(false);
  });
  it('rejects an empty drawing', () => expect(clean(signaturePng({ ink: false }))).toBeNull());
  it('rejects other files', () => expect(clean(Buffer.from('<svg onload=alert(1)>'))).toBeNull());
  it('rejects cut-off files', () => expect(clean(signaturePng().subarray(0, -12))).toBeNull());
  it('rejects data hidden after the end', () =>
    expect(clean(Buffer.concat([signaturePng(), Buffer.from('<script>')]))).toBeNull());
  it('rejects damaged data', () => {
    const png = signaturePng();
    png[50]! ^= 0xff;
    expect(clean(png)).toBeNull();
  });
  it('rejects oversized dimensions', () => {
    expect(clean(signaturePng({ width: 900, height: 360 }))).not.toBeNull();
    expect(clean(signaturePng({ width: 901 }))).toBeNull();
    expect(clean(signaturePng({ height: 361 }))).toBeNull();
  });
  it('stops decompression bombs', () => {
    const bomb = deflateSync(Buffer.alloc(50_000_000, 1));
    expect(clean(Buffer.concat([MAGIC, header(10, 10), chunk('IDAT', bomb), end]))).toBeNull();
  });
  it('rejects unsupported colour formats', () =>
    expect(clean(Buffer.concat([MAGIC, header(10, 10, '0802000000'), end]))).toBeNull());
});
