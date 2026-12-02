import { registerAs } from '@nestjs/config';

function toInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export default registerAs('mail', () => ({
  enabled: (process.env.MAIL_ENABLED ?? 'true') !== 'false',
  host: process.env.MAIL_HOST ?? '',
  port: toInt(process.env.MAIL_PORT, 587),
  secure: process.env.MAIL_SECURE === 'true',
  tlsServername: process.env.MAIL_TLS_SERVERNAME || undefined,
  user: process.env.MAIL_USER ?? '',
  password: process.env.MAIL_PASSWORD ?? '',
  from: process.env.MAIL_FROM ?? '',
  fromName: process.env.MAIL_FROM_NAME ?? 'Document Management System',
  maxAttachmentMb: toInt(process.env.MAIL_MAX_ATTACHMENT_MB, 20),
  delivery: {
    pollIntervalMs: toInt(process.env.MAIL_DELIVERY_POLL_INTERVAL_MS, 10_000),
    batchSize: toInt(process.env.MAIL_DELIVERY_BATCH_SIZE, 2),
    maxAttempts: toInt(process.env.MAIL_DELIVERY_MAX_ATTEMPTS, 3),
    stuckMinutes: toInt(process.env.MAIL_DELIVERY_STUCK_MINUTES, 15),
  },
}));

export interface MailConfig {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  /**
   * Name the TLS certificate is checked against. Needed when MAIL_HOST is an
   * IP: the server's certificate only lists DNS names, so verifying it
   * against the IP fails.
   */
  tlsServername?: string;
  user: string;
  password: string;
  from: string;
  fromName: string;
  maxAttachmentMb: number;
  delivery: {
    pollIntervalMs: number;
    batchSize: number;
    maxAttempts: number;
    stuckMinutes: number;
  };
}
