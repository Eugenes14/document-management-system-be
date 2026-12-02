import type { ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import {
  paginateQueryBuilder,
  resolveSort,
  type Paginated,
} from '../common/utils/pagination.util';

export interface SearchablePaginationOptions {
  page?: number;
  pageSize?: number;
  search?: string;
  searchColumns?: string[];
  sortBy?: string;
  sortOrder?: string;
  sortableColumns: readonly string[];
  defaultSortColumn: string;
  alias: string;
}

/**
 * Shared search + sort + paginate helper so each module's `findAll` is a
 * `WHERE` clause and a call here, not a hand-rolled query builder. Deliberately
 * a function over a repository subclass — TypeORM's `Repository` already
 * covers everything else, so a wrapper class would only forward calls.
 */
export function applySearchAndSort<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  options: SearchablePaginationOptions,
): SelectQueryBuilder<T> {
  const {
    alias,
    search,
    searchColumns,
    sortBy,
    sortOrder,
    sortableColumns,
    defaultSortColumn,
  } = options;

  if (search && searchColumns?.length) {
    qb.andWhere(
      `(${searchColumns.map((column, index) => `${alias}.${column} ILIKE :search${index}`).join(' OR ')})`,
      Object.fromEntries(
        searchColumns.map((_, index) => [`search${index}`, `%${search}%`]),
      ),
    );
  }

  const { column, order } = resolveSort(
    sortBy,
    sortOrder,
    sortableColumns,
    defaultSortColumn,
  );
  qb.orderBy(`${alias}.${column}`, order);

  return qb;
}

export async function paginate<T extends ObjectLiteral>(
  repository: Repository<T>,
  options: SearchablePaginationOptions,
  configure?: (qb: SelectQueryBuilder<T>) => SelectQueryBuilder<T>,
): Promise<Paginated<T>> {
  let qb = repository.createQueryBuilder(options.alias);
  if (configure) qb = configure(qb);
  qb = applySearchAndSort(qb, options);
  return paginateQueryBuilder(qb, options);
}
