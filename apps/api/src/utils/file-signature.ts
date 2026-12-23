/**
 * Validates file buffer against known magic byte signatures (SEC-004).
 * Returns true if valid or if extension does not require signature checks (e.g. .txt).
 */
export function validateFileMagicBytes(buffer: Buffer, extWithDot: string): boolean {
  const ext = extWithDot.toLowerCase().startsWith('.')
    ? extWithDot.toLowerCase().slice(1)
    : extWithDot.toLowerCase();

  if (ext === 'txt' || ext === 'doc') {
    // Plain text or legacy doc format can be shorter than 4 bytes
    return buffer.length > 0;
  }

  if (buffer.length < 4) {
    return false;
  }

  switch (ext) {
    case 'pdf':
      // PDF header: %PDF (0x25 0x50 0x44 0x46)
      return buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;

    case 'png':
      // PNG header: \x89PNG\r\n\x1a\n (0x89 0x50 0x4E 0x47)
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;

    case 'jpg':
    case 'jpeg':
      // JPEG SOI: 0xFF 0xD8 0xFF
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

    case 'gif':
      // GIF87a or GIF89a: 0x47 0x49 0x46 0x38
      return buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38;

    case 'webp':
      // RIFF....WEBP (0x52 0x49 0x46 0x46 ... 0x57 0x45 0x42 0x50)
      if (buffer.length < 12) return false;
      return (
        buffer[0] === 0x52 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x46 &&
        buffer[8] === 0x57 &&
        buffer[9] === 0x45 &&
        buffer[10] === 0x42 &&
        buffer[11] === 0x50
      );

    case 'zip':
    case 'docx':
      // PK.. (0x50 0x4B 0x03 0x04)
      return buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05);

    case 'mp4':
      // ftyp box at offset 4: 0x66 0x74 0x79 0x70
      if (buffer.length < 8) return false;
      return buffer[4] === 0x66 && buffer[5] === 0x74 && buffer[6] === 0x79 && buffer[7] === 0x70;

    case 'webm':
      // Matroska / EBML: 0x1A 0x45 0xDF 0xA3
      return buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;

    case 'txt':
    case 'doc':
      // Plain text or legacy doc format
      return buffer.length > 0;

    default:
      return true;
  }
}
