import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  DOCUMENT_CATEGORY,
  type DocumentCategory,
  type DocumentStatus,
} from '../../common/constants/document.constants';
import { ROLES } from '../../common/constants/role.constants';
import type { DatabaseConfig } from '../../config/database.config';
import type { DmsConfig } from '../../config/dms.config';
import { DocumentScopeService } from '../documents/document-scope.service';
import { SqlParams } from '../documents/sql-params.util';
import { hasRole, type UserContext } from '../documents/user-context';

/** A label/value pair behind one of the breakdown cards. */
export interface DashboardBreakdownItem {
  key: string;
  label: string;
  value: number;
}

/** The handful of document fields the dashboard lists need. */
export interface DashboardDocumentItem {
  id: string;
  nama: string;
  nomor: string;
  jenis: string;
  unit: string | null;
  status: DocumentStatus;
  tanggalMulai: string;
  tanggalBerakhir: string | null;
  /** Days until `tanggalBerakhir`; null when the document never expires. */
  daysToExpiry: number | null;
}

export interface DashboardDocumentCounters {
  total: number;
  aktif: number;
  berakhir: number;
  expiringSoon: number;
  createdLast30Days: number;
  createdPrevious30Days: number;
}

/** Which slice of the documents the caller sees; the frontend translates it. */
export type DashboardScopeKey =
  'all' | 'directorate' | 'division' | 'reachable';

const SCOPE_LABELS: Record<DashboardScopeKey, string> = {
  all: 'All documents',
  directorate: 'Your directorate',
  division: 'Your division',
  reachable: 'Documents you can reach',
};

export interface DashboardDocumentData {
  counters: DashboardDocumentCounters;
  byCategory: DashboardBreakdownItem[];
  byType: DashboardBreakdownItem[];
  recentDocuments: DashboardDocumentItem[];
  expiringDocuments: DashboardDocumentItem[];
  scopeKey: DashboardScopeKey;
  scopeLabel: string;
  unitName: string | null;
  /** False for the roles that see every document, so the UI can drop the unit line. */
  isScoped: boolean;
}

/** How far ahead the "expiring soon" counter and list look. */
export const EXPIRY_WINDOW_DAYS = 30;

const RECENT_LIMIT = 5;
const EXPIRING_LIMIT = 5;
const TYPE_BREAKDOWN_LIMIT = 6;

const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  [DOCUMENT_CATEGORY.BIS]: 'BIS',
  [DOCUMENT_CATEGORY.DIREKTORAT]: 'Directorate',
  [DOCUMENT_CATEGORY.DIVISI]: 'Division',
  [DOCUMENT_CATEGORY.BRANCH]: 'Branch',
  [DOCUMENT_CATEGORY.SHAREHOLDER]: 'Shareholder',
};

interface CounterRow {
  total: string;
  aktif: string;
  berakhir: string;
  expiring_soon: string;
  created_last_30: string;
  created_previous_30: string;
}

interface BreakdownRow {
  key: string;
  label: string;
  value: string;
}

interface DocumentListRow {
  id: string;
  nama: string;
  nomor: string;
  jenis: string;
  unit: string | null;
  status: DocumentStatus;
  tanggal_mulai: string;
  tanggal_berakhir: string | null;
  days_to_expiry: string | null;
}

interface UnitRow {
  name: string;
}

/**
 * The document-side dashboard, for every role that reads documents rather than
 * administering the workspace — direktur, kepala divisi, kepala bagian and
 * super user.
 *
 * Every query here runs through `DocumentScopeService` exactly like the
 * document list does (R-21), so a counter can never be wider than the list the
 * user can actually open: a kepala divisi counts only their own division's
 * documents, and a direktur with no directorate set counts nothing at all.
 *
 * Raw SQL for the same reason `DocumentQueryService` uses it: status is a CASE
 * expression with no stored column behind it, so the counters have to be
 * aggregated over that expression rather than over a mapped field (R-97).
 * Values are always bound, never concatenated (R-91).
 */
