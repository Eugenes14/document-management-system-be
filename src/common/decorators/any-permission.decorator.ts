import { SetMetadata } from '@nestjs/common';
import type { PermissionKey } from '../constants/permission.constants';

export const ANY_PERMISSION_KEY = 'anyPermission';

/** Requires the caller to hold at least one of the listed permission keys (any-of). Mirrors the frontend's `anyPermission` rule. */
export const AnyPermission = (...permissions: PermissionKey[]) =>
  SetMetadata(ANY_PERMISSION_KEY, permissions);
