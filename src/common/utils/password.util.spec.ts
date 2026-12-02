import {
  generateRandomPassword,
  hashPassword,
  verifyPassword,
} from './password.util';

describe('password.util', () => {
  it('hashes a password and verifies the same plaintext against it', async () => {
    const hash = await hashPassword('correct horse battery staple');

    expect(hash).not.toEqual('correct horse battery staple');
    await expect(
      verifyPassword(hash, 'correct horse battery staple'),
    ).resolves.toBe(true);
  });

  it('rejects the wrong plaintext', async () => {
    const hash = await hashPassword('correct horse battery staple');

    await expect(verifyPassword(hash, 'wrong password')).resolves.toBe(false);
  });

  it('generates a different random password on each call', () => {
    expect(generateRandomPassword()).not.toEqual(generateRandomPassword());
  });
});
