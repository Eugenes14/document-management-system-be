import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  DOCUMENT_ERROR,
  type DocumentSortField,
} from '../../common/constants/document.constants';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { AppException } from '../../common/exceptions/app.exception';
import type { DatabaseConfig } from '../../config/database.config';
import type { DmsConfig } from '../../config/dms.config';
import { DocumentScopeService } from './document-scope.service';
import type { DocumentRow } from './document.serializer';
import { renderSnippet } from './document.serializer';
import type { ListDocumentsQueryDto } from './dto/list-documents-query.dto';
import { SqlParams, toLikePattern } from './sql-params.util';
import type { UserContext } from './user-context';

/** Everything in the list query except paging — shared by list and export. */
export type DocumentFilterQuery = Omit<ListDocumentsQueryDto, 'page' | 'limit'>;

export interface DocumentPage {
  rows: DocumentRow[];
  total: number;
  snippets: Map<string, string | null>;
}

/** ORDER BY expression per `sortBy` value — the allow-list from spec section 11.4. */
type SortExpressionBuilder = (statusSql: string, relevance: string) => string;

const SORT_EXPRESSIONS: Record<DocumentSortField, SortExpressionBuilder> = {
  nama: () => 'lower(d.nama)',
  counterParty: () => 'lower(cp.name)',
  jenis: () => 'lower(dt.name)',
  nomor: () => 'lower(d.nomor)',
  tanggalMulai: () => 'd.tanggal_mulai',
  tanggalBerakhir: () => 'd.tanggal_berakhir',
  direktoratDivisi: () => "lower(coalesce(dv.name, dr.name, br.name, ''))",
  status: (statusSql) => statusSql,
  createdAt: () => 'd.created_at',
  relevance: (_statusSql, relevance) => relevance,
  daysToExpiry: () => 'd.tanggal_berakhir',
};

/**
 * Every read of the document list and detail goes through here.
 *
 * Written as raw SQL rather than through TypeORM's query builder on purpose
 * (R-97): the status column is a CASE expression, sorting happens on raw
 * expressions, and full-text search touches a generated column that is not —
 * and must not be — mapped on the entity. `getManyAndCount` with `skip`/`take`
 * misbehaves in exactly that combination. Every value still goes through bind
 * parameters (R-91).
 */
@Injectable()
export class DocumentQueryService {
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

