import { registerAs } from '@nestjs/config';
import {
  DEFAULT_UPLOAD_ALLOWED_MIME,
  DEFAULT_UPLOAD_MAX_SIZE_MB,
} from '../common/constants/app.constants';

export default registerAs('upload', () => ({
  driver: (process.env.UPLOAD_DRIVER as 'local' | 's3') ?? 'local',
  dir: process.env.UPLOAD_DIR ?? './storage/uploads',
  maxSizeMb: parseInt(
    process.env.UPLOAD_MAX_SIZE_MB ?? String(DEFAULT_UPLOAD_MAX_SIZE_MB),
    10,
  ),
  allowedMime: (
    process.env.UPLOAD_ALLOWED_MIME ?? DEFAULT_UPLOAD_ALLOWED_MIME.join(',')
  )
    .split(',')
    .map((mime) => mime.trim())
    .filter(Boolean),
  s3: {
    bucket: process.env.S3_BUCKET,
    region: process.env.S3_REGION,
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    publicBaseUrl: process.env.S3_PUBLIC_BASE_URL,
  },
}));

export interface UploadConfig {
  driver: 'local' | 's3';
  dir: string;
  maxSizeMb: number;
  allowedMime: string[];
  s3: {
    bucket?: string;
    region?: string;
    endpoint?: string;
    forcePathStyle: boolean;
    publicBaseUrl?: string;
  };
}
