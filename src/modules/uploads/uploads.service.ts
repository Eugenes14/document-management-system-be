import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { AppException } from '../../common/exceptions/app.exception';
import type { UploadConfig } from '../../config/upload.config';
import { UsersService } from '../users/users.service';
import { Upload } from './entities/upload.entity';
import { detectMimeFromBuffer } from './file-signature.util';
import {
  STORAGE_SERVICE,
  type StorageService,
} from './storage/storage.interface';

export interface UploadResponse {
  id: string;
  url: string;
  filename: string;
  mimeType: string;
  size: number;
}

@Injectable()
export class UploadsService {
  private readonly uploadConfig: UploadConfig;

  constructor(
    @InjectRepository(Upload)
    private readonly repository: Repository<Upload>,
    @Inject(STORAGE_SERVICE)
    private readonly storage: StorageService,
    private readonly usersService: UsersService,
    configService: ConfigService,
  ) {
    this.uploadConfig = configService.getOrThrow<UploadConfig>('upload');
  }

  async uploadFile(
    file: Express.Multer.File,
    ownerId: string,
  ): Promise<UploadResponse> {
    this.validate(file);

    const stored = await this.storage.save({
      buffer: file.buffer,
      filename: file.originalname,
      mimeType: file.mimetype,
    });

    const upload = await this.repository.save(
      this.repository.create({
        filename: stored.storedName,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        path: stored.storedPath,
        ownerId,
      }),
    );

    return {
      id: upload.id,
      url: stored.url,
      filename: upload.originalName,
      mimeType: upload.mimeType,
      size: upload.size,
    };
  }

  async uploadAvatar(
    file: Express.Multer.File,
    ownerId: string,
  ): Promise<{ url: string }> {
    const result = await this.uploadFile(file, ownerId);
    await this.usersService.updateAvatar(ownerId, result.url);
    return { url: result.url };
  }

  async findByStoredNameOrThrow(storedName: string): Promise<Upload> {
    const upload = await this.repository.findOne({
      where: { filename: storedName },
    });
    if (!upload) throw new NotFoundException('File not found.');
    return upload;
  }

  /**
   * No dedicated "uploads" permission exists in the RBAC set (spec section 13 does
   * not define one), so ownership is the access control here: a caller may
   * only delete a file they themselves uploaded.
   */
  async remove(id: string, callerId: string): Promise<void> {
    const upload = await this.repository.findOne({ where: { id } });
    if (!upload) throw new NotFoundException('File not found.');

    if (upload.ownerId !== callerId) {
      throw new ForbiddenException('You can only delete files you uploaded.');
    }

    await this.storage.remove(upload.path);
    await this.repository.remove(upload);
  }

  private validate(file: Express.Multer.File): void {
    const maxBytes = this.uploadConfig.maxSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new AppException(
        `File exceeds the maximum size of ${this.uploadConfig.maxSizeMb}MB.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
        'FILE_TOO_LARGE',
      );
    }

    const detected = detectMimeFromBuffer(file.buffer);
    if (!detected || !this.uploadConfig.allowedMime.includes(detected)) {
      throw new AppException(
        'This file type is not allowed.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'FILE_TYPE_NOT_ALLOWED',
      );
    }
  }
}
