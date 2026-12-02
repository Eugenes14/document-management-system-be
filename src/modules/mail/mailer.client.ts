import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Readable } from 'node:stream';
import type { MailConfig } from '../../config/mail.config';

export interface MailAttachment {
  filename: string;
  content: Readable;
  contentType: string;
}

export interface MailMessage {
  to: string[];
  cc?: string[];
  replyTo: string;
  subject: string;
  text: string;
  attachments: MailAttachment[];
}

export type MailOutcome =
  | { kind: 'SENT'; messageId: string }
  | { kind: 'FAILED'; reason: string }
  | { kind: 'RETRY'; reason: string };

/**
 * One shared SMTP transport, built once from config. Zimbra is just SMTP
 * from nodemailer's point of view — nothing here is Zimbra-specific.
 */
@Injectable()
export class MailerClient {
  private readonly logger = new Logger(MailerClient.name);
  private readonly config: MailConfig;
  private readonly transporter: nodemailer.Transporter;

  constructor(configService: ConfigService) {
    this.config = configService.getOrThrow<MailConfig>('mail');

    this.transporter = nodemailer.createTransport({
      host: this.config.host,
      port: this.config.port,
      secure: this.config.secure,
      tls: this.config.tlsServername
        ? { servername: this.config.tlsServername }
        : undefined,
      auth: this.config.user
        ? { user: this.config.user, pass: this.config.password }
        : undefined,
      // Without these nodemailer can wait on a stalled socket indefinitely,
      // and a send that never settles leaves its outbox row claimed forever.
      connectionTimeout: 30_000,
      greetingTimeout: 30_000,
      socketTimeout: 120_000,
    });
  }

  async send(message: MailMessage): Promise<MailOutcome> {
    try {
      const info = await this.transporter.sendMail({
        from: `"${this.config.fromName}" <${this.config.from}>`,
        to: message.to,
        // Omitted rather than sent empty, so no bare `Cc:` header goes out.
        cc: message.cc?.length ? message.cc : undefined,
        replyTo: message.replyTo,
        subject: message.subject,
        text: message.text,
        attachments: message.attachments,
      });

      return { kind: 'SENT', messageId: info.messageId };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Sending mail failed: ${detail}`);

      // A 5xx SMTP response (rejected address, policy refusal) will not
      // succeed on retry; everything else — a 4xx, a dropped connection, a
      // timeout — is worth trying again.
      const responseCode = (error as { responseCode?: number }).responseCode;
      if (typeof responseCode === 'number' && responseCode >= 500) {
        return { kind: 'FAILED', reason: detail };
      }

      return { kind: 'RETRY', reason: detail };
    }
  }
}
