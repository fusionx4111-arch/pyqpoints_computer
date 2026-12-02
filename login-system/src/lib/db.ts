import { randomUUID } from 'crypto';
import mysql, { Pool, RowDataPacket } from 'mysql2/promise';
import { User, AuthMethod } from './types';
import { generateSalt, hashOtp, verifyOtpHash } from './crypto';

interface UserRow extends RowDataPacket {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  avatar: string | null;
  auth_method: AuthMethod;
  is_email_verified: number;
  is_phone_verified: number;
  created_at: Date;
  last_login_at: Date;
}

interface OtpRow extends RowDataPacket {
  id: string;
  identifier: string;
  otp_type: 'phone' | 'email';
  hashed_otp: string;
  salt: string;
  attempts: number;
  max_attempts: number;
  expires_at: number;
  last_sent_at: number;
}

interface RateLimitRow extends RowDataPacket {
  request_count: number;
  reset_at: number;
}

const globalForMysql = globalThis as typeof globalThis & { authMysqlPool?: Pool };

function getPool(): Pool {
  if (globalForMysql.authMysqlPool) return globalForMysql.authMysqlPool;

  const { MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE } = process.env;
  if (!MYSQL_USER || !MYSQL_PASSWORD || !MYSQL_DATABASE) {
    throw new Error('MYSQL_USER, MYSQL_PASSWORD, and MYSQL_DATABASE must be configured.');
  }

  const port = Number(MYSQL_PORT || '3306');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('MYSQL_PORT must be a valid TCP port.');
  }

  globalForMysql.authMysqlPool = mysql.createPool({
    host: MYSQL_HOST || '127.0.0.1',
    port,
    user: MYSQL_USER,
    password: MYSQL_PASSWORD,
    database: MYSQL_DATABASE,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4',
    timezone: 'Z',
    ssl: process.env.NODE_ENV === 'production' || process.env.MYSQL_SSL === 'true'
      ? {
          rejectUnauthorized: true,
          ...(process.env.MYSQL_SSL_CA ? { ca: process.env.MYSQL_SSL_CA } : {}),
        }
      : undefined,
  });
  return globalForMysql.authMysqlPool;
}

function normalizeIdentifier(identifier: string): string {
  return identifier.trim().toLowerCase();
}

function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name || undefined,
    email: row.email || undefined,
    phone: row.phone || undefined,
    avatar: row.avatar || undefined,
    authMethod: row.auth_method,
    isEmailVerified: Boolean(row.is_email_verified),
    isPhoneVerified: Boolean(row.is_phone_verified),
    createdAt: new Date(row.created_at).toISOString(),
    lastLoginAt: new Date(row.last_login_at).toISOString(),
  };
}

export async function purgeExpiredRecords(): Promise<void> {
  const now = Date.now();
  await Promise.all([
    getPool().execute('DELETE FROM auth_otps WHERE expires_at <= ?', [now]),
    getPool().execute('DELETE FROM auth_rate_limits WHERE reset_at <= ?', [now]),
  ]);
}

/**
 * Persist the hashed OTP and reserve a rate-limit slot in one transaction so
 * concurrent requests cannot bypass the per-identifier cooldown.
 */
