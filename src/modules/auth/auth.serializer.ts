import type { User } from '../users/entities/user.entity';
import type { Role } from '../roles/entities/role.entity';
import type { ApprovalAccess } from '../user-approvals/user-approvals.service';

export interface AuthRolePayload {
  id: string;
  name: string;
  code: string;
  permissions: string[];
}

export interface AuthUnitPayload {
  id: string;
  code: string;
  name: string;
}

export interface AuthResponse {
  user: {
    id: string;
    username: string;
    displayName: string;
    email: string;
    avatarUrl: string | null;
    /**
     * The unit the account belongs to. The frontend needs it to explain an
     * empty document list: a director with no directorate sees nothing, and
     * "you are not assigned to a directorate" is a far better answer than an
     * unexplained empty table (DMS R-20, R-33).
     */
    directorate: AuthUnitPayload | null;
    division: AuthUnitPayload | null;
    /** Access to the restricted document categories, for the UI's filters. */
    canViewBranchDocuments: boolean;
    canViewShareholderDocuments: boolean;
  };
  role: AuthRolePayload | AuthRolePayload[];
  /** Flattened union across every role, so the client need not merge them. */
  roles: string[];
  permissions: string[];
  /**
   * Whether the account may decide department-head approvals. Being a
   * project owner is data rather than a role, so it cannot be read off
   * `permissions`; the frontend turns `canApprove` into its menu rule.
   */
  approval: ApprovalAccess;
  token: string;
}

const NO_APPROVAL_ACCESS: ApprovalAccess = {
  canApprove: false,
  asDivisionHead: false,
  asPriorityApprover: false,
};

function toRolePayload(role: Role): AuthRolePayload {
  return {
    id: role.id,
    name: role.name,
    code: role.code,
    permissions: (role.permissions ?? []).map((permission) => permission.key),
  };
}

/**
 * Builds the §9.2 login/`me` envelope. `AUTH_MULTI_ROLE=false` emits `role`
 * as a single object (and `user.roles` MUST already hold exactly one role —
 * enforced by `UsersService`, not here); `true` emits an array. The schema
 * underneath is always many-to-many, so this switch only changes
 * serialization.
 */
export function serializeAuthResponse(
  user: User,
  token: string,
  multiRole: boolean,
  approval: ApprovalAccess = NO_APPROVAL_ACCESS,
): AuthResponse {
  const rolePayloads = user.roles.map(toRolePayload);
  const permissions = new Set<string>();

  for (const role of rolePayloads) {
    for (const permission of role.permissions) permissions.add(permission);
  }

  return {
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      avatarUrl: user.avatarUrl ?? null,
      directorate: user.directorate
        ? {
            id: user.directorate.id,
            code: user.directorate.code,
            name: user.directorate.name,
          }
        : null,
      division: user.division
        ? {
            id: user.division.id,
            code: user.division.code,
            name: user.division.name,
          }
        : null,
      canViewBranchDocuments: user.canViewBranchDocuments ?? false,
      canViewShareholderDocuments: user.canViewShareholderDocuments ?? false,
    },
    role: multiRole ? rolePayloads : (rolePayloads[0] ?? null),
    roles: rolePayloads.map((role) => role.code),
    permissions: Array.from(permissions),
    approval,
    token,
  };
}
