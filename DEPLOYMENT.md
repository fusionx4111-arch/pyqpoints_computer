# Publish FusionX Computer Science with GitHub and Vercel

## How it works

```mermaid
flowchart LR
    Visitor[Student's browser]
    GitHub[GitHub repository]
    Vercel[Vercel: Next.js app]
    MySQL[(Managed MySQL database)]
    Delivery[Email / SMS providers]
    Google[Google Identity Services]

    Developer[You] -->|push code| GitHub
    GitHub -->|deploy on push| Vercel
    Visitor -->|HTTPS| Vercel
    Vercel -->|login page and protected /cs/* pages| Visitor
    Vercel -->|server-side queries: users, hashed OTPs, rate limits| MySQL
    Vercel -->|send email or SMS OTP| Delivery
    Visitor -->|Google credential| Vercel
    Vercel -->|verify credential| Google
    Vercel -->|HTTP-only secure session cookie| Visitor
```

GitHub contains the app's code; it does not run the website or host its
database. Vercel builds and runs the Next.js app. MySQL must be a separate,
managed database reachable from Vercel. Database credentials and signing
secrets belong in Vercel's encrypted Environment Variables, not in GitHub or
browser code.

> **Important for this workspace:** `login system/` is currently its own
> nested Git repository. The parent repository cannot push those app files as
> ordinary files; adding the folder from the parent can stage only a repository
> pointer. The simplest setup is to push/deploy `login system/` as its own
> GitHub repository and set Vercel's Root Directory to that repository's root
> (`./`). To keep everything in one GitHub repository instead, first preserve
> the nested repository/history and safely convert it into a normal folder;
> then set the Vercel Root Directory to `login system`. Do not stage the nested
> folder from the parent until you have chosen and completed one of these
> approaches.

## 1. Prepare and push the project to GitHub

The parent Git repository root is this folder. In the recommended separate-app
setup, commit the login application from inside `login system/` to its own
GitHub repository. Include its app source, `public/cs/`, MySQL schema,
configuration, `.env.example`, package files/lockfile, and docs. Do not copy
its `.git` directory into another repository.

The parent repository can separately contain the website source/docs and
assets:

- `website/` source files, root `README.md`, and other assets required by the
  project
- `.gitignore`, `DEPLOYMENT.md`, and `server.py`

Do **not** use `git add -A` without reviewing the worktree first. Stage only
files you intend to publish, then inspect the staged changes:

```sh
git status --short
git add .gitignore README.md DEPLOYMENT.md server.py website
git diff --cached --stat
git diff --cached
```

For the separate-app setup, push the `login system/` repository from its own
directory, not as a folder added to the parent repository. The `website/`
source is not automatically deployed by that app; its deployed copy is
`login system/public/cs/`. Keep the copy updated when changing practice pages.

### Keep these out of Git

- `.env`, `.env.local`, `.env.production`, and any files containing real keys,
  passwords, database URLs, or provider credentials
- `login system/node_modules/`, `login system/.next/`, build output, and caches
- Local database contents, backups, exports, or real user/OTP data
- Any private certificate/key file (for example a `.pem` file)

The root and login-app `.gitignore` files exclude local environment files,
dependencies, and build output. `.env.example` is a placeholder template and
is intended to be committed. Check that a secret file is ignored before
committing:

```sh
git check-ignore -v ".env" "login system/.env.local"
```

If a real secret was ever committed, deleting the file is not enough: rotate
that credential immediately and remove it from Git history.

## 2. Create and configure MySQL

1. Provision a **managed MySQL** database with a network endpoint Vercel can
   reach. Vercel does not provide the MySQL server for this app.
2. Connect to that server as its database administrator and run
   `login system/database/schema.sql`. For example, from the `login system`
   directory with a MySQL command-line client:

   ```sh
   mysql -h YOUR_DB_HOST -P YOUR_DB_PORT -u YOUR_ADMIN_USER -p < database/schema.sql
   ```

   The schema creates the `fusionx_auth` database and the users, OTP, and rate
   limit tables.
