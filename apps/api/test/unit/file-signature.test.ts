import { describe, expect, it } from 'vitest';
import { validateFileMagicBytes } from '../../src/utils/file-signature';

describe('File Signature & Magic Bytes Validator (SEC-004)', () => {
  it('validates authentic PDF files starting with %PDF-', () => {
    const validPdf = Buffer.from('%PDF-1.7\nSample content');
    expect(validateFileMagicBytes(validPdf, '.pdf')).toBe(true);
    expect(validateFileMagicBytes(validPdf, 'pdf')).toBe(true);

    const fakePdf = Buffer.from('NOT A PDF FILE');
    expect(validateFileMagicBytes(fakePdf, '.pdf')).toBe(false);
  });

  it('validates PNG headers', () => {
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(validateFileMagicBytes(validPng, '.png')).toBe(true);

    const fakePng = Buffer.from([0x00, 0x00, 0x00, 0x00]);
    expect(validateFileMagicBytes(fakePng, '.png')).toBe(false);
  });

  it('validates JPEG headers', () => {
    const validJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    expect(validateFileMagicBytes(validJpg, '.jpg')).toBe(true);
    expect(validateFileMagicBytes(validJpg, '.jpeg')).toBe(true);

    const fakeJpg = Buffer.from([0xff, 0x00, 0x00, 0x00]);
    expect(validateFileMagicBytes(fakeJpg, '.jpg')).toBe(false);
  });

  it('validates ZIP and DOCX headers', () => {
    const validZip = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
    expect(validateFileMagicBytes(validZip, '.zip')).toBe(true);
    expect(validateFileMagicBytes(validZip, '.docx')).toBe(true);

    const fakeZip = Buffer.from([0x50, 0x00, 0x00, 0x00]);
    expect(validateFileMagicBytes(fakeZip, '.zip')).toBe(false);
  });

  it('validates MP4 files with ftyp box', () => {
    const validMp4 = Buffer.from([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70]);
    expect(validateFileMagicBytes(validMp4, '.mp4')).toBe(true);

    const fakeMp4 = Buffer.from([0x00, 0x00, 0x00, 0x20, 0x00, 0x00, 0x00, 0x00]);
    expect(validateFileMagicBytes(fakeMp4, '.mp4')).toBe(false);
  });

  it('rejects truncated buffers (< 4 bytes)', () => {
    const truncated = Buffer.from([0x25, 0x50]);
    expect(validateFileMagicBytes(truncated, '.pdf')).toBe(false);
  });

  it('allows plain text files without strict signature requirement, including <4 byte non-empty files', () => {
    const txtBuffer = Buffer.from('Hello world plain text');
    expect(validateFileMagicBytes(txtBuffer, '.txt')).toBe(true);
    expect(validateFileMagicBytes(Buffer.from('Hi'), '.txt')).toBe(true);
    expect(validateFileMagicBytes(Buffer.from(''), '.txt')).toBe(false);
  });
});
