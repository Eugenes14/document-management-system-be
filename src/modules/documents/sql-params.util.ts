/**
 * Collects bind values while a SQL string is assembled, handing back the
 * `$n` placeholder for each one.
 *
 * The document list query is built from a dozen optional fragments, and every
 * value in it — search terms, ids, dates, paging — goes through here. Nothing
 * user-supplied is ever concatenated into the SQL text (R-91).
 */
export class SqlParams {
  private readonly values: unknown[] = [];

  bind(value: unknown): string {
    this.values.push(value);
    return `$${this.values.length}`;
  }

  get all(): unknown[] {
    return this.values;
  }
}

/**
 * Escapes a user's search term for use inside an ILIKE pattern (R-90).
 * Without this, searching for `50%` matches every row and `PKS_01` matches
 * `PKS-01` — the wildcards belong to the pattern we build, not to the user.
 */
export function toLikePattern(term: string): string {
  const escaped = term
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_');

  return `%${escaped}%`;
}