    // `default` is a reserved word; it has to stay quoted everywhere (spec section 3).
    this.schema = `"${database.schema}"`;
    // Stored by the service and kept current by DocumentLifecycleWorker.
    this.statusSql = 'd.status';
    this.timezone = dms.timezone;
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
      JOIN ${this.schema}.counter_parties cp ON cp.id = d.counter_party_id
      LEFT JOIN ${this.schema}.branches br ON br.id = d.branch_id
      LEFT JOIN ${this.schema}.directorates dr ON dr.id = d.directorate_id
      LEFT JOIN ${this.schema}.divisions dv ON dv.id = d.division_id
      LEFT JOIN ${this.schema}.directorates dvdr ON dvdr.id = dv.directorate_id
    `;
  }

  /**
   * `extracted_text` is never listed here — it can run to megabytes a row and
   * would be dragged across the wire for every page (R-99). Joining the
   * version through `current_version_id` rather than `document_id` is what
   * keeps a three-version document from appearing three times (R-95).
   */
  private get selectColumns(): string {
    return `
      d.id, d.category, d.nama, d.nomor, d.deskripsi,
      d.tanggal_mulai, d.tanggal_berakhir, d.status_mode,
      cp.id AS counter_party_id, cp.code AS counter_party_code, cp.name AS counter_party_name,
      br.id AS branch_id, br.name AS branch_name,
      dt.id AS jenis_id, dt.code AS jenis_code, dt.name AS jenis_name,
      dr.id AS directorate_id, dr.name AS directorate_name,
      dv.id AS division_id, dv.name AS division_name,
      dvdr.id AS division_directorate_id, dvdr.name AS division_directorate_name,
      v.id AS version_id, v.version_no, v.mime_type, v."size",
      v.extraction_status, v.extraction_error,
      d.created_at, d.updated_at,
      ${this.statusSql} AS status,
      CASE WHEN d.tanggal_berakhir IS NULL THEN NULL
           ELSE d.tanggal_berakhir - ${this.todaySql} END AS days_to_expiry
    `;
  }

  async list(
    query: ListDocumentsQueryDto,
    ctx: UserContext,
  ): Promise<DocumentPage> {
    const params = new SqlParams();
    const where = this.buildWhere(query, ctx, params);

    if (query.sortBy === 'relevance' && !query.q) {
      throw new AppException(
        'Sorting by relevance needs a search term.',
        HttpStatus.BAD_REQUEST,
        DOCUMENT_ERROR.VALIDATION,
      );
    }

    // Counted before the paging parameters are bound: PostgreSQL rejects a
    // statement handed more values than it has placeholders.
    const countParams = [...params.all];
    const countRows = await this.dataSource.query<{ count: string }[]>(
      `SELECT count(*) AS count ${this.fromClause} WHERE ${where}`,
      countParams,
    );
    const total = Number(countRows[0]?.count ?? 0);

    if (total === 0) return { rows: [], total: 0, snippets: new Map() };

    // Bound only when it will appear in the SQL: PostgreSQL rejects a bind
    // value whose placeholder is never used ("could not determine data type").
    const relevance =
      query.sortBy === 'relevance' && query.q
        ? `ts_rank_cd(v.search_vector, websearch_to_tsquery('simple', ${params.bind(query.q)}))`
        : '0';
    const direction = query.sortDir === 'asc' ? 'ASC' : 'DESC';
    const sortExpression = SORT_EXPRESSIONS[query.sortBy](
      this.statusSql,
      relevance,
    );

    const offset = (query.page - 1) * query.limit;
    const rows = await this.dataSource.query<DocumentRow[]>(
      `SELECT ${this.selectColumns} ${this.fromClause} WHERE ${where}
       ORDER BY ${sortExpression} ${direction}, d.id ASC
       LIMIT ${params.bind(query.limit)} OFFSET ${params.bind(offset)}`,
      params.all,
    );

    const snippets =
      query.q && query.searchIn !== 'metadata'
        ? await this.loadSnippets(
            rows.map((row) => row.version_id),
            query.q,
          )
        : new Map<string, string | null>();

    return { rows, total, snippets };
  }

  /**
   * Every row matching the list filters, in the list's sort order, capped at
   * `maxRows` — the Excel export. Same WHERE builder as `list`, so an export
   * can never contain a row the caller could not see on screen.
   */
  async listForExport(
    query: DocumentFilterQuery,
    ctx: UserContext,
    maxRows: number,
  ): Promise<DocumentRow[]> {
    const params = new SqlParams();
    const where = this.buildWhere(query, ctx, params);

    const relevance =
      query.sortBy === 'relevance' && query.q
        ? `ts_rank_cd(v.search_vector, websearch_to_tsquery('simple', ${params.bind(query.q)}))`
        : '0';
    const direction = query.sortDir === 'asc' ? 'ASC' : 'DESC';
    const sortExpression = SORT_EXPRESSIONS[query.sortBy](
      this.statusSql,
      relevance,
    );

    return this.dataSource.query<DocumentRow[]>(
      `SELECT ${this.selectColumns} ${this.fromClause} WHERE ${where}
       ORDER BY ${sortExpression} ${direction}, d.id ASC
       LIMIT ${params.bind(maxRows)}`,
      params.all,
    );
  }

  /**
   * Detail lookup. A document outside the caller's scope simply is not found
   * here, which is what makes the 404 in the service honest (R-22).
   */
  async findOne(id: string, ctx: UserContext): Promise<DocumentRow | null> {
    const params = new SqlParams();
    const scope = this.scopeService.build(ctx, params);
    const idParam = params.bind(id);

    const rows = await this.dataSource.query<DocumentRow[]>(
      `SELECT ${this.selectColumns},
              cu.id AS created_by_id, cu.display_name AS created_by_name,
              uu.id AS updated_by_id, uu.display_name AS updated_by_name
       ${this.fromClause}
       LEFT JOIN ${this.schema}.users cu ON cu.id = d.created_by
       LEFT JOIN ${this.schema}.users uu ON uu.id = d.updated_by
       WHERE d.deleted_at IS NULL AND ${scope} AND d.id = ${idParam}
       LIMIT 1`,
      params.all,
    );

    return rows[0] ?? null;
  }

  private buildWhere(
    query: DocumentFilterQuery,
    ctx: UserContext,
    params: SqlParams,
  ): string {
    const conditions = [
      'd.deleted_at IS NULL',
      this.scopeService.build(ctx, params),
    ];

    if (query.category) {
      conditions.push(`d.category = ${params.bind(query.category)}`);
    }

    if (query.documentTypeId) {
      conditions.push(
        `d.document_type_id = ${params.bind(query.documentTypeId)}`,
      );
    }

    if (query.directorateId) {
      // A directorate filter also has to catch the documents owned by its
      // divisions, which carry no directorate_id of their own (spec section 11.2).
      const directorate = params.bind(query.directorateId);
      conditions.push(
        `(d.directorate_id = ${directorate} OR dv.directorate_id = ${directorate})`,
      );
    }

    if (query.divisionId) {
      conditions.push(`d.division_id = ${params.bind(query.divisionId)}`);
    }

    if (query.branchId) {
      conditions.push(`d.branch_id = ${params.bind(query.branchId)}`);
    }

    if (query.counterPartyId) {
      conditions.push(
        `d.counter_party_id = ${params.bind(query.counterPartyId)}`,
      );
    }

    if (query.status) {
      conditions.push(`(${this.statusSql}) = ${params.bind(query.status)}`);
    }

    if (query.tanggalMulaiFrom) {
      conditions.push(
        `d.tanggal_mulai >= ${params.bind(query.tanggalMulaiFrom)}::date`,
      );
    }

    if (query.tanggalMulaiTo) {
      conditions.push(
        `d.tanggal_mulai <= ${params.bind(query.tanggalMulaiTo)}::date`,
      );
    }

    // A NULL end date is excluded by these comparisons on purpose: filtering
    // on an expiry window cannot meaningfully include documents that never
    // expire (spec section 11.2).
    if (query.tanggalBerakhirFrom) {
      conditions.push(
        `d.tanggal_berakhir >= ${params.bind(query.tanggalBerakhirFrom)}::date`,
      );
    }

    if (query.tanggalBerakhirTo) {
      conditions.push(
        `d.tanggal_berakhir <= ${params.bind(query.tanggalBerakhirTo)}::date`,
      );
    }

    // The H-30 report: active documents whose expire date falls within the
    // next N days, today included.
    if (query.expiringWithinDays) {
      conditions.push(
        `d.status = 'AKTIF' AND d.tanggal_berakhir BETWEEN ${this.todaySql}
           AND ${this.todaySql} + ${params.bind(query.expiringWithinDays)}::int`,
      );
    }

    if (query.extractionStatus) {
      conditions.push(
        `v.extraction_status = ${params.bind(query.extractionStatus)}`,
      );
    }

    if (query.q) {
      conditions.push(this.buildSearch(query, params));
    }

    return conditions.join(' AND ');
  }

  /**
   * Metadata search is ILIKE (substring, so `perjan` finds `perjanjian`);
   * content search is full-text and matches whole words only.
   *
   * `websearch_to_tsquery` is the only tsquery parser safe on raw user input —
   * `to_tsquery` raises a syntax error on a stray quote or colon (R-92).
   */
  private buildSearch(query: DocumentFilterQuery, params: SqlParams): string {
    const term = query.q as string;
    const clauses: string[] = [];

    if (query.searchIn !== 'content') {
      const like = params.bind(toLikePattern(term));
      clauses.push(
        `d.nama ILIKE ${like} ESCAPE '\\'`,
        `cp.name ILIKE ${like} ESCAPE '\\'`,
        `d.nomor ILIKE ${like} ESCAPE '\\'`,
        `d.deskripsi ILIKE ${like} ESCAPE '\\'`,
        `dt.name ILIKE ${like} ESCAPE '\\'`,
        `dt.code ILIKE ${like} ESCAPE '\\'`,
      );
    }

    if (query.searchIn !== 'metadata') {
      clauses.push(
        `v.search_vector @@ websearch_to_tsquery('simple', ${params.bind(term)})`,
      );
    }

    return `(${clauses.join(' OR ')})`;
  }

  /**
   * Highlighted extracts, fetched only for the versions on the page that is
   * actually being returned — `ts_headline` has to read the document text, so
   * running it across the whole result set would be ruinous.
   *
   * Only the first 100k characters are searched for a fragment; a match past
   * that point yields no snippet, and the document still appears in the list.
   */
  private async loadSnippets(
    versionIds: string[],
    term: string,
  ): Promise<Map<string, string | null>> {
    const snippets = new Map<string, string | null>();
    if (versionIds.length === 0) return snippets;

    const rows = await this.dataSource.query<
      { version_id: string; snippet: string | null }[]
    >(
      `SELECT v.id AS version_id,
              ts_headline(
                'simple',
                left(v.extracted_text, 100000),
                websearch_to_tsquery('simple', $2),
                'StartSel="[[hl]]", StopSel="[[/hl]]", MaxFragments=2, MaxWords=20, MinWords=8'
              ) AS snippet
       FROM ${this.schema}.document_versions v
       WHERE v.id = ANY($1::uuid[])
         AND v.search_vector @@ websearch_to_tsquery('simple', $2)`,
      [versionIds, term],
    );

    for (const row of rows) {
      snippets.set(row.version_id, renderSnippet(row.snippet));
    }

    return snippets;
  }
}
