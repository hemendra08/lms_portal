import { createWriteStream } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { MultipartFile } from '@fastify/multipart';
import { validateFileMagicBytes } from './file-signature.js';

export class UploadValidationError extends Error {
  constructor(
    public readonly code: 'INVALID_FILE_SIGNATURE' | 'FILE_TOO_LARGE',
    message: string,
  ) {
    super(message);
    this.name = 'UploadValidationError';
  }
}

/**
 * Streams a Fastify multipart file directly to disk without buffering the entire file in memory.
 * Validates magic bytes on the initial chunk, enforces maxBytes while streaming, and deletes
 * any partial file if validation or streaming fails.
 */
export async function streamMultipartFileToDisk(params: {
  fileData: MultipartFile;
  destPath: string;
  ext: string;
  maxBytes: number;
  maxSizeLabel?: string;
}): Promise<{ bytesWritten: number }> {
  const { fileData, destPath, ext, maxBytes, maxSizeLabel } = params;
  let bytesWritten = 0;
  let magicChecked = false;

  const guardTransform = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      if (!magicChecked) {
        magicChecked = true;
        if (!validateFileMagicBytes(chunk, ext)) {
          const formattedExt = ext.startsWith('.') ? ext : `.${ext}`;
          callback(
            new UploadValidationError(
              'INVALID_FILE_SIGNATURE',
              `File content does not match the expected magic byte signature for extension ${formattedExt}`,
            ),
          );
          return;
        }
      }

      bytesWritten += chunk.length;
      if (bytesWritten > maxBytes) {
        const limitMsg = maxSizeLabel
          ? `File exceeds maximum allowed size of ${maxSizeLabel}`
          : `File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))}MB`;
        callback(new UploadValidationError('FILE_TOO_LARGE', limitMsg));
        return;
      }

      callback(null, chunk);
    },
  });

  const writeStream = createWriteStream(destPath);

  try {
    await pipeline(fileData.file, guardTransform, writeStream);

    if (fileData.file.truncated) {
      const limitMsg = maxSizeLabel
        ? `File exceeds maximum allowed size of ${maxSizeLabel}`
        : `File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))}MB`;
      throw new UploadValidationError('FILE_TOO_LARGE', limitMsg);
    }

    return { bytesWritten };
  } catch (err) {
    // Ensure no partial file remains on disk on validation or I/O error
    await unlink(destPath).catch(() => {});
    throw err;
  }
}
