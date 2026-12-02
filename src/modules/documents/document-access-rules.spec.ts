import { PERMISSIONS } from '../../common/constants/permission.constants';
import { ROLES } from '../../common/constants/role.constants';
import { DocumentScopeService } from './document-scope.service';
import { DocumentPolicy } from './document.policy';
import { SqlParams } from './sql-params.util';
import type { UserContext } from './user-context';

const KEPATUHAN = '11111111-1111-1111-1111-111111111111';
const DIV_A = '22222222-2222-2222-2222-222222222222';

function user(overrides: Partial<UserContext>): UserContext {
  return {
    id: 'u1',
    email: 'u1@bis.co.id',
    username: 'u1',
    displayName: 'User One',
    roleCodes: [],
    permissionKeys: [],
    directorateId: null,
    divisionId: null,
    ...overrides,
  };
}

const READ_ONLY = [
  PERMISSIONS.DOCUMENT_READ,
  PERMISSIONS.DOCUMENT_DOWNLOAD,
  PERMISSIONS.DOCUMENT_PREVIEW,
  PERMISSIONS.DOCUMENT_PRINT,
  PERMISSIONS.DOCUMENT_VERSION_READ,
];

describe('DocumentScopeService (spec section 5.3)', () => {
  const scope = new DocumentScopeService();

  function build(ctx: UserContext) {
    const params = new SqlParams();
    return { sql: scope.build(ctx, params), params: params.all };
  }

  it('leaves the secretary unscoped', () => {
    expect(build(user({ roleCodes: [ROLES.SEKRETARIS] })).sql).toBe('TRUE');
  });

  it('shows super_user everything except the restricted categories', () => {
    expect(build(user({ roleCodes: [ROLES.SUPER_USER] })).sql).toBe(
      "(d.category NOT IN ('BRANCH', 'SHAREHOLDER'))",
    );
  });

  it('opens BRANCH and SHAREHOLDER documents to any account holding the flag', () => {
    const branchOnly = build(
      user({ roleCodes: [ROLES.KEPALA_DIVISI], canViewBranchDocuments: true }),
    ).sql;
    expect(branchOnly).toBe("(d.category = 'BRANCH')");

    const both = build(
      user({
        roleCodes: [ROLES.SUPER_USER],
        canViewBranchDocuments: true,
        canViewShareholderDocuments: true,
      }),
    ).sql;
    expect(both).toContain("d.category = 'BRANCH'");
    expect(both).toContain("d.category = 'SHAREHOLDER'");
  });

  it('keeps restricted categories hidden from accounts without the flag', () => {
    for (const role of [
      ROLES.DIREKTUR,
      ROLES.KEPALA_DIVISI,
      ROLES.SUPER_USER,
    ]) {
      const { sql } = build(
        user({
          roleCodes: [role],
          directorateId: KEPATUHAN,
          divisionId: DIV_A,
        }),
      );
      expect(sql).not.toContain("= 'BRANCH'");
      expect(sql).not.toContain("= 'SHAREHOLDER'");
    }
  });

  it('limits a director to BIS plus DIREKTORAT documents of their own directorate', () => {
    const { sql, params } = build(
      user({ roleCodes: [ROLES.DIREKTUR], directorateId: KEPATUHAN }),
    );

    expect(sql).toContain("d.category = 'BIS'");
    expect(sql).toContain("d.category = 'DIREKTORAT'");
    expect(sql).toContain('d.directorate_id = $1');
    expect(sql).not.toContain('DIVISI');
    expect(sql).not.toContain('BRANCH');
    expect(params).toEqual([KEPATUHAN]);
  });

  it('shows BIS to a director even before their directorate is set', () => {
    const { sql, params } = build(user({ roleCodes: [ROLES.DIREKTUR] }));

    expect(sql).toBe("(d.category = 'BIS')");
    expect(params).toEqual([]);
  });

  it('never shows BIS or BRANCH documents to division and department heads', () => {
    for (const role of [ROLES.KEPALA_DIVISI, ROLES.KEPALA_BAGIAN]) {
      const { sql } = build(user({ roleCodes: [role], divisionId: DIV_A }));

      expect(sql).not.toContain('BIS');
      expect(sql).not.toContain('BRANCH');
    }
  });

  it('limits division and department heads to DIVISI documents of their division', () => {
    for (const role of [ROLES.KEPALA_DIVISI, ROLES.KEPALA_BAGIAN]) {
      const { sql, params } = build(
        user({
          roleCodes: [role],
          divisionId: DIV_A,
          directorateId: KEPATUHAN,
        }),
      );

      expect(sql).toContain("d.category = 'DIVISI'");
      expect(sql).toContain('d.division_id = $1');
      expect(sql).not.toContain('DIREKTORAT');
      expect(params).toEqual([DIV_A]);
    }
  });

  // R-20: a broken account must see nothing, never everything.
  it('denies by default when the unit is missing', () => {
    expect(build(user({ roleCodes: [ROLES.KEPALA_DIVISI] })).sql).toBe('1 = 0');
    expect(build(user({ roleCodes: [ROLES.SUPER_ADMIN] })).sql).toBe('1 = 0');
    expect(build(user({ roleCodes: [] })).sql).toBe('1 = 0');
  });

  it('unions the scope of every role a user holds (R-02)', () => {
    const { sql } = build(
      user({
        roleCodes: [ROLES.DIREKTUR, ROLES.KEPALA_DIVISI],
        directorateId: KEPATUHAN,
        divisionId: DIV_A,
      }),
    );

    expect(sql).toMatch(/DIREKTORAT.*OR.*DIVISI/s);
  });
});