@Injectable()
export class DashboardDocumentsService {
  private readonly schema: string;
  private readonly statusSql: string;
  private readonly timezone: string;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly scopeService: DocumentScopeService,
    configService: ConfigService,
  ) {
    const database = configService.getOrThrow<DatabaseConfig>('database');
    const dms = configService.getOrThrow<DmsConfig>('dms');

    this.schema = `"${database.schema}"`;
    this.timezone = dms.timezone;
    // Stored by the service and kept current by DocumentLifecycleWorker.
    this.statusSql = 'd.status';
  }

  /** "Today" in the DMS timezone, as a SQL date expression (R-52). */
  private get todaySql(): string {
    return `(now() AT TIME ZONE '${this.timezone}')::date`;
  }

  private get fromClause(): string {
    return `
      FROM ${this.schema}.documents d
      JOIN ${this.schema}.document_types dt ON dt.id = d.document_type_id
      JOIN ${this.schema}.document_versions v ON v.id = d.current_version_id
      LEFT JOIN ${this.schema}.directorates dr ON dr.id = d.directorate_id
      LEFT JOIN ${this.schema}.divisions dv ON dv.id = d.division_id
    `;
  }

  async getData(ctx: UserContext): Promise<DashboardDocumentData> {
    const [
      counters,
      byCategory,
      byType,
      recentDocuments,
      expiringDocuments,
      unitName,
    ] = await Promise.all([
      this.loadCounters(ctx),
      this.loadByCategory(ctx),
      this.loadByType(ctx),
      this.loadRecentDocuments(ctx),
      this.loadExpiringDocuments(ctx),
      this.loadUnitName(ctx),
    ]);
    const scopeKey = this.resolveScope(ctx);

    return {
      counters,
      byCategory,
      byType,
      recentDocuments,
      expiringDocuments,
      scopeKey,
      scopeLabel: SCOPE_LABELS[scopeKey],
      unitName,
      isScoped: !this.scopeService.isUnscoped(ctx),
    };
  }

  /**
   * One pass over the scoped rows rather than five COUNT queries: the filters
   * differ only in their predicate, and a single scan is cheaper than five that
   * each re-evaluate the same CASE expression.
   */
  private async loadCounters(
    ctx: UserContext,
  ): Promise<DashboardDocumentCounters> {
    const params = new SqlParams();
    const where = this.baseWhere(ctx, params);
    const status = this.statusSql;

    const rows = await this.dataSource.query<CounterRow[]>(
      `SELECT
         count(*) AS total,
         count(*) FILTER (WHERE (${status}) = 'AKTIF') AS aktif,
         count(*) FILTER (WHERE (${status}) = 'BERAKHIR') AS berakhir,
         count(*) FILTER (
           WHERE (${status}) = 'AKTIF'
             AND d.tanggal_berakhir IS NOT NULL
             AND d.tanggal_berakhir <= ${this.todaySql} + ${EXPIRY_WINDOW_DAYS}
         ) AS expiring_soon,
         count(*) FILTER (WHERE d.created_at >= now() - interval '30 days') AS created_last_30,
         count(*) FILTER (
           WHERE d.created_at >= now() - interval '60 days'
             AND d.created_at < now() - interval '30 days'
         ) AS created_previous_30
       ${this.fromClause}
       WHERE ${where}`,
      params.all,
    );

    const row = rows[0];

    return {
      total: Number(row?.total ?? 0),
      aktif: Number(row?.aktif ?? 0),
      berakhir: Number(row?.berakhir ?? 0),
      expiringSoon: Number(row?.expiring_soon ?? 0),
      createdLast30Days: Number(row?.created_last_30 ?? 0),
      createdPrevious30Days: Number(row?.created_previous_30 ?? 0),
    };
  }

  /**
   * Categories the user cannot reach are dropped rather than shown as zero — a
   * kepala divisi has no business seeing a "Direktorat: 0" tile for documents
   * that are not merely absent but invisible to them.
   */
  private async loadByCategory(
    ctx: UserContext,
  ): Promise<DashboardBreakdownItem[]> {
    const params = new SqlParams();
    const where = this.baseWhere(ctx, params);

    const rows = await this.dataSource.query<BreakdownRow[]>(
      `SELECT d.category AS key, d.category AS label, count(*) AS value
       ${this.fromClause}
       WHERE ${where}
       GROUP BY d.category
       ORDER BY count(*) DESC`,
      params.all,
    );

    return rows.map((row) => ({
      key: row.key,
      label: CATEGORY_LABELS[row.key as DocumentCategory] ?? row.key,
      value: Number(row.value),
    }));
  }

  private async loadByType(
    ctx: UserContext,
  ): Promise<DashboardBreakdownItem[]> {
    const params = new SqlParams();
    const where = this.baseWhere(ctx, params);

    const rows = await this.dataSource.query<BreakdownRow[]>(
      `SELECT dt.id AS key, dt.name AS label, count(*) AS value
       ${this.fromClause}
       WHERE ${where}
       GROUP BY dt.id, dt.name
       ORDER BY count(*) DESC, lower(dt.name) ASC
       LIMIT ${params.bind(TYPE_BREAKDOWN_LIMIT)}`,
      params.all,
    );

    return rows.map((row) => ({
      key: row.key,
      label: row.label,
      value: Number(row.value),
    }));
  }

  private async loadRecentDocuments(
    ctx: UserContext,
  ): Promise<DashboardDocumentItem[]> {
    const params = new SqlParams();
    const where = this.baseWhere(ctx, params);

    const rows = await this.dataSource.query<DocumentListRow[]>(
      `SELECT ${this.listColumns}
       ${this.fromClause}
       WHERE ${where}
       ORDER BY d.created_at DESC, d.id ASC
       LIMIT ${params.bind(RECENT_LIMIT)}`,
      params.all,
    );

    return rows.map((row) => this.toDocumentItem(row));
  }

  /**
   * Only documents that actually run out: a NULL `tanggal_berakhir` means "no
   * end date" and must never appear in an expiry warning (R-43).
   */
  private async loadExpiringDocuments(
    ctx: UserContext,
  ): Promise<DashboardDocumentItem[]> {
    const params = new SqlParams();
    const where = this.baseWhere(ctx, params);

    const rows = await this.dataSource.query<DocumentListRow[]>(
      `SELECT ${this.listColumns}
       ${this.fromClause}
       WHERE ${where}
         AND (${this.statusSql}) = 'AKTIF'
         AND d.tanggal_berakhir IS NOT NULL
         AND d.tanggal_berakhir <= ${this.todaySql} + ${EXPIRY_WINDOW_DAYS}
       ORDER BY d.tanggal_berakhir ASC, d.id ASC
       LIMIT ${params.bind(EXPIRING_LIMIT)}`,
      params.all,
    );

    return rows.map((row) => this.toDocumentItem(row));
  }

  private get listColumns(): string {
    return `
      d.id, d.nama, d.nomor, d.tanggal_mulai, d.tanggal_berakhir,
      dt.name AS jenis,
      coalesce(dv.name, dr.name) AS unit,
      ${this.statusSql} AS status,
      CASE
        WHEN d.tanggal_berakhir IS NULL THEN NULL
        ELSE d.tanggal_berakhir - ${this.todaySql}
      END AS days_to_expiry
    `;
  }

  /** Soft-deleted rows are excluded here, not in each caller, so none can forget. */
  private baseWhere(ctx: UserContext, params: SqlParams): string {
    return `d.deleted_at IS NULL AND ${this.scopeService.build(ctx, params)}`;
  }

  private toDocumentItem(row: DocumentListRow): DashboardDocumentItem {
    return {
      id: row.id,
      nama: row.nama,
      nomor: row.nomor,
      jenis: row.jenis,
      unit: row.unit,
      status: row.status,
      tanggalMulai: row.tanggal_mulai,
      tanggalBerakhir: row.tanggal_berakhir,
      daysToExpiry:
        row.days_to_expiry === null ? null : Number(row.days_to_expiry),
    };
  }

  /** The answer to "which documents am I looking at?". */
  private resolveScope(ctx: UserContext): DashboardScopeKey {
    if (this.scopeService.isUnscoped(ctx)) return 'all';
    if (hasRole(ctx, ROLES.DIREKTUR)) return 'directorate';
    if (hasRole(ctx, ROLES.KEPALA_DIVISI, ROLES.KEPALA_BAGIAN)) {
      return 'division';
    }
    return 'reachable';
  }

  /**
   * The name of the unit the scope is pinned to, for the subtitle. Null for an
   * unscoped role, and also for a scoped user whose unit was never filled in —
   * the same state that makes their counters zero (R-20).
   */
  private async loadUnitName(ctx: UserContext): Promise<string | null> {
    if (this.scopeService.isUnscoped(ctx)) return null;

    if (hasRole(ctx, ROLES.DIREKTUR) && ctx.directorateId) {
      const rows = await this.dataSource.query<UnitRow[]>(
        `SELECT name FROM ${this.schema}.directorates WHERE id = $1 LIMIT 1`,
        [ctx.directorateId],
      );
      return rows[0]?.name ?? null;
    }

    if (
      hasRole(ctx, ROLES.KEPALA_DIVISI, ROLES.KEPALA_BAGIAN) &&
      ctx.divisionId
    ) {
      const rows = await this.dataSource.query<UnitRow[]>(
        `SELECT name FROM ${this.schema}.divisions WHERE id = $1 LIMIT 1`,
        [ctx.divisionId],
      );
      return rows[0]?.name ?? null;
    }

    return null;
  }
}
