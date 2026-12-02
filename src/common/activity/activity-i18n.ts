import type { ActivityResult, ActivityType } from './activity-log.entity';
import {
  cleanTarget,
  resolveActivityAction,
  type ActivityActionKey,
  type ActivityActionParams,
} from './activity-actions';

/**
 * The audit trail in the reader's language.
 *
 * The stored rows stay English; these labels are applied on the way out, to
 * the list and to the Excel export, which is why they live on the backend —
 * the export is built here. The dashboard feed reads as full sentences and is
 * translated by the frontend instead; these are the terse column labels.
 */
export const ACTIVITY_LOCALES = ['en', 'id'] as const;

export type ActivityLocale = (typeof ACTIVITY_LOCALES)[number];

export const DEFAULT_ACTIVITY_LOCALE: ActivityLocale = 'en';

interface ActivityLocaleText {
  actions: Record<ActivityActionKey, string>;
  /** Targets with wording of their own; the rest are shown as stored. */
  targets: Partial<Record<ActivityActionKey, string>>;
  types: Record<ActivityType, string>;
  results: Record<ActivityResult, string>;
  export: {
    sheetName: string;
    fileName: string;
    columns: {
      timestamp: string;
      actor: string;
      type: string;
      action: string;
      target: string;
      result: string;
      ipAddress: string;
      userAgent: string;
    };
  };
}

const APPROVER_TARGET_EN = '{target} (sequence {sequence})';
const APPROVER_TARGET_ID = '{target} (urutan {sequence})';

const TEXT: Record<ActivityLocale, ActivityLocaleText> = {
  en: {
    actions: {
      login: 'Logged in',
      directorateCreated: 'Created directorate',
      directorateUpdated: 'Updated directorate',
      directorateDeleted: 'Deleted directorate',
      divisionCreated: 'Created division',
      divisionUpdated: 'Updated division',
      divisionDeleted: 'Deleted division',
      branchCreated: 'Created branch',
      branchUpdated: 'Updated branch',
      branchDeleted: 'Deleted branch',
      counterPartyCreated: 'Created counter party',
      counterPartyUpdated: 'Updated counter party',
      counterPartyDeleted: 'Deleted counter party',
      documentTypeCreated: 'Created document type',
      documentTypeUpdated: 'Updated document type',
      documentTypeDeleted: 'Deleted document type',
      priorityApproverCreated: 'Added priority approver',
      priorityApproverUpdated: 'Updated priority approver',
      priorityApproversReordered: 'Reordered priority approvers',
      priorityApproverDeleted: 'Removed priority approver',
      userCreated: 'Created user',
      userUpdated: 'Updated user',
      userUpdatedApprovalRequested: 'Updated user (approval requested)',
      userActivated: 'Activated user',
      userDeactivated: 'Deactivated user',
      userDeleted: 'Deleted user',
      userApprovalOpened: 'Opened user approval',
      userApproved: 'Approved user (step {step}/{total})',
      userRejected: 'Rejected user (step {step}/{total})',
      documentAccessDenied: 'Access denied',
      documentCreated: 'Created document',
      documentUpdated: 'Updated document',
      documentMoved: 'Moved document',
      documentDeleted: 'Deleted document',
      documentDetailViewed: 'Viewed document details',
      documentViewed: 'Viewed document',
      documentDownloaded: 'Downloaded document',
      documentPrinted: 'Printed document',
      documentVersionUploaded: 'Uploaded new document version',
      documentVersionReplaced: 'Replaced document version file',
      documentExtractionRetried: 'Retried text extraction',
      documentExpired: 'Document expired',
      documentAttachmentAdded: 'Added document attachment',
      documentAttachmentDeleted: 'Deleted document attachment',
      documentAttachmentViewed: 'Viewed document attachment',
      documentAttachmentDownloaded: 'Downloaded document attachment',
      documentEmailQueued: 'Queued document email',
      documentEmailSent: 'Sent document by email',
      documentEmailFailed: 'Failed to send document by email',
      documentsExported: 'Exported document list',
    },
    targets: {
      login: 'User: {username}',
      priorityApproverCreated: APPROVER_TARGET_EN,
      priorityApproverUpdated: APPROVER_TARGET_EN,
      priorityApproversReordered: '{count} approvers',
      documentsExported: '{count} documents',
    },
    types: {
      create: 'Create',
      update: 'Update',
      delete: 'Delete',
      login: 'Login',
      view: 'View',
      upload: 'Upload',
      download: 'Download',
      send: 'Send',
    },
    results: { SUCCESS: 'Success', DENIED: 'Denied', FAILED: 'Failed' },
    export: {
      sheetName: 'Audit Trail',
      fileName: 'Audit Trail Document Management System.xlsx',
      columns: {
        timestamp: 'Timestamp',
        actor: 'Actor',
        type: 'Type',
        action: 'Action',
        target: 'Target',
        result: 'Result',
        ipAddress: 'IP Address',
        userAgent: 'User Agent',
      },
    },
  },
  id: {
    actions: {
      login: 'Masuk ke sistem',
      directorateCreated: 'Menambahkan direktorat',
      directorateUpdated: 'Memperbarui direktorat',
      directorateDeleted: 'Menghapus direktorat',
      divisionCreated: 'Menambahkan divisi',
      divisionUpdated: 'Memperbarui divisi',
      divisionDeleted: 'Menghapus divisi',
      branchCreated: 'Menambahkan cabang',
      branchUpdated: 'Memperbarui cabang',
      branchDeleted: 'Menghapus cabang',
      counterPartyCreated: 'Menambahkan pihak mitra',
      counterPartyUpdated: 'Memperbarui pihak mitra',
      counterPartyDeleted: 'Menghapus pihak mitra',
      documentTypeCreated: 'Menambahkan jenis dokumen',
      documentTypeUpdated: 'Memperbarui jenis dokumen',
      documentTypeDeleted: 'Menghapus jenis dokumen',
      priorityApproverCreated: 'Menambahkan approver prioritas',
      priorityApproverUpdated: 'Memperbarui approver prioritas',
      priorityApproversReordered: 'Mengubah urutan approver prioritas',
      priorityApproverDeleted: 'Menghapus approver prioritas',
      userCreated: 'Menambahkan pengguna',
      userUpdated: 'Memperbarui pengguna',
      userUpdatedApprovalRequested:
        'Memperbarui pengguna (persetujuan diajukan)',
      userActivated: 'Mengaktifkan pengguna',
      userDeactivated: 'Menonaktifkan pengguna',
      userDeleted: 'Menghapus pengguna',
      userApprovalOpened: 'Membuka persetujuan pengguna',
      userApproved: 'Menyetujui pengguna (tahap {step}/{total})',
      userRejected: 'Menolak pengguna (tahap {step}/{total})',
      documentAccessDenied: 'Akses ditolak',
      documentCreated: 'Menambahkan dokumen',
      documentUpdated: 'Memperbarui dokumen',
      documentMoved: 'Memindahkan dokumen',
      documentDeleted: 'Menghapus dokumen',
      documentDetailViewed: 'Membuka detail dokumen',
      documentViewed: 'Melihat dokumen',
      documentDownloaded: 'Mengunduh dokumen',
      documentPrinted: 'Mencetak dokumen',
      documentVersionUploaded: 'Mengunggah versi baru dokumen',
      documentVersionReplaced: 'Mengganti berkas versi dokumen',
      documentExtractionRetried: 'Mengulang ekstraksi teks',
      documentExpired: 'Dokumen kedaluwarsa',
      documentAttachmentAdded: 'Menambahkan lampiran dokumen',
      documentAttachmentDeleted: 'Menghapus lampiran dokumen',
      documentAttachmentViewed: 'Melihat lampiran dokumen',
      documentAttachmentDownloaded: 'Mengunduh lampiran dokumen',
      documentEmailQueued: 'Menjadwalkan email dokumen',
      documentEmailSent: 'Mengirim dokumen lewat email',
      documentEmailFailed: 'Gagal mengirim dokumen lewat email',
      documentsExported: 'Mengekspor daftar dokumen',
    },
    targets: {
      login: 'Pengguna: {username}',
      priorityApproverCreated: APPROVER_TARGET_ID,
      priorityApproverUpdated: APPROVER_TARGET_ID,
      priorityApproversReordered: '{count} approver',
      documentsExported: '{count} dokumen',
    },
    types: {
      create: 'Tambah',
      update: 'Ubah',
      delete: 'Hapus',
      login: 'Masuk',
      view: 'Lihat',
      upload: 'Unggah',
      download: 'Unduh',
      send: 'Kirim',
    },
    results: { SUCCESS: 'Berhasil', DENIED: 'Ditolak', FAILED: 'Gagal' },
    export: {
      sheetName: 'Jejak Audit',
      fileName: 'Jejak Audit Document Management System.xlsx',
      columns: {
        timestamp: 'Waktu',
        actor: 'Pelaku',
        type: 'Jenis',
        action: 'Tindakan',
        target: 'Objek',
        result: 'Hasil',
        ipAddress: 'Alamat IP',
        userAgent: 'User Agent',
      },
    },
  },
};

