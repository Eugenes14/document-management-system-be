import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';

function makeContext(permissions: string[] | undefined): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user: permissions ? { permissions } : undefined }),
    }),
  } as unknown as ExecutionContext;
}

describe('PermissionsGuard', () => {
  it('allows the request when neither decorator is present', () => {
    const reflector = {
      getAllAndOverride: () => undefined,
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);

    expect(guard.canActivate(makeContext(['users.view']))).toBe(true);
  });

  it('requires every permission for @RequirePermissions (all-of)', () => {
    let call = 0;
    const reflector = {
      getAllAndOverride: () =>
        call++ === 0 ? ['users.view', 'users.update'] : undefined,
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);

    expect(() => guard.canActivate(makeContext(['users.view']))).toThrow(
      ForbiddenException,
    );
  });

  it('passes @RequirePermissions when every key is granted', () => {
    let call = 0;
    const reflector = {
      getAllAndOverride: () =>
        call++ === 0 ? ['users.view', 'users.update'] : undefined,
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);

    expect(
      guard.canActivate(
        makeContext(['users.view', 'users.update', 'roles.view']),
      ),
    ).toBe(true);
  });

  it('requires at least one permission for @AnyPermission (any-of)', () => {
    let call = 0;
    const reflector = {
      getAllAndOverride: () =>
        call++ === 1 ? ['roles.view', 'permissions.view'] : undefined,
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);

    expect(guard.canActivate(makeContext(['permissions.view']))).toBe(true);
  });
});
