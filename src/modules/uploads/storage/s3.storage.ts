import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import type { UploadConfig } from '../../../config/upload.config';
import type {
  FileToStore,
  StorageService,
  StoredFile,
} from './storage.interface';

/** Documented second storage option (spec section 13), selected by `UPLOAD_DRIVER=s3`. */
@Injectable()
export class S3Storage implements StorageService {
  private readonly uploadConfig: UploadConfig;

  constructor(configService: ConfigService) {
    this.uploadConfig = configService.getOrThrow<UploadConfig>('upload');
  }

  async save(file: FileToStore): Promise<StoredFile> {
    const { bucket, publicBaseUrl } = this.uploadConfig.s3;

    if (!bucket) {
      throw new InternalServerErrorException(
        'UPLOAD_DRIVER=s3 but S3_BUCKET is not configured.',
      );
    }

    // Unlike the local driver, there is no "/api/uploads/:filename" fallback here:
    // this API does not hold the file, so it cannot proxy it. Serve S3 objects
    // from a public bucket/CDN and configure that origin below.
    if (!publicBaseUrl) {
      throw new InternalServerErrorException(
        'UPLOAD_DRIVER=s3 but S3_PUBLIC_BASE_URL is not configured.',
      );
    }

    const key = `${randomUUID()}${extname(file.filename).toLowerCase()}`;

    await this.client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimeType,
      }),
    );

    const url = `${publicBaseUrl.replace(/\/$/, '')}/${key}`;
    return { storedPath: key, storedName: key, url };
  }

  async remove(storedPath: string): Promise<void> {
    const { bucket } = this.uploadConfig.s3;
    if (!bucket) return;

    await this.client.send(
      new DeleteObjectCommand({ Bucket: bucket, Key: storedPath }),
    );
  }

  private get client(): S3Client {
    const { region, endpoint, forcePathStyle } = this.uploadConfig.s3;
    return new S3Client({
      region: region ?? 'us-east-1',
      endpoint,
      forcePathStyle,
    });
  }
}
