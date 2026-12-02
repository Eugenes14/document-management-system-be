import {
  Injectable,
  Logger,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, SelectQueryBuilder } from 'typeorm';
import { Repository } from 'typeorm';
import { Workbook } from 'exceljs';
import {
  AUDIT_TRAIL_EXPORT_MAX_ROWS,
  SORTABLE_COLUMNS,
} from '../constants/app.constants';
import { applySearchAndSort } from '../../database/base.repository.util';
import { Paginated, paginateQueryBuilder } from '../utils/pagination.util';
import {
  ActivityLog,
  type ActivityResult,
  type ActivityType,
} from './activity-log.entity';
import {
  actionLikePatterns,
  resolveActivityAction,
  type ActivityActionKey,
  type ActivityActionParams,
} from './activity-actions';
import {
  activityText,
  DEFAULT_ACTIVITY_LOCALE,
  findActionKeysByLabel,
  localizeActivity,
  type ActivityLocale,
} from './activity-i18n';

export interface RecordActivityInput {
  actor: string;
  type: ActivityType;
  action: string;
  target: string;
}

/** Audit entry for the document module (spec section 13). */
export interface LogActivityInput extends RecordActivityInput {
  actorId?: string | null;
  targetId?: string | null;
  result?: ActivityResult;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface ActivityEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
  type: ActivityType;
  /**
   * Locale-neutral form of `action` + `target` for the frontend to translate;
   * null when the action predates the catalogue, so `action` is shown as is.
   */
  actionKey: ActivityActionKey | null;
  actionParams: ActivityActionParams;
}

export interface AuditTrailEntry {
  id: string;
  actor: string;
  actorId: string | null;
  type: ActivityType;
  /** As stored — English. */
  action: string;
  target: string;
  /** `action` and `target` in the requested language, for display. */
  actionLabel: string;
  targetLabel: string;
  actionKey: ActivityActionKey | null;
  actionParams: ActivityActionParams;
  targetId: string | null;
  result: ActivityResult;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditTrailFilters {
  search?: string;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC' | 'asc' | 'desc';
  type?: ActivityType;
  result?: ActivityResult;
  actorId?: string;
  targetId?: string;
  dateFrom?: string;
  dateTo?: string;
  /** Language of the labels, and of the wording `search` is matched against. */
  lang?: ActivityLocale;
}

export interface ListAuditTrailQuery extends AuditTrailFilters {
  page: number;
  pageSize: number;
}

/** `user_agent` is capped in the schema; truncate rather than let the insert fail. */
const USER_AGENT_MAX_LENGTH = 500;

@Injectable()
export class ActivityLogService {
  private readonly logger = new Logger(ActivityLogService.name);

  constructor(
    @InjectRepository(ActivityLog)
    private readonly repository: Repository<ActivityLog>,
  ) {}

  async record(input: RecordActivityInput): Promise<void> {
    await this.repository.save(this.repository.create(input));
  }

  /**
   * Writes one audit row. Pass `manager` for a write action so the audit row
   * lives or dies with the change it describes; omit it for read actions
   * (view/preview/download/print), which are logged after the response is
   * already built.
   */
  async log(input: LogActivityInput, manager?: EntityManager): Promise<void> {
    const repository = manager
      ? manager.getRepository(ActivityLog)
      : this.repository;

    await repository.save(
      repository.create({
        ...input,
        result: input.result ?? 'SUCCESS',
        userAgent: input.userAgent?.slice(0, USER_AGENT_MAX_LENGTH) ?? null,
      }),
    );
  }

