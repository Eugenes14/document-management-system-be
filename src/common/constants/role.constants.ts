/**
 * Role codes. Mirrors `frontend/src/constants/role.constants.ts` exactly —
 * the login envelope's `role.code` and `User.roles[]` entries must match
 * these strings verbatim, or the frontend's route/permission rules silently
 * stop matching.
 */
export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  KEPALA_DIVISI: 'division_head',
  KEPALA_BAGIAN: 'department_head',
  DIREKTUR: 'directore',
  SUPER_USER: 'super_user',
  SEKRETARIS: 'secretary'
} as const;

export type RoleCode = (typeof ROLES)[keyof typeof ROLES];

export const ALL_ROLE_CODES: RoleCode[] = Object.values(ROLES);
