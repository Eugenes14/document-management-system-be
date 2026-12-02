import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import type { UploadConfig } from '../../../config/upload.config';
import type {
  FileToStore,
  StorageService,
  StoredFile,
} from './storage.interface';

@Injectable()
export class LocalDiskStorage implements StorageService {
  private readonly uploadConfig: UploadConfig;

  constructor(configService: ConfigService) {
    this.uploadConfig = configService.getOrThrow<UploadConfig>('upload');
  }

  async save(file: FileToStore): Promise<StoredFile> {
    const dir = resolve(this.uploadConfig.dir);
    await mkdir(dir, { recursive: true });

    // Stored filename is always generated - the original name is metadata
    // only and never interpolated into a path (spec section 13).
    const generatedName = `${randomUUID()}${extname(file.filename).toLowerCase()}`;
    const storedPath = join(dir, generatedName);

    await writeFile(storedPath, file.buffer);

    return {
      storedPath,
      storedName: generatedName,
      url: `/api/uploads/${generatedName}`,
    };
  }

  async remove(storedPath: string): Promise<void> {
    await unlink(storedPath).catch(() => undefined);
  }
}
