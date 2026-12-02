export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 100;

/** Safety cap for the audit trail Excel export — prevents a filterless export from streaming an unbounded table. */
export const AUDIT_TRAIL_EXPORT_MAX_ROWS = 10_000;

/** Same safety cap for the document list Excel export. */
export const DOCUMENT_EXPORT_MAX_ROWS = 10_000;

export const DEFAULT_UPLOAD_MAX_SIZE_MB = 5;
export const DEFAULT_UPLOAD_ALLOWED_MIME = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
];

/** Column names each list endpoint accepts for `sortBy` — enforced as an allow-list before reaching the query builder. */
export const SORTABLE_COLUMNS = {
  users: [
    'displayName',
    'username',
    'email',
    'status',
    'createdAt',
    'lastLoginAt',
  ],
  roles: ['name', 'code', 'status', 'createdAt'],
  permissions: ['key', 'name', 'module', 'status', 'createdAt'],
  directorate: ['name', 'description', 'createdAt'],
  divisions: ['name', 'description', 'createdAt'],
  counterParties: ['code', 'name', 'createdAt'],
  branches: ['code', 'name', 'createdAt'],
  priorityApprovers: ['sequence', 'createdAt'],
  userApprovals: ['createdAt', 'updatedAt'],
  documentTypes: ['name', 'code'],
  auditTrail: ['createdAt', 'type', 'action', 'actor', 'result'],
} as const;
