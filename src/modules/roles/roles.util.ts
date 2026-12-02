import type { PermissionKey } from '../../common/constants/permission.constants';
import type { Role } from './entities/role.entity';

/** Union of every permission key granted by any of the given roles. */
export function permissionKeysFromRoles(roles: Role[]): PermissionKey[] {
  const keys = new Set<string>();
  for (const role of roles) {
    for (const permission of role.permissions ?? []) {
      keys.add(permission.key);
    }
  }
  return Array.from(keys) as PermissionKey[];
}
