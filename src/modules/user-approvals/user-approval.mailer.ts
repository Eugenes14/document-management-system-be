import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ROLES } from '../../common/constants/role.constants';
import type { AppConfig } from '../../config/app.config';
import type { MailConfig } from '../../config/mail.config';
import { MailerClient } from '../mail/mailer.client';
import { NotificationsService } from '../notifications/notifications.service';
import { User } from '../users/entities/user.entity';
import { UserApprovalRequest } from './entities/user-approval-request.entity';
import {
  APPROVAL_STEP_STATUS,
  APPROVER_TYPE,
  UserApprovalStep,
} from './entities/user-approval-step.entity';

/**
 * Approval notifications: an in-app notification (the header bell) always,
 * plus an email when mail is enabled. Everything here runs after the decision
 * has committed and is best-effort: a mail server being down must never undo
 * or fail an approval, so every entry point swallows and logs its own errors.
 *
 * Sent inline rather than through an outbox like document emails — these
 * carry no attachment, and a missed notification is recovered by the badge
 * in the approval menu anyway.
 */
@Injectable()
export class UserApprovalMailer {
  private readonly logger = new Logger(UserApprovalMailer.name);
  private readonly mail: MailConfig;
  private readonly frontendUrl: string;

  constructor(
    configService: ConfigService,
    private readonly mailer: MailerClient,
    private readonly notifications: NotificationsService,
    @InjectRepository(UserApprovalRequest)
    private readonly requests: Repository<UserApprovalRequest>,
    @InjectRepository(UserApprovalStep)
    private readonly steps: Repository<UserApprovalStep>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {
    this.mail = configService.getOrThrow<MailConfig>('mail');
    this.frontendUrl = configService.get<AppConfig>('app')?.frontendUrl ?? '';
  }

  /** Notifies whoever may decide the pending step: every head of the division, or the named approver. */
  async notifyCurrentApprovers(requestId: string): Promise<void> {
    try {
      const request = await this.loadRequest(requestId);
      if (!request) return;

      const step = await this.steps.findOne({
        where: { requestId, status: APPROVAL_STEP_STATUS.PENDING },
        relations: { approverUser: true },
      });
      if (!step) return;

      const recipients =
        step.approverType === APPROVER_TYPE.DIVISION_HEAD && step.divisionId
          ? await this.divisionHeads(step.divisionId)
          : step.approverUser && step.approverUser.status === 'active'
            ? [step.approverUser]
            : [];

      if (recipients.length === 0) {
        this.logger.warn(
          `Approval ${requestId}: step ${step.stepOrder} has no reachable approver to notify.`,
        );
        return;
      }

      const target = request.user;
      const role =
        step.approverType === APPROVER_TYPE.DIVISION_HEAD
          ? 'Kepala Divisi'
          : 'Approver Prioritas';

      await this.notifications.createMany(
        recipients.map((recipient) => ({
          userId: recipient.id,
          type: 'USER_APPROVAL_REQUEST' as const,
          title: 'Permintaan persetujuan user',
          body: `${target.displayName} (${target.division?.name ?? '-'}) menunggu persetujuan Anda sebagai ${role}, tahap ${step.stepOrder} dari ${request.totalSteps}.`,
        })),
      );

      const to = emailsOf(recipients);
      if (!this.mail.enabled || to.length === 0) return;

      await this.send(
        to,
        `[Approval] Persetujuan user baru: ${target.displayName}`,
        [
          'Yth. Bapak/Ibu,',
          '',
          `Anda diminta menyetujui pendaftaran user Kepala Bagian berikut sebagai ${role} (tahap ${step.stepOrder} dari ${request.totalSteps}):`,
          '',
          ...this.describeTarget(request),
          '',
          this.frontendUrl
            ? `Silakan tinjau di: ${this.frontendUrl}/user-approvals`
            : 'Silakan tinjau di menu Persetujuan User pada aplikasi.',
          '',
          'Email ini dikirim otomatis, mohon tidak membalas.',
        ],
      );
    } catch (error) {
      this.logFailure(requestId, error);
    }
  }

  /** Tells every active super admin how a finished request ended. */
  async notifyAdminsOfOutcome(requestId: string): Promise<void> {
    try {
      const request = await this.loadRequest(requestId);
      if (!request) return;

      const admins = await this.users
        .createQueryBuilder('admin')
        .innerJoin('admin.roles', 'adminRole', 'adminRole.code = :code', {
          code: ROLES.SUPER_ADMIN,
        })
        .where('admin.status = :active', { active: 'active' })
        .getMany();

      if (admins.length === 0) return;

      const approved = request.status === 'approved';
      const decisive = await this.steps.findOne({
        where: {
          requestId,
          status: approved
            ? APPROVAL_STEP_STATUS.APPROVED
            : APPROVAL_STEP_STATUS.REJECTED,
        },
        relations: { actedBy: true },
        order: { stepOrder: 'DESC' },
      });

      await this.notifications.createMany(
        admins.map((admin) => ({
          userId: admin.id,
          type: 'USER_APPROVAL_OUTCOME' as const,
          title: approved ? 'User disetujui' : 'User ditolak',
          body: approved
            ? `Pendaftaran ${request.user.displayName} sebagai Kepala Bagian telah disetujui seluruh approver dan akunnya sudah aktif.`
            : `Pendaftaran ${request.user.displayName} sebagai Kepala Bagian ditolak oleh ${decisive?.actedBy?.displayName ?? '-'}${decisive?.note ? `: ${decisive.note}` : '.'}`,
        })),
      );

      const to = emailsOf(admins);
      if (!this.mail.enabled || to.length === 0) return;

      const lines = [
        'Yth. Administrator,',
        '',
        approved
          ? 'Pendaftaran user Kepala Bagian berikut telah DISETUJUI oleh seluruh approver dan akun sudah aktif:'
          : 'Pendaftaran user Kepala Bagian berikut telah DITOLAK:',
        '',
        ...this.describeTarget(request),
      ];

      if (!approved && decisive) {
        lines.push(
          '',
          `Ditolak oleh : ${decisive.actedBy?.displayName ?? '-'} (tahap ${decisive.stepOrder} dari ${request.totalSteps})`,
          `Alasan       : ${decisive.note ?? '-'}`,
        );
      }

      lines.push('', 'Email ini dikirim otomatis, mohon tidak membalas.');

      await this.send(
        to,
        `[Approval] User ${request.user.displayName} ${approved ? 'disetujui' : 'ditolak'}`,
        lines,
      );
    } catch (error) {
      this.logFailure(requestId, error);
    }
  }

  private loadRequest(requestId: string): Promise<UserApprovalRequest | null> {
    return this.requests.findOne({
      where: { id: requestId },
      relations: {
        user: { division: true, directorate: true },
        requestedBy: true,
      },
    });
  }

  private divisionHeads(divisionId: string): Promise<User[]> {
    return this.users
      .createQueryBuilder('head')
      .innerJoin('head.roles', 'headRole', 'headRole.code = :code', {
        code: ROLES.KEPALA_DIVISI,
      })
      .where('head.division_id = :divisionId', { divisionId })
      .andWhere('head.status = :active', { active: 'active' })
      .getMany();
  }

  private describeTarget(request: UserApprovalRequest): string[] {
    const target = request.user;
    return [
      `Nama         : ${target.displayName}`,
      `Username     : ${target.username}`,
      `Email        : ${target.email}`,
      `Divisi       : ${target.division?.name ?? '-'}`,
      `Direktorat   : ${target.directorate?.name ?? '-'}`,
      `Diajukan oleh: ${request.requestedBy?.displayName ?? '-'}`,
    ];
  }

  private async send(to: string[], subject: string, lines: string[]) {
    const outcome = await this.mailer.send({
      to,
      replyTo: this.mail.from,
      subject,
      text: lines.join('\n'),
      attachments: [],
    });

    if (outcome.kind !== 'SENT') {
      this.logger.warn(
        `Approval email "${subject}" not sent: ${outcome.reason}`,
      );
    }
  }

  private logFailure(requestId: string, error: unknown) {
    this.logger.warn(
      `Approval notification for ${requestId} failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function emailsOf(users: User[]): string[] {
  return [...new Set(users.map((user) => user.email).filter(Boolean))];
}
