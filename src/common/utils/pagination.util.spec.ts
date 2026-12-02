import { normalizePagination, resolveSort } from './pagination.util';

describe('normalizePagination', () => {
  it('applies defaults when nothing is provided', () => {
    expect(normalizePagination({})).toEqual({ page: 1, pageSize: 10 });
  });

  it('clamps page below 1 up to 1', () => {
    expect(normalizePagination({ page: -5, pageSize: 10 })).toEqual({
      page: 1,
      pageSize: 10,
    });
  });

  it('clamps pageSize above the maximum down to 100', () => {
    expect(normalizePagination({ page: 1, pageSize: 999 })).toEqual({
      page: 1,
      pageSize: 100,
    });
  });

  it('clamps pageSize below 1 up to 1', () => {
    expect(normalizePagination({ page: 1, pageSize: 0 })).toEqual({
      page: 1,
      pageSize: 1,
    });
  });
});

describe('resolveSort', () => {
  const allowed = ['name', 'createdAt'] as const;

  it('falls back to the default column when sortBy is not allow-listed', () => {
    expect(resolveSort('password', 'ASC', allowed, 'createdAt')).toEqual({
      column: 'createdAt',
      order: 'ASC',
    });
  });

  it('accepts an allow-listed column', () => {
    expect(resolveSort('name', 'desc', allowed, 'createdAt')).toEqual({
      column: 'name',
      order: 'DESC',
    });
  });

  it('defaults to ASC when sortOrder is missing or invalid', () => {
    expect(resolveSort('name', undefined, allowed, 'createdAt').order).toBe(
      'ASC',
    );
    expect(resolveSort('name', 'sideways', allowed, 'createdAt').order).toBe(
      'ASC',
    );
  });
});
