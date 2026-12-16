import { createReadStream, existsSync } from 'node:fs';
import { mkdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, normalize, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { MultipartFile } from '@fastify/multipart';
import { storageConfig, type StorageConfig } from '../config.js';
import { streamMultipartFileToDisk } from './stream-upload.js';

export type DownloadTarget =
  | { kind: 'stream'; stream: Readable }
  | { kind: 'redirect'; url: string };

export interface SaveMultipartParams {
  fileData: MultipartFile;
  key: string;
  ext: string;
  maxBytes: number;
  maxSizeLabel?: string;
  contentType?: string;
}

export interface StorageAdapter {
  readonly driver: 'local' | 'r2';
  saveMultipartFile(params: SaveMultipartParams): Promise<{ bytesWritten: number }>;
  getDownloadTarget(params: {
    key: string;
    filename: string;
    contentType?: string;
  }): Promise<DownloadTarget | null>;
  deleteFile(key: string): Promise<void>;
}

/**
 * Resolves a logical forward-slash storage key safely inside localRootDir.
 * Rejects path traversal attempts outside localRootDir.
 */
function resolveSafeLocalPath(localRootDir: string, key: string): string {
  const cleanSegments = key.split('/').filter(Boolean);
  const resolved = normalize(resolve(localRootDir, ...cleanSegments));
  const rootWithSep = localRootDir.endsWith(sep) ? localRootDir : `${localRootDir}${sep}`;
  if (resolved !== localRootDir && !resolved.startsWith(rootWithSep)) {
    throw new Error(`Invalid storage key: ${key}`);
  }
  return resolved;
}

function createLocalStorageAdapter(localRootDir: string): StorageAdapter {
  return {
    driver: 'local',

    async saveMultipartFile({ fileData, key, ext, maxBytes, maxSizeLabel }) {
      const destPath = resolveSafeLocalPath(localRootDir, key);
      await mkdir(dirname(destPath), { recursive: true });
      return streamMultipartFileToDisk({
        fileData,
        destPath,
        ext,
        maxBytes,
        ...(maxSizeLabel !== undefined ? { maxSizeLabel } : {}),
      });
    },

    async getDownloadTarget({ key }) {
      const filePath = resolveSafeLocalPath(localRootDir, key);
      if (!existsSync(filePath)) {
        return null;
      }
      return { kind: 'stream', stream: createReadStream(filePath) };
    },

    async deleteFile(key) {
      const filePath = resolveSafeLocalPath(localRootDir, key);
      await unlink(filePath).catch(() => {});
    },
  };
}

function createR2StorageAdapter(config: NonNullable<StorageConfig['r2']>): StorageAdapter {
  const client = new S3Client({
    region: 'auto',
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });

  return {
    driver: 'r2',

    async saveMultipartFile({ fileData, key, ext, maxBytes, maxSizeLabel, contentType }) {
      const tempPath = join(tmpdir(), `learnsphere-upload-${randomUUID()}`);
      try {
        const { bytesWritten } = await streamMultipartFileToDisk({
          fileData,
          destPath: tempPath,
          ext,
          maxBytes,
          ...(maxSizeLabel !== undefined ? { maxSizeLabel } : {}),
        });

        await client.send(
          new PutObjectCommand({
            Bucket: config.bucketName,
            Key: key,
            Body: createReadStream(tempPath),
            ContentLength: bytesWritten,
            ContentType: contentType || 'application/octet-stream',
          }),
        );

        return { bytesWritten };
      } finally {
        await unlink(tempPath).catch(() => {});
      }
    },

    async getDownloadTarget({ key, filename, contentType }) {
      try {
        await client.send(
          new HeadObjectCommand({
            Bucket: config.bucketName,
            Key: key,
          }),
        );
      } catch (err: unknown) {
        const statusCode = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata
          ?.httpStatusCode;
        const name = (err as { name?: string })?.name;
        if (statusCode === 404 || name === 'NotFound' || name === 'NoSuchKey') {
          return null;
        }
        throw err;
      }

      const command = new GetObjectCommand({
        Bucket: config.bucketName,
        Key: key,
        ResponseContentType: contentType || 'application/octet-stream',
        ResponseContentDisposition: `attachment; filename="${encodeURIComponent(filename)}"`,
      });

      const url = await getSignedUrl(client, command, {
        expiresIn: config.presignedUrlTtlSeconds,
      });

      return { kind: 'redirect', url };
    },

    async deleteFile(key) {
      await client
        .send(
          new DeleteObjectCommand({
            Bucket: config.bucketName,
            Key: key,
          }),
        )
        .catch(() => {});
    },
  };
}

export function createStorageAdapter(config: StorageConfig = storageConfig): StorageAdapter {
  if (config.driver === 'r2' && config.r2) {
    return createR2StorageAdapter(config.r2);
  }
  return createLocalStorageAdapter(config.localRootDir);
}

export const storage = createStorageAdapter();
