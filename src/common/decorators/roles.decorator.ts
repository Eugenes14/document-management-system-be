import { SetMetadata } from '@nestjs/common';
import type { RoleCode } from '../constants/role.constants';

export const ROLES_KEY = 'roles';

/** Requires the caller to hold at least one of the given role codes (any-of). */
export const Roles = (...roles: RoleCode[]) => SetMetadata(ROLES_KEY, roles);
