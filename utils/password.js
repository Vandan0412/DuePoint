/**
 * utils/password.js
 * Password hashing with Node's built-in crypto module (no bcrypt needed).
 * Stored format: "<salt hex>:<hash hex>"
 */
const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);
const KEY_LENGTH = 64;

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await scrypt(password, salt, KEY_LENGTH);
  return `${salt}:${derivedKey.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  const [salt, hashHex] = storedHash.split(':');
  if (!salt || !hashHex) return false;

  const storedKey = Buffer.from(hashHex, 'hex');
  const derivedKey = await scrypt(password, salt, KEY_LENGTH);

  // timingSafeEqual prevents attackers from guessing hashes by measuring response time
  return storedKey.length === derivedKey.length && crypto.timingSafeEqual(storedKey, derivedKey);
}

module.exports = { hashPassword, verifyPassword };
