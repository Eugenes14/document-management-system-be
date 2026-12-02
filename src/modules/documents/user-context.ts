import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

/**
 * Everything the scope rules and the policy need about the caller (spec section 5.5),
 * in one shape so neither has to reach back into the request.
 *
 * These values come from `JwtStrategy`, which re-reads the user row on every
 * request — never from the token's own claims (R-03).
 */
export interface UserContext {
  id: string;
  email: string;
  username: string;
  displayName: string;
  roleCodes: string[];
  permissionKeys: string[];
  directorateId: string | null;
  divisionId: string | null;
  /** Access to BRANCH documents; absent means no. */
  canViewBranchDocuments?: boolean;
  /** Access to SHAREHOLDER documents; absent means no. */
  canViewShareholderDocuments?: boolean;
}

export function toUserContext(user: AuthenticatedUser): UserContext {
  return {
    id: user.sub,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    roleCodes: user.roles,
    permissionKeys: user.permissions,
    directorateId: user.directorateId,
    divisionId: user.divisionId,
    canViewBranchDocuments: user.canViewBranchDocuments,
    canViewShareholderDocuments: user.canViewShareholderDocuments,
  };
}

export function hasRole(ctx: UserContext, ...codes: string[]): boolean {
  return codes.some((code) => ctx.roleCodes.includes(code));
}

export function hasPermission(ctx: UserContext, key: string): boolean {
  return ctx.permissionKeys.includes(key);
}