export async function issueOtp(
  identifier: string,
  plainOtp: string,
  type: 'phone' | 'email'
): Promise<{ allowed: true; expiresAt: number } | { allowed: false; retryAfter: number; error: string }> {
  const cleanId = normalizeIdentifier(identifier);
  const now = Date.now();
  const expiresAt = now + 5 * 60 * 1000;
  const connection = await getPool().getConnection();

  try {
    await connection.beginTransaction();

    await connection.execute(
      `INSERT INTO auth_rate_limits (identifier, request_count, reset_at)
       VALUES (?, 0, ?)
       ON DUPLICATE KEY UPDATE identifier = VALUES(identifier)`,
      [cleanId, now + 10 * 60 * 1000]
    );
    const [rateRows] = await connection.execute<RateLimitRow[]>(
      'SELECT request_count, reset_at FROM auth_rate_limits WHERE identifier = ? FOR UPDATE',
      [cleanId]
    );
    const rateLimit = rateRows[0];
    if (rateLimit.reset_at <= now) {
      await connection.execute(
        'UPDATE auth_rate_limits SET request_count = 0, reset_at = ? WHERE identifier = ?',
        [now + 10 * 60 * 1000, cleanId]
      );
      rateLimit.request_count = 0;
    }

    const [otpRows] = await connection.execute<Pick<OtpRow, 'last_sent_at' | 'expires_at'>[] & RowDataPacket[]>(
      'SELECT last_sent_at, expires_at FROM auth_otps WHERE identifier = ? FOR UPDATE',
      [cleanId]
    );
    const previousOtp = otpRows[0];
    if (previousOtp && previousOtp.expires_at > now && now - previousOtp.last_sent_at < 30 * 1000) {
      const retryAfter = Math.ceil((30 * 1000 - (now - previousOtp.last_sent_at)) / 1000);
      await connection.rollback();
      return {
        allowed: false,
        retryAfter,
        error: `Please wait ${retryAfter}s before requesting a new OTP.`,
      };
    }

    if (rateLimit.request_count >= 5) {
      const retryAfter = Math.max(1, Math.ceil((rateLimit.reset_at - now) / 1000));
      await connection.rollback();
      return {
        allowed: false,
        retryAfter,
        error: `Too many OTP requests. Please wait ${Math.ceil(retryAfter / 60)} minutes.`,
      };
    }

    const salt = generateSalt();
    const id = randomUUID();
    await connection.execute(
      'UPDATE auth_rate_limits SET request_count = request_count + 1 WHERE identifier = ?',
      [cleanId]
    );
    await connection.execute(
      `INSERT INTO auth_otps
         (id, identifier, otp_type, hashed_otp, salt, attempts, max_attempts, expires_at, created_at, last_sent_at)
       VALUES (?, ?, ?, ?, ?, 0, 5, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         id = VALUES(id), otp_type = VALUES(otp_type), hashed_otp = VALUES(hashed_otp),
         salt = VALUES(salt), attempts = 0, max_attempts = 5, expires_at = VALUES(expires_at),
         created_at = VALUES(created_at), last_sent_at = VALUES(last_sent_at)`,
      [id, cleanId, type, hashOtp(cleanId, plainOtp, salt), salt, expiresAt, now, now]
    );
    await connection.commit();
    return { allowed: true, expiresAt };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function verifyOtp(
  identifier: string,
  inputOtp: string,
  type: 'phone' | 'email'
): Promise<{ success: boolean; error?: string; remainingAttempts?: number }> {
  const cleanId = normalizeIdentifier(identifier);
  const now = Date.now();
  const connection = await getPool().getConnection();

  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<OtpRow[]>(
      'SELECT * FROM auth_otps WHERE identifier = ? FOR UPDATE',
      [cleanId]
    );
    const record = rows[0];

    if (!record || record.otp_type !== type) {
      await connection.rollback();
      return { success: false, error: 'No active OTP found. Please request a new code.' };
    }

    if (record.expires_at <= now) {
      await connection.execute('DELETE FROM auth_otps WHERE id = ?', [record.id]);
      await connection.commit();
      return { success: false, error: 'OTP has expired. Please request a new code.' };
    }

    if (record.attempts >= record.max_attempts) {
      await connection.execute('DELETE FROM auth_otps WHERE id = ?', [record.id]);
      await connection.commit();
      return {
        success: false,
        error: 'Maximum verification attempts exceeded. For your security, this OTP has been invalidated.',
      };
    }

    const attempts = record.attempts + 1;
    const isValid = verifyOtpHash(cleanId, inputOtp, record.salt, record.hashed_otp);
    if (!isValid) {
      if (attempts >= record.max_attempts) {
        await connection.execute('DELETE FROM auth_otps WHERE id = ?', [record.id]);
        await connection.commit();
        return {
          success: false,
          error: 'Too many incorrect attempts. This OTP has been invalidated. Please request a new one.',
          remainingAttempts: 0,
        };
      }

      await connection.execute('UPDATE auth_otps SET attempts = ? WHERE id = ?', [attempts, record.id]);
      await connection.commit();
      const remainingAttempts = record.max_attempts - attempts;
      return {
        success: false,
        error: `Incorrect OTP. You have ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`,
        remainingAttempts,
      };
    }

    await connection.execute('DELETE FROM auth_otps WHERE id = ?', [record.id]);
    await connection.commit();
    return { success: true };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

interface FindOrCreateUserInput {
  email?: string;
  phone?: string;
  name?: string;
  avatar?: string;
  authMethod: AuthMethod;
}

async function findOrCreateUserOnce({
  email,
  phone,
  name,
  avatar,
  authMethod,
}: FindOrCreateUserInput): Promise<User> {
  const cleanEmail = email ? normalizeIdentifier(email) : undefined;
  const cleanPhone = phone?.trim();
  if (!cleanEmail && !cleanPhone) {
    throw new Error('A verified email address or phone number is required.');
  }

  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const conditions: string[] = [];
    const values: string[] = [];
    if (cleanEmail) {
      conditions.push('email = ?');
      values.push(cleanEmail);
    }
    if (cleanPhone) {
      conditions.push('phone = ?');
      values.push(cleanPhone);
    }

    const [rows] = await connection.execute<UserRow[]>(
      `SELECT * FROM auth_users WHERE ${conditions.join(' OR ')} LIMIT 2 FOR UPDATE`,
      values
    );
    if (rows.length > 1) {
      throw new Error('The email and phone number belong to different accounts.');
    }

    let user: User;
    if (rows[0]) {
      const existing = toUser(rows[0]);
      const updatedName = name && (!existing.name || existing.name.startsWith('User '))
        ? name
        : existing.name;
      const updatedAvatar = avatar && !existing.avatar ? avatar : existing.avatar;
      const updatedEmail = cleanEmail || existing.email;
      const updatedPhone = cleanPhone || existing.phone;

      await connection.execute(
        `UPDATE auth_users SET name = ?, avatar = ?, email = ?, phone = ?,
           is_email_verified = ?, is_phone_verified = ?, auth_method = ?, last_login_at = UTC_TIMESTAMP(3)
         WHERE id = ?`,
        [
          updatedName || null,
          updatedAvatar || null,
          updatedEmail || null,
          updatedPhone || null,
          Number(Boolean(updatedEmail)),
          Number(Boolean(updatedPhone)),
          authMethod,
          existing.id,
        ]
      );
      user = {
        ...existing,
        name: updatedName,
        avatar: updatedAvatar,
        email: updatedEmail,
        phone: updatedPhone,
        isEmailVerified: Boolean(updatedEmail),
        isPhoneVerified: Boolean(updatedPhone),
        authMethod,
        lastLoginAt: new Date().toISOString(),
      };
    } else {
      const id = randomUUID();
      const now = new Date().toISOString();
      const newUser: User = {
        id,
        name: name || (cleanEmail ? cleanEmail.split('@')[0] : `User ${cleanPhone?.slice(-4) || 'New'}`),
        email: cleanEmail,
        phone: cleanPhone,
        avatar,
        authMethod,
        isEmailVerified: Boolean(cleanEmail),
        isPhoneVerified: Boolean(cleanPhone),
        createdAt: now,
        lastLoginAt: now,
      };
      await connection.execute(
        `INSERT INTO auth_users
           (id, name, email, phone, avatar, auth_method, is_email_verified, is_phone_verified, created_at, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
        [
          newUser.id,
          newUser.name || null,
          newUser.email || null,
          newUser.phone || null,
          newUser.avatar || null,
          newUser.authMethod,
          Number(newUser.isEmailVerified),
          Number(newUser.isPhoneVerified),
        ]
      );
      user = newUser;
    }

    await connection.commit();
    return user;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function findOrCreateUser(input: FindOrCreateUserInput): Promise<User> {
  try {
    return await findOrCreateUserOnce(input);
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? error.code
        : undefined;
    if (code === 'ER_DUP_ENTRY' || code === 'ER_LOCK_DEADLOCK') {
      return findOrCreateUserOnce(input);
    }
    throw error;
  }
}

export async function getUserById(id: string): Promise<User | undefined> {
  const [rows] = await getPool().execute<UserRow[]>('SELECT * FROM auth_users WHERE id = ? LIMIT 1', [id]);
  return rows[0] ? toUser(rows[0]) : undefined;
}
