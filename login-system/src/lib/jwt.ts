import { SignJWT, jwtVerify } from 'jose';
import { User } from './types';

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || new TextEncoder().encode(secret).length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 bytes.');
  }
  return new TextEncoder().encode(secret);
}

/**
 * Sign a JWT for an authenticated user session (Edge + Node compatible).
 */
export async function signSessionToken(user: User): Promise<string> {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    phone: user.phone,
    name: user.name,
    avatar: user.avatar,
    authMethod: user.authMethod,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getJwtSecret());
}

/**
 * Verify a JWT session token (Edge + Node compatible).
 */
export async function verifySessionToken(
  token: string
): Promise<Record<string, unknown> | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), { algorithms: ['HS256'] });
    return payload as Record<string, unknown>;
  } catch {
    return null;
  }
}
