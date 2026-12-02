import type { DataSource } from 'typeorm';
import {
  PERMISSIONS,
  type PermissionKey,
} from '../../common/constants/permission.constants';
import { ROLES } from '../../common/constants/role.constants';
import { Permission } from '../../modules/permissions/entities/permission.entity';
import { Role } from '../../modules/roles/entities/role.entity';

/**
 * The role/permission matrix from DMS spec section 4.3.
 *
 * `super_admin` is absent on purpose: it administers the system, not the
 * bank's documents, and need-to-know says an IT account should not be able to
 * read board minutes. Granting it access is a data change in the role screen,
 * not a code change.
 */
const DOCUMENT_GRANTS: Record<string, PermissionKey[]> = {
  [ROLES.SEKRETARIS]: [
    PERMISSIONS.DOCUMENT_READ,
    PERMISSIONS.DOCUMENT_CREATE,
    PERMISSIONS.DOCUMENT_UPDATE,
    PERMISSIONS.DOCUMENT_DELETE,
    PERMISSIONS.DOCUMENT_DOWNLOAD,
    PERMISSIONS.DOCUMENT_SEND_EMAIL,
    PERMISSIONS.DOCUMENT_PREVIEW,
    PERMISSIONS.DOCUMENT_PRINT,
    PERMISSIONS.DOCUMENT_VERSION_READ,
    PERMISSIONS.DOCUMENT_VERSION_CREATE,
    PERMISSIONS.DOCUMENT_EXTRACTION_RETRY,
  PERMISSIONS.DOCUMENT_TYPE_VIEW,
  PERMISSIONS.DOCUMENT_TYPE_CREATE,
  PERMISSIONS.DOCUMENT_TYPE_UPDATE,
  PERMISSIONS.DOCUMENT_TYPE_DELETE,

  ],
  [ROLES.SUPER_USER]: [
    PERMISSIONS.DOCUMENT_READ,
    PERMISSIONS.DOCUMENT_DOWNLOAD,
    PERMISSIONS.DOCUMENT_SEND_EMAIL,
    PERMISSIONS.DOCUMENT_PREVIEW,
    PERMISSIONS.DOCUMENT_PRINT,
    PERMISSIONS.DOCUMENT_VERSION_READ,
  ],
  [ROLES.DIREKTUR]: [
    PERMISSIONS.DOCUMENT_READ,
    PERMISSIONS.DOCUMENT_DOWNLOAD,
    PERMISSIONS.DOCUMENT_SEND_EMAIL,
    PERMISSIONS.DOCUMENT_PREVIEW,
    PERMISSIONS.DOCUMENT_PRINT,
    PERMISSIONS.DOCUMENT_VERSION_READ,
  ],
  [ROLES.KEPALA_DIVISI]: [
    PERMISSIONS.DOCUMENT_READ,
    PERMISSIONS.DOCUMENT_DOWNLOAD,
    PERMISSIONS.DOCUMENT_SEND_EMAIL,
    PERMISSIONS.DOCUMENT_PREVIEW,
    PERMISSIONS.DOCUMENT_PRINT,
    PERMISSIONS.DOCUMENT_VERSION_READ,
  ],
  [ROLES.KEPALA_BAGIAN]: [
    PERMISSIONS.DOCUMENT_READ,
    PERMISSIONS.DOCUMENT_DOWNLOAD,
    PERMISSIONS.DOCUMENT_SEND_EMAIL,
    PERMISSIONS.DOCUMENT_PREVIEW,
    PERMISSIONS.DOCUMENT_PRINT,
    PERMISSIONS.DOCUMENT_VERSION_READ,
  ],
};

/**
 * Grants the document permissions to the roles that should have them.
 *
 * Strictly additive. Roles already exist in this deployment and are edited
 * through the role screen, so re-running the seeder must never revoke a grant
 * an administrator made by hand — it only fills in what is missing (spec section 4.3).
 *
 * A role named in the matrix but absent from the database aborts the whole
 * thing: a silently skipped role is a role whose users quietly cannot see
 * their documents.
 */
export async function seedDocumentPermissions(
  dataSource: DataSource,
): Promise<void> {
  const roleRepository = dataSource.getRepository(Role);
  const permissionRepository = dataSource.getRepository(Permission);

  const requiredCodes = Object.keys(DOCUMENT_GRANTS);
  const roles = await roleRepository.find({
    where: requiredCodes.map((code) => ({ code })),
    relations: { permissions: true },
  });

  const missing = requiredCodes.filter(
    (code) => !roles.some((role) => role.code === code),
  );

  if (missing.length > 0) {
    throw new Error(
      `[seed] These roles are missing from the database: ${missing.join(', ')}. Create them before seeding document permissions.`,
    );
  }

  const permissions = await permissionRepository.find();
  const byKey = new Map(permissions.map((entry) => [entry.key, entry]));

  await dataSource.transaction(async (manager) => {
    for (const role of roles) {
      const granted = new Set((role.permissions ?? []).map((p) => p.key));
      const toAdd = DOCUMENT_GRANTS[role.code]
        .filter((key) => !granted.has(key))
        .map((key) => byKey.get(key))
        .filter((entry): entry is Permission => Boolean(entry));

      if (toAdd.length === 0) continue;

      role.permissions = [...(role.permissions ?? []), ...toAdd];
      await manager.save(Role, role);

      console.log(
        `[seed] ${role.code}: granted ${toAdd.map((p) => p.key).join(', ')}`,
      );
    }
  });
}