3. Create a separate application database user. Give it only `SELECT`,
   `INSERT`, `UPDATE`, and `DELETE` access to `fusionx_auth.*`; do not use the
   database administrator account in the web app. Follow your database
   provider's instructions for access restrictions and network allowlists.
4. Configure TLS for the database connection. Production connections require
   TLS with certificate verification. If the provider requires a custom CA,
   provide its certificate as `MYSQL_SSL_CA`; do not disable certificate
   verification.

The application stores passwordless OTP hashes rather than plaintext codes.
The development OTP inspector is disabled in production.

## 3. Import the app into Vercel

1. In Vercel, choose **Add New → Project**, connect GitHub, and import this
   repository.
2. With the recommended separate-app repository, set **Root Directory** to
   `./` (the repository root) and confirm Next.js is detected. If you have
   safely converted the app to a normal folder in the parent repository, set
   the Root Directory to `login system` instead. Leave the normal install and
   build commands (`npm install` and
   `npm run build`) and Next.js output settings at their defaults.
3. Add the environment variables below under **Project → Settings →
   Environment Variables**. Add them for Production, and for Preview only if
   Preview deployments should have access to a separate test database.
4. Deploy. Vercel will build on each push to the connected branch; use Preview
   deployments to test changes before promoting them to Production.
5. Add a custom domain in Vercel and follow its DNS instructions. Test the
   Vercel domain over HTTPS before switching traffic.

### Required Vercel variables

| Variable | Value |
| --- | --- |
| `MYSQL_HOST` | Hostname supplied by the MySQL provider |
| `MYSQL_PORT` | Provider's MySQL port, usually `3306` |
| `MYSQL_USER` | Restricted application database user |
| `MYSQL_PASSWORD` | That user's password |
| `MYSQL_DATABASE` | `fusionx_auth` |
| `JWT_SECRET` | New random secret, at least 32 bytes |
| `OTP_PEPPER` | A different new random secret, at least 32 characters |

Generate each application secret separately, for example:

```sh
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Do not use the example values or reuse either secret. Rotating `JWT_SECRET`
signs out existing sessions; rotating `OTP_PEPPER` invalidates outstanding
OTP codes.

Production MySQL TLS is enabled automatically. Set `MYSQL_SSL_CA` to the CA
certificate text if your provider requires a CA not trusted by Node.js.
`MYSQL_SSL` is only used to optionally turn on TLS during local development.

### OTP delivery and optional Google sign-in

Email and phone OTP delivery need real delivery services configured in Vercel:

- Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
- SMS: Twilio (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
  `TWILIO_PHONE_NUMBER`) or India Fast2SMS (`FAST2SMS_API_KEY`)
- Optional Google sign-in: set both `GOOGLE_CLIENT_ID` and
  `NEXT_PUBLIC_GOOGLE_CLIENT_ID` to your Google OAuth client ID. Add your
  deployed domain to the OAuth client's authorized JavaScript origins.

Only configure the providers you intend to offer. With no production email or
SMS provider, sending an OTP fails closed; production never returns a
development OTP.

## 4. Verify the deployment

After Vercel reports a successful deployment:

1. Open `/`. The login page should load.
2. Open `/cs/index.html` in a private/incognito window. It should redirect to
   `/` with a `next` parameter until login succeeds.
3. Sign in with an email/phone you can receive messages at. Confirm that the
   OTP is delivered, then that the original practice page opens.
4. Refresh the practice page and confirm the session remains active; sign out
   and confirm the page redirects back to login.
5. Confirm the database contains the new account and that no plaintext OTP is
   stored.
6. Confirm Vercel logs contain no missing environment-variable or MySQL
   connection errors. Never paste secrets into deployment logs or support
   messages.

Run local checks from `login system/` before pushing:

```sh
npm run typecheck
npm run lint
npm run test:crypto
npm run build
```

`npm run test:integration` exercises the MySQL-backed OTP flow and requires
`MYSQL_*` settings plus the schema applied to a **test** database. Do not point
automated tests at production user data.
