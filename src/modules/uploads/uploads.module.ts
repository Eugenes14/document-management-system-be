import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { UploadConfig } from '../../config/upload.config';
import { UsersModule } from '../users/users.module';
import { Upload } from './entities/upload.entity';
import { LocalDiskStorage } from './storage/local-disk.storage';
import { S3Storage } from './storage/s3.storage';
import { STORAGE_SERVICE } from './storage/storage.interface';
import { UploadsController } from './uploads.controller';
import { UploadsService } from './uploads.service';

@Module({
  imports: [TypeOrmModule.forFeature([Upload]), UsersModule],
  controllers: [UploadsController],
  providers: [
    LocalDiskStorage,
    S3Storage,
    UploadsService,
    {
      provide: STORAGE_SERVICE,
      inject: [ConfigService, LocalDiskStorage, S3Storage],
      useFactory: (
        configService: ConfigService,
        local: LocalDiskStorage,
        s3: S3Storage,
      ) => {
        const uploadConfig = configService.getOrThrow<UploadConfig>('upload');
        return uploadConfig.driver === 's3' ? s3 : local;
      },
    },
  ],
})
export class UploadsModule {}
