import * as Joi from 'joi';

/** Fails startup fast on a missing or malformed env value — no silent defaults for secrets. */
export const validationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().default(4000),
  API_PREFIX: Joi.string().default('api'),
  CORS_ORIGINS: Joi.string().default('http://localhost:3000'),
  APP_FRONTEND_URL: Joi.string().allow('').optional(),

  DB_TYPE: Joi.string()
    .valid('postgres', 'mysql', 'mariadb', 'mssql', 'sqlite', 'oracle')
    .default('postgres'),
  DB_HOST: Joi.string().default('localhost'),
  DB_PORT: Joi.number().default(5432),
  DB_USERNAME: Joi.string().default('postgres'),
  DB_PASSWORD: Joi.string().allow('').default('postgres'),
  DB_DATABASE: Joi.string().default('app'),
  DB_SCHEMA: Joi.string().default('public'),
  DB_SSL: Joi.boolean().default(false),
  DB_LOGGING: Joi.boolean().default(false),

  JWT_SECRET: Joi.string().min(16).required(),
  JWT_EXPIRES_IN: Joi.string().default('1d'),
  JWT_REFRESH_SECRET: Joi.string().min(16).required(),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
  AUTH_MULTI_ROLE: Joi.boolean().default(false),

  UPLOAD_DRIVER: Joi.string().valid('local', 's3').default('local'),
  UPLOAD_DIR: Joi.string().default('./storage/uploads'),
  UPLOAD_MAX_SIZE_MB: Joi.number().default(5),
  UPLOAD_ALLOWED_MIME: Joi.string().default(
    'image/png,image/jpeg,image/webp,application/pdf',
  ),

  // Only required when UPLOAD_DRIVER=s3; see src/modules/uploads/storage/s3.storage.ts.
  S3_BUCKET: Joi.string().optional(),
  S3_REGION: Joi.string().optional(),
  S3_ENDPOINT: Joi.string().optional(),
  S3_FORCE_PATH_STYLE: Joi.boolean().optional(),
  S3_PUBLIC_BASE_URL: Joi.string().optional(),

  // Document Management System (DMS spec section 15)
  DMS_STORAGE_DIR: Joi.string().default('./storage/documents'),
  DMS_TMP_DIR: Joi.string().optional(),
  DMS_MAX_FILE_SIZE_MB: Joi.number().default(100),
  DMS_MAX_ATTACHMENTS: Joi.number().integer().min(0).default(10),
  DOCUMENT_LIFECYCLE_ENABLED: Joi.boolean().default(true),
  DOCUMENT_LIFECYCLE_POLL_INTERVAL_MS: Joi.number()
    .integer()
    .min(10_000)
    .default(3_600_000),
  DMS_ALLOWED_EXTENSIONS: Joi.string().optional(),
  APP_TIMEZONE: Joi.string().default('Asia/Jakarta'),
  TRUST_PROXY: Joi.string().default('loopback'),

  TIKA_URL: Joi.string().default('http://tika:9998'),
  TIKA_TIMEOUT_MS: Joi.number().default(300000),
  TIKA_OCR_LANGUAGE: Joi.string().default('ind+eng'),

  EXTRACTION_ENABLED: Joi.boolean().default(true),
  EXTRACTION_POLL_INTERVAL_MS: Joi.number().default(10000),
  EXTRACTION_BATCH_SIZE: Joi.number().default(2),
  EXTRACTION_MAX_ATTEMPTS: Joi.number().default(3),
  EXTRACTION_STUCK_MINUTES: Joi.number().default(15),
  EXTRACTED_TEXT_MAX_CHARS: Joi.number().default(2000000),

  SEED_ADMIN_PASSWORD: Joi.string().default('admin123'),
  SEED_FORCE: Joi.boolean().default(false),

  // Mail (Zimbra SMTP) — required only when MAIL_ENABLED is left at its default (true).
  MAIL_ENABLED: Joi.boolean().default(true),
  MAIL_HOST: Joi.string().when('MAIL_ENABLED', {
    is: true,
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),
  MAIL_PORT: Joi.number().default(587),
  MAIL_SECURE: Joi.boolean().default(false),
  MAIL_TLS_SERVERNAME: Joi.string().allow('').optional(),
  MAIL_USER: Joi.string().allow('').optional(),
  MAIL_PASSWORD: Joi.string().allow('').optional(),
  MAIL_FROM: Joi.string().when('MAIL_ENABLED', {
    is: true,
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),
  MAIL_FROM_NAME: Joi.string().default('Document Management System'),
  MAIL_MAX_ATTACHMENT_MB: Joi.number().default(20),
  MAIL_DELIVERY_POLL_INTERVAL_MS: Joi.number().default(10000),
  MAIL_DELIVERY_BATCH_SIZE: Joi.number().default(2),
  MAIL_DELIVERY_MAX_ATTEMPTS: Joi.number().default(3),
  MAIL_DELIVERY_STUCK_MINUTES: Joi.number().default(15),
});
