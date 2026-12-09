import { describe, expect, it } from 'vitest';
import { detectImageMimeType } from '../../middleware/upload.js';

describe('Image Magic-Byte Validation', () => {
  it('detects valid JPEG, PNG, and WEBP headers', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = Buffer.concat([
      Buffer.from('RIFF', 'ascii'),
      Buffer.from([0, 0, 0, 0]),
      Buffer.from('WEBP', 'ascii')
    ]);

    expect(detectImageMimeType(jpeg)).toBe('image/jpeg');
    expect(detectImageMimeType(png)).toBe('image/png');
    expect(detectImageMimeType(webp)).toBe('image/webp');
  });

  it('rejects spoofed text or executable payloads pretending to be images', () => {
    const spoofed = Buffer.from('#!/bin/bash\nrm -rf /', 'utf8');
    const tiny = Buffer.from([0xff, 0xd8]);
    expect(detectImageMimeType(spoofed)).toBeNull();
    expect(detectImageMimeType(tiny)).toBeNull();
  });
});
