/**
 * Permission keys. Mirrors `frontend/src/features/*\/permissions.ts` —
 * these are the exact strings stored in `role_permissions` and returned in
 * `Role.permissions` / the login envelope's `role.permissions`.
 */
export const PERMISSIONS = {
  USERS_VIEW: 'users.view',
  USERS_CREATE: 'users.create',
  USERS_UPDATE: 'users.update',
  USERS_DELETE: 'users.delete',

  ROLES_VIEW: 'roles.view',
  ROLES_CREATE: 'roles.create',
  ROLES_UPDATE: 'roles.update',
  ROLES_DELETE: 'roles.delete',

  PERMISSIONS_VIEW: 'permissions.view',
  PERMISSIONS_CREATE: 'permissions.create',
  PERMISSIONS_UPDATE: 'permissions.update',
  PERMISSIONS_DELETE: 'permissions.delete',

  DIRECTORATE_VIEW: 'directorates.view',
  DIRECTORATE_CREATE: 'directorates.create',
  DIRECTORATE_UPDATE: 'directorates.update',
  DIRECTORATE_DELETE: 'directorates.delete',

  DIVISIONS_VIEW: 'divisions.view',
  DIVISIONS_CREATE: 'divisions.create',
  DIVISIONS_UPDATE: 'divisions.update',
  DIVISIONS_DELETE: 'divisions.delete',

  PRIORITY_APPROVERS_VIEW: 'priority_approvers.view',
  PRIORITY_APPROVERS_CREATE: 'priority_approvers.create',
  PRIORITY_APPROVERS_UPDATE: 'priority_approvers.update',
  PRIORITY_APPROVERS_DELETE: 'priority_approvers.delete',

  COUNTER_PARTIES_VIEW: 'counter_parties.view',
  COUNTER_PARTIES_CREATE: 'counter_parties.create',
  COUNTER_PARTIES_UPDATE: 'counter_parties.update',
  COUNTER_PARTIES_DELETE: 'counter_parties.delete',

  BRANCHES_VIEW: 'branches.view',
  BRANCHES_CREATE: 'branches.create',
  BRANCHES_UPDATE: 'branches.update',
  BRANCHES_DELETE: 'branches.delete',

  PROFILE_VIEW: 'profile.view',
  PROFILE_UPDATE: 'profile.update',

  DASHBOARD_VIEW: 'dashboard.view',

  DOCUMENT_READ: 'document.view',
  DOCUMENT_CREATE: 'document.create',
  DOCUMENT_UPDATE: 'document.update',
  DOCUMENT_DELETE: 'document.delete',
  DOCUMENT_DOWNLOAD: 'document.download',
  DOCUMENT_PREVIEW: 'document.preview',
  DOCUMENT_PRINT: 'document.print',
  DOCUMENT_VERSION_READ: 'document_version.view',
  DOCUMENT_VERSION_CREATE: 'document_version.create',
  DOCUMENT_VERSION_UPDATE: 'document_version.update',
  DOCUMENT_EXTRACTION_RETRY: 'document_extraction.retry',
  DOCUMENT_SEND_EMAIL: 'document.send_email',
  DOCUMENT_REPORT_VIEW: 'document_report.view',

  DOCUMENT_TYPE_VIEW: 'document_type.view',
  DOCUMENT_TYPE_CREATE: 'document_type.create',
  DOCUMENT_TYPE_UPDATE: 'document_type.update',
  DOCUMENT_TYPE_DELETE: 'document_type.delete',

  AUDIT_TRAIL_VIEW: 'audit_trail.view',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSION_KEYS: PermissionKey[] = Object.values(PERMISSIONS);
