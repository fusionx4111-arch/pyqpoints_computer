CREATE DATABASE IF NOT EXISTS fusionx_auth
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE fusionx_auth;

CREATE TABLE IF NOT EXISTS auth_users (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NULL,
  email VARCHAR(254) NULL,
  phone VARCHAR(16) NULL,
  avatar VARCHAR(2048) NULL,
  auth_method VARCHAR(16) NOT NULL,
  is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_login_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_auth_users_email (email),
  UNIQUE KEY uq_auth_users_phone (phone)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS auth_otps (
  id CHAR(36) NOT NULL PRIMARY KEY,
  identifier VARCHAR(254) NOT NULL,
  otp_type VARCHAR(8) NOT NULL,
  hashed_otp CHAR(64) NOT NULL,
  salt CHAR(32) NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  max_attempts TINYINT UNSIGNED NOT NULL DEFAULT 5,
  expires_at BIGINT UNSIGNED NOT NULL,
  created_at BIGINT UNSIGNED NOT NULL,
  last_sent_at BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_auth_otps_identifier (identifier),
  KEY ix_auth_otps_expiry (expires_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  identifier VARCHAR(254) NOT NULL PRIMARY KEY,
  request_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
  reset_at BIGINT UNSIGNED NOT NULL,
  KEY ix_auth_rate_limits_reset (reset_at)
) ENGINE=InnoDB;
