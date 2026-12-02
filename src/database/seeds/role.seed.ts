import type { DataSource } from 'typeorm';
import {
  ALL_PERMISSION_KEYS,
  type PermissionKey,
} from '../../common/constants/permission.constants';
import { ROLES } from '../../common/constants/role.constants';
import { Permission } from '../../modules/permissions/entities/permission.entity';
import { Role } from '../../modules/roles/entities/role.entity';

interface RoleDefinition {
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissionKeys: PermissionKey[];
}

const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    code: ROLES.SUPER_ADMIN,
    name: 'Super Admin',
    description: 'Full access to every module.',
    isSystem: true,
    permissionKeys: ALL_PERMISSION_KEYS,
  },
  {
    code: ROLES.SEKRETARIS,
    name: 'Sekretaris',
    description: 'Manages documents and document versions.',
    isSystem: true,
    permissionKeys: [],
  },
  {
    code: ROLES.SUPER_USER,
    name: 'Super User',
    description: 'Reads authorized documents.',
    isSystem: true,
    permissionKeys: [],
  },
  {
    code: ROLES.DIREKTUR,
    name: 'Direktur',
    description: 'Accesses documents according to assigned permissions.',
    isSystem: true,
    permissionKeys: [],
  },
  {
    code: ROLES.KEPALA_DIVISI,
    name: 'Kepala Divisi',
    description: 'Accesses documents according to assigned permissions.',
    isSystem: true,
    permissionKeys: [],
  },
  {
    code: ROLES.KEPALA_BAGIAN,
    name: 'Kepala Bagian',
    description: 'Accesses documents according to assigned permissions.',
    isSystem: true,
    permissionKeys: [],
  },
];

export async function seedRoles(
  dataSource: DataSource,
  permissions: Permission[],
): Promise<Role[]> {
  const repository = dataSource.getRepository(Role);
  const byKey = new Map(
    permissions.map((permission) => [permission.key, permission]),
  );

  const results: Role[] = [];

  for (const definition of ROLE_DEFINITIONS) {
    const grants = definition.permissionKeys
      .map((key) => byKey.get(key))
      .filter((permission): permission is Permission => Boolean(permission));

    const existing = await repository.findOne({
      where: { code: definition.code },
      relations: { permissions: true },
    });

    const role = existing ?? repository.create({
      code: definition.code,
    });

    role.name = definition.name;
    role.description = definition.description;
    role.status = 'active';
    role.isSystem = definition.isSystem;

    const mergedPermissions = new Map(
      (existing?.permissions ?? []).map((permission) => [
        permission.key,
        permission,
      ]),
    );

    for (const permission of grants) {
      mergedPermissions.set(permission.key, permission);
    }

    role.permissions = [...mergedPermissions.values()];

    results.push(await repository.save(role));
  }

  return results;
}
