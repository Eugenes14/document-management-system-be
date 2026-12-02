import { Module } from '@nestjs/common';
import { MailerClient } from './mailer.client';

@Module({
  providers: [MailerClient],
  exports: [MailerClient],
})
export class MailModule {}
