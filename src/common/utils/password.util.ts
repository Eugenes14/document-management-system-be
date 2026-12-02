import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';

/** Hashes a plaintext password with argon2id. */
export function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, { type: argon2.argon2id });
}

/** Verifies a plaintext password against an argon2 hash. */
export function verifyPassword(hash: string, plain: string): Promise<boolean> {
  return argon2.verify(hash, plain);
}

/** A random temporary password for accounts created without one (e.g. via the API directly). */
export function generateRandomPassword(): string {
  return randomBytes(12).toString('base64url');
}
