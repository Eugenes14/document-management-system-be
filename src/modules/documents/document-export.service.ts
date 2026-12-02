import { Injectable, StreamableFile } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Workbook } from 'exceljs';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { DOCUMENT_EXPORT_MAX_ROWS } from '../../common/constants/app.constants';
import type { DocumentCategory } from '../../common/constants/document.constants';
import type { DmsConfig } from '../../config/dms.config';
import type { RequestContext } from './document-access.service';
import type { StreamedFile } from './document-file.service';
import { DocumentQueryService } from './document-query.service';
import { DocumentPolicy } from './document.policy';
import { buildOwnerUnit, type DocumentRow } from './document.serializer';
import type { ExportDocumentsQueryDto } from './dto/export-documents-query.dto';
import type { UserContext } from './user-context';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  BIS: 'BIS',
  DIREKTORAT: 'Direktorat',
  DIVISI: 'Divisi',
  BRANCH: 'Branch',
  SHAREHOLDER: 'Shareholder',
};

const STATUS_LABELS: Record<string, string> = {
  AKTIF: 'Aktif',
  BERAKHIR: 'Berakhir',
};

/**
 * The document list as a spreadsheet. It runs the list's own filters, sort
 * and scope (`DocumentQueryService.listForExport`), so what is exported is
 * exactly what the filtered table shows — across every page, up to
 * `DOCUMENT_EXPORT_MAX_ROWS`.
 */
@Injectable()
export class DocumentExportService {
  private readonly timezone: string;

  constructor(
    private readonly queryService: DocumentQueryService,
    private readonly policy: DocumentPolicy,
    private readonly activityLog: ActivityLogService,
    configService: ConfigService,
  ) {
    this.timezone = configService.getOrThrow<DmsConfig>('dms').timezone;
  }

  async exportToExcel(
    query: ExportDocumentsQueryDto,
    ctx: UserContext,
    request: RequestContext,
  ): Promise<StreamedFile> {
    this.policy.assertCanViewReport(ctx, query.expiringWithinDays);

    const rows = await this.queryService.listForExport(
      query,
      ctx,
      DOCUMENT_EXPORT_MAX_ROWS,
    );

    const isExpiringReport = Boolean(query.expiringWithinDays);

    const workbook = new Workbook();
    const sheet = workbook.addWorksheet('Dokumen');
    sheet.columns = [
      { header: 'No', key: 'no', width: 6 },
      { header: 'Nama Dokumen', key: 'nama', width: 36 },
      { header: 'Pihak Terkait', key: 'counterParty', width: 28 },
      { header: 'Jenis Dokumen', key: 'jenis', width: 22 },
      { header: 'Nomor Dokumen', key: 'nomor', width: 24 },
      { header: 'Kategori', key: 'category', width: 12 },
      { header: 'Direktorat / Divisi / Cabang', key: 'unit', width: 32 },
      { header: 'Issue Date', key: 'issueDate', width: 14 },
      { header: 'Expire Date', key: 'expireDate', width: 14 },
      ...(isExpiringReport
        ? [{ header: 'Sisa Hari', key: 'daysToExpiry', width: 10 }]
        : []),
      { header: 'Status', key: 'status', width: 12 },
      { header: 'Deskripsi', key: 'deskripsi', width: 40 },
      { header: 'Versi', key: 'version', width: 8 },
      { header: 'Dibuat', key: 'createdAt', width: 20 },
    ];

    rows.forEach((row, index) => {
      sheet.addRow({
        no: index + 1,
        nama: row.nama,
        counterParty: row.counter_party_name,
        jenis: row.jenis_name,
        nomor: row.nomor,
        category: CATEGORY_LABELS[row.category] ?? row.category,
        unit: this.unitLabel(row),
        issueDate: row.tanggal_mulai,
        expireDate: row.tanggal_berakhir ?? '-',
        daysToExpiry:
          row.days_to_expiry === null ? '' : Number(row.days_to_expiry),
        status: STATUS_LABELS[row.status] ?? row.status,
        deskripsi: row.deskripsi ?? '',
        version: Number(row.version_no),
        createdAt: this.formatDateTime(row.created_at),
      });
    });

    const header = sheet.getRow(1);
    header.font = { bold: true };
    header.alignment = { vertical: 'middle' };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: sheet.columns.length },
    };

    const buffer = await workbook.xlsx.writeBuffer();

    await this.activityLog.logSafely({
      actor: ctx.username,
      actorId: ctx.id,
      type: 'download',
      action: ACTIVITY_ACTION.documentsExported,
      target: `: ${rows.length} documents`,
      targetId: null,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: { rowCount: rows.length, filters: { ...query } },
    });

    const date = this.formatDate(new Date());
    const fileName = isExpiringReport
      ? `Report Jatuh Tempo H-${query.expiringWithinDays} ${date}.xlsx`
      : `Dokumen DMS ${date}.xlsx`;

    return {
      file: new StreamableFile(Buffer.from(buffer)),
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'private, no-store',
      },
    };
  }

  private unitLabel(row: DocumentRow): string {
    const unit = buildOwnerUnit(row);

    if (unit.type === 'DIVISI' && unit.directorate) {
      return `${unit.name} (${unit.directorate.name})`;
    }

    return unit.name;
  }

  /** `YYYY-MM-DD` in the app timezone (`en-CA` formats dates that way). */
  private formatDate(date: Date): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: this.timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }

  private formatDateTime(value: Date): string {
    const date = new Date(value);
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone: this.timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);

    return `${this.formatDate(date)} ${time}`;
  }
}
