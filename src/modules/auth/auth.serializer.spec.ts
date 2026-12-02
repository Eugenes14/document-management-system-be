import type { Permission } from '../permissions/entities/permission.entity';
import type { Role } from '../roles/entities/role.entity';
import type { User } from '../users/entities/user.entity';
import { serializeAuthResponse } from './auth.serializer';

function makePermission(key: string): Permission {
  return { key } as unknown as Permission;
}

function makeRole(overrides: Partial<Role> = {}): Role {
  return {
    id: 'role-1',
    name: 'Manager',
    code: 'manager',
    description: '',
    status: 'active',
    isSystem: false,
    permissions: [
      makePermission('users.view'),
      makePermission('dashboard.view'),
    ],
    users: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeUser(roles: Role[]): User {
  return {
    id: 'user-1',
    username: 'amara',
    displayName: 'Amara Okafor',
    email: 'amara@example.com',
    passwordHash: 'hashed',
    status: 'active',
    roles,
    canViewBranchDocuments: false,
    canViewShareholderDocuments: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

describe('serializeAuthResponse', () => {
  it('emits role as a single object when AUTH_MULTI_ROLE is false', () => {
    const role = makeRole();
    const result = serializeAuthResponse(makeUser([role]), 'token123', false);

    expect(Array.isArray(result.role)).toBe(false);
    expect(result.role).toMatchObject({
      code: 'manager',
      permissions: ['users.view', 'dashboard.view'],
    });
    expect(result.user).toMatchObject({ id: 'user-1', username: 'amara' });
    expect(result.token).toBe('token123');
  });

  it('emits role as an array when AUTH_MULTI_ROLE is true', () => {
    const roles = [
      makeRole({ code: 'manager' }),
      makeRole({ id: 'role-2', code: 'viewer', permissions: [] }),
    ];
    const result = serializeAuthResponse(makeUser(roles), 'token123', true);

    expect(Array.isArray(result.role)).toBe(true);
    expect((result.role as unknown[]).length).toBe(2);
  });

  it('carries the full permissions array on every role object', () => {
    const role = makeRole({
      permissions: [makePermission('a.view'), makePermission('a.create')],
    });
    const result = serializeAuthResponse(makeUser([role]), 'token', false);

    expect(result.role).toMatchObject({ permissions: ['a.view', 'a.create'] });
  });
});