const PLACEHOLDER = /\{(\w+)\}/g;

function fill(template: string, params: ActivityActionParams): string {
  return template.replace(
    PLACEHOLDER,
    (match, name: string) => params[name] ?? match,
  );
}

export function activityText(locale: ActivityLocale): ActivityLocaleText {
  return TEXT[locale];
}

export interface LocalizedActivity {
  actionKey: ActivityActionKey | null;
  actionParams: ActivityActionParams;
  actionLabel: string;
  targetLabel: string;
}

/**
 * One stored row's action and target in `locale`. An action outside the
 * catalogue keeps its stored English text; only the `: ` prefix is dropped.
 */
export function localizeActivity(
  action: string,
  target: string,
  locale: ActivityLocale,
): LocalizedActivity {
  const resolved = resolveActivityAction(action, target);
  const stored = cleanTarget(target);

  if (!resolved) {
    return {
      actionKey: null,
      actionParams: {},
      actionLabel: action,
      targetLabel: stored,
    };
  }

  const text = TEXT[locale];
  const targetTemplate = text.targets[resolved.key];

  return {
    actionKey: resolved.key,
    actionParams: resolved.params,
    actionLabel: fill(text.actions[resolved.key], resolved.params),
    targetLabel: targetTemplate
      ? fill(targetTemplate, resolved.params)
      : (resolved.params.target ?? stored),
  };
}

/**
 * The actions whose label in `locale` contains `search`, so a search typed in
 * the reader's language also finds the rows stored in English.
 */
export function findActionKeysByLabel(
  search: string,
  locale: ActivityLocale,
): ActivityActionKey[] {
  const needle = search.trim().toLocaleLowerCase();
  if (!needle) return [];

  return (Object.entries(TEXT[locale].actions) as [ActivityActionKey, string][])
    .filter(([, label]) => label.toLocaleLowerCase().includes(needle))
    .map(([key]) => key);
}
