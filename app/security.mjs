import { randomBytes, scryptSync, timingSafeEqual, createHash, randomUUID } from 'node:crypto';

export function hashPassword(password) {
  const salt = randomBytes(16),
    derived = scryptSync(String(password), salt, 64);
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}
export function verifyPassword(password, stored = '') {
  const [kind, saltHex, hashHex] = String(stored).split('$');
  if (kind !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(String(password), Buffer.from(saltHex, 'hex'), expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
export function newToken() {
  return randomBytes(32).toString('base64url');
}
export function tokenHash(token) {
  return createHash('sha256').update(String(token)).digest('hex');
}
export function newId(prefix = 'id') {
  return `${prefix}_${randomUUID()}`;
}