describe('DocumentPolicy (spec section 5.4)', () => {
  const policy = new DocumentPolicy();

  it('lets the secretary do every write', () => {
    const secretary = user({
      roleCodes: [ROLES.SEKRETARIS],
      permissionKeys: Object.values(PERMISSIONS),
    });

    expect(policy.canCreate(secretary)).toBe(true);
    expect(policy.canUpdate(secretary)).toBe(true);
    expect(policy.canDelete(secretary)).toBe(true);
    expect(policy.canUploadVersion(secretary)).toBe(true);
    expect(policy.canReplaceVersion(secretary)).toBe(true);
    expect(policy.canRetryExtraction(secretary)).toBe(true);
  });

  it('refuses writes for every other role', () => {
    for (const role of [
      ROLES.SUPER_USER,
      ROLES.DIREKTUR,
      ROLES.KEPALA_DIVISI,
      ROLES.KEPALA_BAGIAN,
    ]) {
      const reader = user({ roleCodes: [role], permissionKeys: READ_ONLY });

      expect(policy.canCreate(reader)).toBe(false);
      expect(policy.canUpdate(reader)).toBe(false);
      expect(policy.canDelete(reader)).toBe(false);
      expect(policy.canUploadVersion(reader)).toBe(false);
      expect(policy.canReplaceVersion(reader)).toBe(false);
    }
  });

  // One door (R-11): a permission granted by mistake must not open a second one.
  it('keeps writes closed even if another role is granted the permission', () => {
    const director = user({
      roleCodes: [ROLES.DIREKTUR],
      permissionKeys: [
        PERMISSIONS.DOCUMENT_CREATE,
        PERMISSIONS.DOCUMENT_UPDATE,
      ],
    });

    expect(policy.canCreate(director)).toBe(false);
    expect(policy.canUpdate(director)).toBe(false);
  });

  it('only offers preview for previewable files', () => {
    const reader = user({
      roleCodes: [ROLES.KEPALA_BAGIAN],
      permissionKeys: READ_ONLY,
    });

    expect(policy.buildActions(reader, true).canPreview).toBe(true);
    expect(policy.buildActions(reader, false).canPreview).toBe(false);
    expect(policy.buildActions(reader, true).canEdit).toBe(false);
  });
});
