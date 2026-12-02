import type { DataSource } from 'typeorm';
import {
  ALL_PERMISSION_KEYS,
  type PermissionKey,
} from '../../common/constants/permission.constants';
import { Permission } from '../../modules/permissions/entities/permission.entity';

const LABELS: Record<PermissionKey, string> = {
  'users.view': 'View users',
  'users.create': 'Create users',
  'users.update': 'Update users',
  'users.delete': 'Delete users',
  'roles.view': 'View roles',
  'roles.create': 'Create roles',
  'roles.update': 'Update roles',
  'roles.delete': 'Delete roles',
  'permissions.view': 'View permissions',
  'permissions.create': 'Create permissions',
  'permissions.update': 'Update permissions',
  'permissions.delete': 'Delete permissions',
  'directorates.view': 'View directorates',
  'directorates.create': 'Create directorates',
  'directorates.update': 'Update directorates',
  'directorates.delete': 'Delete directorates',
  'divisions.view': 'View divisions',
  'divisions.create': 'Create divisions',
  'divisions.update': 'Update divisions',
  'divisions.delete': 'Delete divisions',
  'priority_approvers.view': 'View priority approvers',
  'priority_approvers.create': 'Create priority approvers',
  'priority_approvers.update': 'Update priority approvers',
  'priority_approvers.delete': 'Delete priority approvers',
  'counter_parties.view': 'View counter parties',
  'counter_parties.create': 'Create counter parties',
  'counter_parties.update': 'Update counter parties',
  'counter_parties.delete': 'Delete counter parties',
  'branches.view': 'View branches',
  'branches.create': 'Create branches',
  'branches.update': 'Update branches',
  'branches.delete': 'Delete branches',
  'profile.view': 'View own profile',
  'profile.update': 'Update own profile',
  'dashboard.view': 'View dashboard',
  'document.view': 'View documents',
  'document.create': 'Upload documents',
  'document.update': 'Edit document metadata',
  'document.delete': 'Delete documents',
  'document.download': 'Download documents',
  'document.preview': 'Preview documents',
  'document.print': 'Print documents',
  'document_version.view': 'View document versions',
  'document_version.create': 'Upload a new document version',
  'document_version.update': 'Replace a document version file',
  'document_extraction.retry': 'Retry content extraction',
  'document.send_email': 'Send document by email',
  'document_report.view': 'View document expiry report',
  'document_type.view': 'View Document Types',
  'document_type.create': 'Create Document Types',
  'document_type.update': 'Update Document Types',
  'document_type.delete': 'Update Document Types',
  'audit_trail.view': 'View audit trail',
};

/**
 * `resource.action` is the key format, and for most modules the resource and
 * the module are the same word. The document keys break that: they span four
 * resources (`document`, `document_version`, `document_extraction`,
 * `document_type`) but belong to one module in the permission screen.
 */
const MODULE_OVERRIDES: Partial<Record<PermissionKey, string>> = {
  'document.view': 'Documents',
  'document.create': 'Documents',
  'document.update': 'Documents',
  'document.delete': 'Documents',
  'document.download': 'Documents',
  'document.preview': 'Documents',
  'document.print': 'Documents',
  'document_version.view': 'Documents',
  'document_version.create': 'Documents',
  'document_version.update': 'Documents',
  'document_extraction.retry': 'Documents',
  'document.send_email': 'Documents',
  'document_report.view': 'Documents',
};

/** Idempotent (upsert by `key`). Seeds every permission declared in `permission.constants.ts`. */
export async function seedPermissions(
  dataSource: DataSource,
): Promise<Permission[]> {
  const repository = dataSource.getRepository(Permission);

  const permissions = await Promise.all(
    ALL_PERMISSION_KEYS.map(async (key) => {
      const [resource, action] = key.split('.');
      const existing = await repository.findOne({ where: { key } });

      const values: Partial<Permission> = {
        key,
        name: LABELS[key],
        module: MODULE_OVERRIDES[key] ?? resource,
        resource,
        action,
        description: LABELS[key],
        status: 'active',
      };

      if (existing) {
        await repository.update(existing.id, values);
        return repository.findOneByOrFail({ id: existing.id });
      }

      return repository.save(repository.create(values));
    }),
  );

  return permissions;
}