  /**
   * Read-path audit: a failure here must not turn a successful download into
   * a 500 for the user (spec section 13), so it is logged and swallowed.
   */
  async logSafely(input: LogActivityInput): Promise<void> {
    try {
      await this.log(input);
    } catch (error) {
      this.logger.error(
        `Failed to write audit entry ${input.action} for ${input.targetId ?? '-'}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  async findRecent(limit: number): Promise<ActivityEntry[]> {
    const entries = await this.repository.find({
      order: { createdAt: 'DESC' },
      take: limit,
    });

    return entries.map((entry) => this.toActivityEntry(entry));
  }

  /**
   * The same feed as `findRecent`, narrowed to one actor.
   *
   * Used by the document dashboard, whose roles hold no audit-trail
   * permission: they may see what they themselves did, never what anyone else
   * did to documents outside their scope.
   */
  async findRecentByActor(
    actorId: string,
    limit: number,
  ): Promise<ActivityEntry[]> {
    const entries = await this.repository.find({
      where: { actorId },
      order: { createdAt: 'DESC' },
      take: limit,
    });

    return entries.map((entry) => this.toActivityEntry(entry));
  }

  async findAll(
    query: ListAuditTrailQuery,
  ): Promise<Paginated<AuditTrailEntry>> {
    const locale = query.lang ?? DEFAULT_ACTIVITY_LOCALE;
    let qb = this.repository.createQueryBuilder('activityLog');
    qb = this.applyFilters(qb, query);
    qb = this.applySearch(qb, query.search, locale);

    qb = applySearchAndSort(qb, {
      alias: 'activityLog',
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      sortableColumns: SORTABLE_COLUMNS.auditTrail,
      defaultSortColumn: 'createdAt',
    });

    const result = await paginateQueryBuilder(qb, {
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      ...result,
      items: result.items.map((entry) => this.toAuditTrailEntry(entry, locale)),
    };
  }

  async findByIdOrThrow(
    id: string,
    locale: ActivityLocale = DEFAULT_ACTIVITY_LOCALE,
  ): Promise<AuditTrailEntry> {
    const entry = await this.repository.findOneBy({ id });

    if (!entry) {
      throw new NotFoundException('Audit trail entry not found.');
    }

    return this.toAuditTrailEntry(entry, locale);
  }

  async exportToExcel(
    filters: AuditTrailFilters,
  ): Promise<{ file: StreamableFile; headers: Record<string, string> }> {
    const locale = filters.lang ?? DEFAULT_ACTIVITY_LOCALE;
    const text = activityText(locale);
    let qb = this.repository.createQueryBuilder('activityLog');
    qb = this.applyFilters(qb, filters);
    qb = this.applySearch(qb, filters.search, locale);

    const entries = await qb
      .orderBy('activityLog.createdAt', 'DESC')
      .take(AUDIT_TRAIL_EXPORT_MAX_ROWS)
      .getMany();

    const workbook = new Workbook();
    const { columns } = text.export;
    const sheet = workbook.addWorksheet(text.export.sheetName);
    sheet.columns = [
      { header: columns.timestamp, key: 'timestamp', width: 24 },
      { header: columns.actor, key: 'actor', width: 24 },
      { header: columns.type, key: 'type', width: 14 },
      { header: columns.action, key: 'action', width: 28 },
      { header: columns.target, key: 'target', width: 28 },
      { header: columns.result, key: 'result', width: 12 },
      { header: columns.ipAddress, key: 'ipAddress', width: 18 },
      { header: columns.userAgent, key: 'userAgent', width: 40 },
    ];

    for (const entry of entries) {
      const localized = localizeActivity(entry.action, entry.target, locale);

      sheet.addRow({
        timestamp: entry.createdAt.toISOString(),
        actor: entry.actor,
        type: text.types[entry.type] ?? entry.type,
        action: localized.actionLabel,
        target: localized.targetLabel,
        result: text.results[entry.result] ?? entry.result,
        ipAddress: entry.ipAddress ?? '',
        userAgent: entry.userAgent ?? '',
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();

    return {
      file: new StreamableFile(Buffer.from(buffer)),
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${text.export.fileName}"`,
      },
    };
  }

  /**
   * Free-text search over the stored English `action` and `target`, widened
   * to the actions whose label in `locale` matches — so "pihak mitra" finds
   * the rows stored as "Updated counter party".
   */
  private applySearch(
    qb: SelectQueryBuilder<ActivityLog>,
    search: string | undefined,
    locale: ActivityLocale,
  ): SelectQueryBuilder<ActivityLog> {
    if (!search) return qb;

    const patterns = actionLikePatterns(findActionKeysByLabel(search, locale));
    const byLabel = patterns.length
      ? ' OR activityLog.action LIKE ANY(:actionPatterns)'
      : '';

    return qb.andWhere(
      `(activityLog.action ILIKE :search OR activityLog.target ILIKE :search${byLabel})`,
      { search: `%${search}%`, actionPatterns: patterns },
    );
  }

  private applyFilters(
    qb: SelectQueryBuilder<ActivityLog>,
    filters: AuditTrailFilters,
  ): SelectQueryBuilder<ActivityLog> {
    if (filters.type) {
      qb = qb.andWhere('activityLog.type = :type', { type: filters.type });
    }

    if (filters.result) {
      qb = qb.andWhere('activityLog.result = :result', {
        result: filters.result,
      });
    }

    if (filters.actorId) {
      qb = qb.andWhere('activityLog.actorId = :actorId', {
        actorId: filters.actorId,
      });
    }

    if (filters.targetId) {
      qb = qb.andWhere('activityLog.targetId = :targetId', {
        targetId: filters.targetId,
      });
    }

    if (filters.dateFrom) {
      qb = qb.andWhere('activityLog.createdAt >= :dateFrom', {
        dateFrom: filters.dateFrom,
      });
    }

    if (filters.dateTo) {
      qb = qb.andWhere('activityLog.createdAt <= :dateTo', {
        dateTo: filters.dateTo,
      });
    }

    return qb;
  }

  private toActivityEntry(entry: ActivityLog): ActivityEntry {
    const resolved = resolveActivityAction(entry.action, entry.target);

    return {
      id: entry.id,
      actor: entry.actor,
      action: entry.action,
      target: entry.target,
      timestamp: entry.createdAt.toISOString(),
      type: entry.type,
      actionKey: resolved?.key ?? null,
      actionParams: resolved?.params ?? {},
    };
  }

  private toAuditTrailEntry(
    entry: ActivityLog,
    locale: ActivityLocale,
  ): AuditTrailEntry {
    return {
      ...localizeActivity(entry.action, entry.target, locale),
      id: entry.id,
      actor: entry.actor,
      actorId: entry.actorId ?? null,
      type: entry.type,
      action: entry.action,
      target: entry.target,
      targetId: entry.targetId ?? null,
      result: entry.result,
      ipAddress: entry.ipAddress ?? null,
      userAgent: entry.userAgent ?? null,
      metadata: entry.metadata ?? null,
      createdAt: entry.createdAt.toISOString(),
    };
  }
}
