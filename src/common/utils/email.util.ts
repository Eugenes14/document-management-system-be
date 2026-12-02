/**
 * The one form an email is stored and compared in.
 *
 * Email is the sign-in identifier, so `Budi@Bank.co.id` and `budi@bank.co.id`
 * must be the same account: every write stores this form, and every lookup
 * compares against it, which keeps the plain unique index on `email`
 * effectively case-insensitive.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
