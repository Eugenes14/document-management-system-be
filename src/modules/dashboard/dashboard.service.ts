import { Injectable } from '@nestjs/common';
import {
  ActivityLogService,
  type ActivityEntry,
} from '../../common/activity/activity-log.service';
import { ROLES } from '../../common/constants/role.constants';
import { PermissionsService } from '../permissions/permissions.service';
import { RolesService } from '../roles/roles.service';
import { UsersService } from '../users/users.service';
import { hasRole, type UserContext } from '../documents/user-context';
import {
  DashboardDocumentsService,
  EXPIRY_WINDOW_DAYS,
  type DashboardBreakdownItem,
  type DashboardDocumentItem,
  type DashboardScopeKey,
} from './dashboard-documents.service';

export interface DashboardStatistic {
  key: string;
  label: string;
  value: number;
  delta: number;
  hint: string;
}

/**
 * Two dashboards behind one endpoint, told apart by `variant`.
 *
 * `admin` is the workspace summary the super admin and the sekretaris have
 * always had — its shape is unchanged and `variant` is purely additive, so an
 * older client keeps working. `document` is what every other role gets: the
 * same statistics-and-activity skeleton, but counted over the documents they
 * can actually reach, plus the breakdowns and lists only that variant carries.
 */
export type DashboardVariant = 'admin' | 'document';

export interface DashboardDocumentSection {
  scopeKey: DashboardScopeKey;
  scopeLabel: string;
  unitName: string | null;
  isScoped: boolean;
  expiryWindowDays: number;
  byCategory: DashboardBreakdownItem[];
  byType: DashboardBreakdownItem[];
  recent: DashboardDocumentItem[];
  expiring: DashboardDocumentItem[];
}

export interface DashboardSummary {
  variant: DashboardVariant;
  statistics: DashboardStatistic[];
  activity: ActivityEntry[];
  /** Present on the `document` variant only. */
  documents?: DashboardDocumentSection;
}

const ACTIVITY_LIMIT = 6;

/** The roles that keep the workspace-administration dashboard. */
const ADMIN_DASHBOARD_ROLES = [ROLES.SUPER_ADMIN, ROLES.SEKRETARIS];

/**
 * Percentage change between two periods, rounded to one decimal.
 *
 * A previous period of zero has no meaningful percentage — reporting an
 * infinite or 100% jump from nothing would be a lie, so it reads as no change.
 */
function percentageChange(current: number, previous: number): number {
  if (previous === 0) return 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly usersService: UsersService,
    private readonly rolesService: RolesService,
    private readonly permissionsService: PermissionsService,
    private readonly activityLogService: ActivityLogService,
    private readonly documentsDashboard: DashboardDocumentsService,
  ) {}

  getSummary(ctx: UserContext): Promise<DashboardSummary> {
    return hasRole(ctx, ...ADMIN_DASHBOARD_ROLES)
      ? this.getAdminSummary()
      : this.getDocumentSummary(ctx);
  }

  private async getAdminSummary(): Promise<DashboardSummary> {
    const [allUsers, activeUsers, roles, permissions, activity] =
      await Promise.all([
        this.usersService.findAll({ page: 1, pageSize: 1 }),
        this.usersService.findAll({ page: 1, pageSize: 1, status: 'active' }),
        this.rolesService.findAll({ page: 1, pageSize: 1 }),
        this.permissionsService.findAll({ page: 1, pageSize: 1 }),
        this.activityLogService.findRecent(ACTIVITY_LIMIT),
      ]);

    const statistics: DashboardStatistic[] = [
      {
        key: 'users',
        label: 'Total users',
        value: allUsers.total,
        delta: 0,
        hint: 'All registered accounts',
      },
      {
        key: 'active',
        label: 'Active users',
        value: activeUsers.total,
        delta: 0,
        hint: 'Currently active accounts',
      },
      {
        key: 'roles',
        label: 'Roles',
        value: roles.total,
        delta: 0,
        hint: 'Configured roles',
      },
      {
        key: 'permissions',
        label: 'Permissions',
        value: permissions.total,
        delta: 0,
        hint: 'Available permission keys',
      },
    ];

    return { variant: 'admin', statistics, activity };
  }

  /**
   * The activity feed is narrowed to the caller's own actions here rather than
   * filtered in the UI: these roles hold no audit-trail permission, so showing
   * them what other people did to documents they cannot open would leak
   * exactly what the document scope exists to hide (R-21).
   */
  private async getDocumentSummary(
    ctx: UserContext,
  ): Promise<DashboardSummary> {
    const [data, activity] = await Promise.all([
      this.documentsDashboard.getData(ctx),
      this.activityLogService.findRecentByActor(ctx.id, ACTIVITY_LIMIT),
    ]);

    const { counters } = data;

    const statistics: DashboardStatistic[] = [
      {
        key: 'documents',
        label: 'Total documents',
        value: counters.total,
        delta: percentageChange(
          counters.createdLast30Days,
          counters.createdPrevious30Days,
        ),
        hint: `${data.scopeLabel} - compared with the previous 30 days`,
      },
      {
        key: 'active',
        label: 'Active documents',
        value: counters.aktif,
        delta: 0,
        hint: 'Still in force today',
      },
      {
        key: 'expiring',
        label: 'Expiring soon',
        value: counters.expiringSoon,
        delta: 0,
        hint: `Ends within the next ${EXPIRY_WINDOW_DAYS} days`,
      },
      {
        key: 'expired',
        label: 'Expired documents',
        value: counters.berakhir,
        delta: 0,
        hint: 'Past their end date',
      },
    ];

    return {
      variant: 'document',
      statistics,
      activity,
      documents: {
        scopeKey: data.scopeKey,
        scopeLabel: data.scopeLabel,
        unitName: data.unitName,
        isScoped: data.isScoped,
        expiryWindowDays: EXPIRY_WINDOW_DAYS,
        byCategory: data.byCategory,
        byType: data.byType,
        recent: data.recentDocuments,
        expiring: data.expiringDocuments,
      },
    };
  }
}
