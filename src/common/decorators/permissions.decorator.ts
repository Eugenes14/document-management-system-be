import { SetMetadata } from '@nestjs/common';
import type { PermissionKey } from '../constants/permission.constants';

export const PERMISSIONS_KEY = 'permissions';

/** Requires the caller to hold every listed permission key (all-of). */
export const RequirePermissions = (...permissions: PermissionKey[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
