import { Injectable } from '@nestjs/common';
import { ROLES } from '../../common/constants/role.constants';
import type { SqlParams } from './sql-params.util';
import { hasRole, type UserContext } from './user-context';

/**
 * The single source of truth for "which documents may this user touch"
 * (spec section 5.3). Every endpoint that reads or writes a document — list, detail,
 * preview, download, versions, print-log, update, delete — runs its query
 * through this, so there is exactly one place where the rule can be wrong
 * (R-21).
 *
 * The rule, per category:
 *  - secretary: everything;
 *  - super_user: everything except the restricted categories;
 *  - director: every BIS document plus DIREKTORAT documents of their own
 *    directorate;
 *  - division / department head: DIVISI documents of their own division;
 *  - BRANCH / SHAREHOLDER: only accounts with the matching per-user flag,
 *    whatever their role.
 *
 * `build` answers it for one user over many documents; `audienceSql` answers
 * the reverse (which users see one document) for notifications. Both live
 * here so the two directions cannot drift apart.
 *
 * Permissions answer a different question: whether an action is allowed at
 * all. Both layers always apply (spec section 4.3).
 */
@Injectable()
export class DocumentScopeService {
  /**
   * Returns a SQL boolean expression to AND into the WHERE clause.
   *
   * The fallback is `1 = 0`, never "no condition": a `directore` whose
   * `directorate_id` was never filled in must see nothing rather than
   * everything (R-20). That is the whole reason this returns an expression
   * instead of an optional one.
   */
  build(ctx: UserContext, params: SqlParams, alias = 'd'): string {
    if (hasRole(ctx, ROLES.SEKRETARIS)) return 'TRUE';

    const conditions: string[] = [];

    if (hasRole(ctx, ROLES.SUPER_USER)) {
      conditions.push(`${alias}.category NOT IN ('BRANCH', 'SHAREHOLDER')`);
    }

    if (hasRole(ctx, ROLES.DIREKTUR)) {
      // BIS documents are shared by every director, whichever directorate
      // (if any) is named as their PIC — and even before the director's own
      // directorate has been filled in, since BIS is not tied to one.
      conditions.push(`${alias}.category = 'BIS'`);

      if (ctx.directorateId) {
        conditions.push(
          `(${alias}.category = 'DIREKTORAT' AND ${alias}.directorate_id = ${params.bind(ctx.directorateId)})`,
        );
      }
    }

    if (
      hasRole(ctx, ROLES.KEPALA_DIVISI, ROLES.KEPALA_BAGIAN) &&
      ctx.divisionId
    ) {
      conditions.push(
        `(${alias}.category = 'DIVISI' AND ${alias}.division_id = ${params.bind(ctx.divisionId)})`,
      );
    }

    if (ctx.canViewBranchDocuments) {
      conditions.push(`${alias}.category = 'BRANCH'`);
    }

    if (ctx.canViewShareholderDocuments) {
      conditions.push(`${alias}.category = 'SHAREHOLDER'`);
    }

    if (conditions.length === 0) return '1 = 0';

    return `(${conditions.join(' OR ')})`;
  }

  /**
   * The reverse of `build`: a SQL boolean over a `users` row (`userAlias`)
   * that is true when that user can see the document row `docAlias`. Used to
   * pick notification recipients. Takes no bind parameters.
   */
  audienceSql(schema: string, docAlias = 'd', userAlias = 'u'): string {
    const hasAnyRole = (...codes: string[]) =>
      `EXISTS (
        SELECT 1 FROM ${schema}.user_roles ur
        JOIN ${schema}.roles r ON r.id = ur.roles_id
        WHERE ur.users_id = ${userAlias}.id
          AND r.code IN (${codes.map((code) => `'${code}'`).join(', ')})
      )`;

    return `(
      ${hasAnyRole(ROLES.SEKRETARIS)}
      OR (${hasAnyRole(ROLES.SUPER_USER)} AND ${docAlias}.category NOT IN ('BRANCH', 'SHAREHOLDER'))
      OR (${hasAnyRole(ROLES.DIREKTUR)} AND (
            ${docAlias}.category = 'BIS'
            OR (${docAlias}.category = 'DIREKTORAT' AND ${docAlias}.directorate_id = ${userAlias}.directorate_id)
          ))
      OR (${hasAnyRole(ROLES.KEPALA_DIVISI, ROLES.KEPALA_BAGIAN)}
          AND ${docAlias}.category = 'DIVISI' AND ${docAlias}.division_id = ${userAlias}.division_id)
      OR (${userAlias}.can_view_branch_documents AND ${docAlias}.category = 'BRANCH')
      OR (${userAlias}.can_view_shareholder_documents AND ${docAlias}.category = 'SHAREHOLDER')
    )`;
  }

  /**
   * True when the user is not limited to one unit, used only to shape UI
   * hints (super_user still misses the restricted categories, see `build`).
   */
  isUnscoped(ctx: UserContext): boolean {
    return hasRole(ctx, ROLES.SEKRETARIS, ROLES.SUPER_USER);
  }
}
