# FusionX Computer Science – Class 12 CBSE Practice Website

Self-contained website and dataset for Class 12 CBSE Computer Science.
The website now uses the Next.js login system in `login system/`; MySQL is
required for accounts, OTPs, and rate limits.

## Structure
- `website/`: Source files for the practice website.
  - `index.html`: Computer Science portal home page.
  - `computer-cbse-c.html`: CBSE C Paper (157 questions).
  - `computer-cbse.html`: CBSE Paper (157 questions).
  - `computer-simple.html`: Simple Paper (181 questions).
  - `dashboard.html`: Learning analytics & question revision review.
  - `computer_*_data.js`: Question bank data.
  - `images/`: Images for computer-cbse, computer-cbse-c, computer-simple.
- `dataset/`:
  - Source workbooks for all 3 paper sets from `computer/`.
- `login system/`: Login application, MySQL schema, and protected website copy.
- `server.py`: Starts the protected Next.js website locally on port 8004.

## Run Locally
```bash
cd "login system"
copy .env.example .env.local
# Configure MySQL and secrets in .env.local; see login system/README.md.
npm install
npm run dev -- --hostname 127.0.0.1 --port 8004
# Open http://localhost:8004
```

Apply `login system/database/schema.sql` to MySQL before signing in. For full
configuration, deployment, and validation details, see
[`login system/README.md`](./login%20system/README.md).
For a GitHub/Vercel deployment diagram, MySQL setup, and Git include/ignore
checklist, see [`DEPLOYMENT.md`](./DEPLOYMENT.md).
