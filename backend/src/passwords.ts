import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';

const N = 2 ** 15, r = 8, p = 3, KEY_LENGTH = 32;

const scrypt = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(password.normalize('NFKC'), salt, KEY_LENGTH, { N, r, p, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await scrypt(password, salt)).toString('base64')}`;
}

// Compared against when an email has no account, so both cases take the same time.
const decoy = hashPassword(randomBytes(16).toString('hex'));

export async function checkPassword(password: string, stored: string | undefined) {
  const [, salt, key] = (stored ?? (await decoy)).split('$');
  const actual = await scrypt(password, Buffer.from(salt!, 'base64'));
  return timingSafeEqual(actual, Buffer.from(key!, 'base64')) && stored !== undefined;
}
