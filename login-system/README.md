# FusionX Computer Science login

The Next.js app serves the login page at `/` and the existing practice website
from `public/cs/`. The middleware protects every page and file below `/cs/`;
unauthenticated visitors are sent to the login page and returned to their
requested `/cs/` URL after signing in.

Authentication supports email OTP, phone OTP, and optional Google OAuth.
Accounts, hashed one-time codes, and rate-limit counters are stored in MySQL.
Session tokens are signed JWTs held only in HTTP-only, SameSite cookies.

## Set up MySQL

1. Create a dedicated MySQL database user and copy `.env.example` to `.env.local`.
   Set `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, and
   `MYSQL_DATABASE`. Use a unique password for the database account.
2. As a database administrator, apply the schema:

   ```sh
   mysql -u root -p < database/schema.sql
   ```

3. Grant the application user only `SELECT`, `INSERT`, `UPDATE`, and `DELETE`
   on the `fusionx_auth` database after applying the schema.
4. Set `JWT_SECRET` and `OTP_PEPPER` to separate random secrets (at least 32
   characters). For example, generate each with:

   ```sh
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

   Keep `.env.local` private; never commit it or use the same value for both
   secrets. Changing either secret invalidates existing sessions or OTPs.
   Production MySQL connections use TLS with certificate verification; set
   `MYSQL_SSL_CA` to your provider's PEM certificate if its CA is not in the
   Node.js trust store. Local development uses TLS when `MYSQL_SSL=true`.

## Configure delivery

Set SMTP credentials to deliver email codes and either Twilio or Fast2SMS
credentials to deliver phone codes. In development only, missing delivery
credentials use the Dev OTP Inspector. It is not available in production.
Google sign-in remains unavailable until Google OAuth client IDs are configured.

## Run locally

From this directory:

```sh
npm install
npm run dev -- --hostname 127.0.0.1 --port 8004
```

Open `http://localhost:8004`. Alternatively, run `python server.py` from the
repository root; it starts this Next.js development server on port 8004 so the
website is not served through the old unauthenticated static-file server.

For production, configure environment variables in the hosting platform, then
run:

```sh
npm run build
npm start
```

Serve the site over HTTPS in production. The session cookie is marked `Secure`
when `NODE_ENV=production`.

## Validation

```sh
npm run typecheck
npm run lint
npm run test:crypto
```

Run `npm run test:integration` after MySQL is configured and the schema is
applied. It starts a development server and checks OTP, session, and protected
website flows using development-only OTP delivery; it does not send real SMS
or email.

The MySQL-backed OTP and account flows require a reachable database with the
schema applied, plus configured delivery providers for real email/SMS delivery.
