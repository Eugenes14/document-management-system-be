import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
} from '../constants/app.constants';

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface RawPaginationInput {
  page?: number;
  pageSize?: number;
}

/** Clamps page/pageSize to safe bounds regardless of what the query DTO already coerced. */
export function normalizePagination(input: RawPaginationInput): {
  page: number;
  pageSize: number;
} {
  const page = Math.max(input.page ?? DEFAULT_PAGE, 1);
  const pageSize = Math.min(
    Math.max(input.pageSize ?? DEFAULT_PAGE_SIZE, 1),
    MAX_PAGE_SIZE,
  );
  return { page, pageSize };
}

/** Applies skip/take to a query builder and returns the §8.1 paginated shape. Runs data + count concurrently. */
export async function paginateQueryBuilder<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  input: RawPaginationInput,
): Promise<Paginated<T>> {
  const { page, pageSize } = normalizePagination(input);

  const [items, total] = await qb
    .skip((page - 1) * pageSize)
    .take(pageSize)
    .getManyAndCount();

  return { items, page, pageSize, total };
}

/**
 * Validates a caller-supplied `sortBy` against an allow-list of real column
 * names before it reaches the query builder — sorting is the one place a
 * client string flows into a query without further validation.
 */
export function resolveSort(
  sortBy: string | undefined,
  sortOrder: string | undefined,
  allowedColumns: readonly string[],
  fallback: string,
): { column: string; order: 'ASC' | 'DESC' } {
  const column = sortBy && allowedColumns.includes(sortBy) ? sortBy : fallback;
  const order = sortOrder?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
  return { column, order };
}
