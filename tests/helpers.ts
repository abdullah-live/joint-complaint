import { crc32, deflateSync } from 'node:zlib';

export function chunk(type: string, body: Buffer): Buffer {
  const typed = Buffer.concat([Buffer.from(type, 'latin1'), body]);
  const [length, crc] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(body.length);
  crc.writeUInt32BE(crc32(typed));
  return Buffer.concat([length, typed, crc]);
}

export const MAGIC = Buffer.from('89504e470d0a1a0a', 'hex');

export function header(width: number, height: number, format = '0806000000'): Buffer {
  const size = Buffer.alloc(8);
  size.writeUInt32BE(width, 0);
  size.writeUInt32BE(height, 4);
  return chunk('IHDR', Buffer.concat([size, Buffer.from(format, 'hex')]));
}

/** A small RGBA picture with a wavy line, like a drawn signature. */
export function signaturePng({ width = 300, height = 80, ink = true, extra = [] as Buffer[] } = {}): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  if (ink) {
    for (let x = 10; x < width - 10; x++) {
      const y = Math.round(height / 2 + Math.sin(x / 18) * height * 0.3);
      for (const dy of [0, 1]) raw.writeUInt32BE(0x1a1a1aff, (y + dy) * (width * 4 + 1) + 1 + x * 4);
    }
  }
  return Buffer.concat([MAGIC, header(width, height), ...extra, chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

export const dataUrl = (png: Buffer) => `data:image/png;base64,${png.toString('base64')}`;

/** Real 16 x 12 pictures: a baseline and a progressive JPEG. */
export const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAMABADASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAAUH/8QAGhAAAQUBAAAAAAAAAAAAAAAAAAQUFlJjof/EABUBAQEAAAAAAAAAAAAAAAAAAAMF/8QAGBEAAgMAAAAAAAAAAAAAAAAAAAEDExX/2gAMAwEAAhEDEQA/AJ0az4I1nw1ZgnoGCehc2JAq0f/Z', 'base64');
export const progressiveJpeg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wgARCAAMABADASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAAQG/8QAFQEBAQAAAAAAAAAAAAAAAAAAAgT/2gAMAwEAAhADEAAAAZmrXD//xAAXEAEAAwAAAAAAAAAAAAAAAAAAAhIU/9oACAEBAAEFAszMpFSL/8QAFREBAQAAAAAAAAAAAAAAAAAAABL/2gAIAQMBAT8Bl//EABYRAAMAAAAAAAAAAAAAAAAAAAACFP/aAAgBAgEBPwGxj//EABYQAQEBAAAAAAAAAAAAAAAAADEAEP/aAAgBAQAGPwIjf//EABYQAQEBAAAAAAAAAAAAAAAAAABhEP/aAAgBAQABPyHAkk//2gAMAwEAAgADAAAAEPf/xAAVEQEBAAAAAAAAAAAAAAAAAAAAEf/aAAgBAwEBPxCH/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPxAf/8QAFxAAAwEAAAAAAAAAAAAAAAAAABHwEP/aAAgBAQABPxCkUtt//9k=', 'base64');
export const jpegUrl = (bytes: Buffer) => `data:image/jpeg;base64,${bytes.toString('base64')}`;
