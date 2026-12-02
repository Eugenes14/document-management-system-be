import type { PermissionKey } from '../constants/permission.constants';
import type { RoleCode } from '../constants/role.constants';

/**
 * The shape `JwtStrategy.validate()` attaches to `request.user`. Lives in
 * `common/` (not `modules/auth/`) because `common/`'s guards and decorators
 * depend on it, and `common/` must never import from `modules/` (spec section 6.4).
 *
 * `directorateId`/`divisionId` are re-read from the database on every request
 * alongside roles and permissions (DMS R-03) — a unit reassignment must take
 * effect without waiting for the access token to expire, so none of these
 * fields may be sourced from the JWT payload.
 */
export interface AuthenticatedUser {
  sub: string;
  username: string;
  email: string;
  displayName: string;
  roles: RoleCode[];
  permissions: PermissionKey[];
  directorateId: string | null;
  divisionId: string | null;
  /** Per-account access to BRANCH / SHAREHOLDER documents, re-read every request. */
  canViewBranchDocuments: boolean;
  canViewShareholderDocuments: boolean;
}
