import crypto from 'crypto';
export { signSessionToken, verifySessionToken } from './jwt';

// OTP Pepper for HMAC hashing
function getOtpPepper(): string {
  const pepper = process.env.OTP_PEPPER;
  if (!pepper || pepper.length < 32) {
    throw new Error('OTP_PEPPER must be configured with at least 32 characters.');
  }
  return pepper;
}

/**
 * Generate a cryptographically secure 6-digit OTP
 */
export function generateOtp(): string {
  // Generates 100000 to 999999
  const num = crypto.randomInt(100000, 1000000);
  return num.toString();
}

/**
 * Generate a random salt for hashing
 */
export function generateSalt(): string {
  return crypto.randomBytes(16).toString('hex');
}

/**
 * Hash an OTP using SHA-256 with identifier, salt, and pepper.
 * NEVER store OTPs in plaintext.
 */
export function hashOtp(identifier: string, otp: string, salt: string): string {
  return crypto
    .createHmac('sha256', getOtpPepper())
    .update(`${identifier.trim().toLowerCase()}:${salt}:${otp.trim()}`)
    .digest('hex');
}

/**
 * Verify an input OTP against stored hash using timing-safe equal comparison.
 */
export function verifyOtpHash(
  identifier: string,
  inputOtp: string,
  salt: string,
  storedHash: string
): boolean {
  try {
    const computedHash = hashOtp(identifier, inputOtp, salt);
    const storedBuf = Buffer.from(storedHash, 'hex');
    const compBuf = Buffer.from(computedHash, 'hex');
    if (storedBuf.length !== compBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(storedBuf, compBuf);
  } catch {
    return false;
  }
}
