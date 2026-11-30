# Academy Manager Backend API 🚀

REST API service for the **Tuition Academy Manager** multi-tenant SaaS platform, specifically engineered for tuition centers, coaching institutes, and academies in Pakistan.

Built with **Node.js 20 (ES Modules)**, **Express.js**, and **MySQL 8** (`mysql2/promise` connection pool with parameterized SQL, zero ORM, and atomic transactions).

---

## 📋 Architecture & Highlights

- **Multi-Tenant Isolation**: Strict `academy_id` tenancy enforcement on every single query, mutation, and delete statement.
- **Authentication & RBAC**: JWT Access & Refresh token rotation with HttpOnly cookies and role-based guards (`owner`, `staff`, `teacher`, `parent`).
- **Student Information System (SIS)**: Auto-generated sequential roll numbers, class capacity limits, and automatic parent user provisioning.
- **Bi-Directional Attendance Tracking**: Daily batch attendance rosters with upsert idempotency, absentee logs, and monthly calendar heatmaps.
- **PKR Tuition Fee Management**: Bulk invoice generation, sequential receipt numbers, partial payments, row-locking concurrency defense (`SELECT ... FOR UPDATE`), overpayment guards, and payment reversals.
- **Examinations & Report Cards**: Multi-subject exam allocations, Pakistani standard grading scales (A+, A, B, C, D, F), dense position ranking with ties, and parent-accessible PDF report cards.
- **Automated Communication**: WhatsApp reminder link builder (`wa.me`) normalizing Pakistani phone numbers (`03XX` -> `923XX`).
- **Parent Portal**: Strict parent privacy assertion (`assertParentOwnsStudent`), preventing data leaks or ID enumeration across families.
- **Background Cron Engine**: Automated fee invoice generation, overdue fee marking with late penalties, and token cleanup via `node-cron` in `Asia/Karachi` timezone.

---

## 🛠️ Security Hardening & Compliance

1. **Strict Parameterized SQL**: Zero string concatenation in SQL queries. Sorting columns (`sortBy`) are whitelisted against hardcoded dictionaries.
2. **Positive Integer Validation**: URL parameters (`:id`, `:studentId`, `:classId`, `:examId`) are validated using Zod schemas (`positiveIntegerSchema`).
3. **Password Protection**: Passwords and password hashes are never logged, never returned in API payloads, and masked in audit trails.
4. **Information Disclosure Prevention**: In production (`NODE_ENV=production`), database errors, SQL state codes, and stack traces are masked into clean error contracts.
5. **Security Headers**: Helmet configured with HTTP strict transport security and MIME sniff protection.
6. **CORS Restrictions**: Accepts only origins defined in `CLIENT_URL` (supports comma-separated URLs for multi-frontend deployments).
7. **Rate Limiting**:
   - Global: 300 requests / 15 minutes
   - Auth Routes: 10 requests / 15 minutes (with 5-attempt account lockout for 15 mins)
   - Bulk Imports & CSV Exports: 30 requests / 15 minutes
8. **Real File Type Verification**: Uploads validate magic numbers (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WEBP `52 49 46 46`, PDF `25 50 44 46`, and UTF-8/ASCII for CSVs) rather than relying on file extensions.
9. **Payload Limits**: Request bodies are capped at 1MB to prevent memory exhaustion attacks.

---

## 📁 Directory Structure

```
academy-manager-api/
├── database/
│   ├── migrations/
│   │   └── 001_init.sql         # Base production database schema
│   ├── schema.sql               # Full schema definition with views
│   └── seed.sql                 # Sample demo data (Apex Science Academy)
├── docs/
│   ├── openapi.yaml             # Complete OpenAPI 3.0 specification
│   ├── postman_collection.json  # Postman collection (Local & Production)
│   └── ...                      # Module-specific markdown documentation
├── scripts/
│   ├── migrate.js               # Database migration runner (schema_migrations)
│   ├── backup.js                # mysqldump automated backup script
│   └── audit-tenant-and-sql.js  # Automated multi-tenant & SQL parameter scan
├── src/
│   ├── config/                  # Environment validation (env.js) & DB pool (db.js)
│   ├── controllers/             # Express route controllers
│   ├── middleware/              # Auth, RBAC, Rate limiters, Uploads, ErrorHandler
│   ├── routes/                  # Express API routers mounted under /api/v1
│   ├── services/                # Business logic, transactions, and SQL queries
│   ├── utils/                   # ApiError, Response helpers, Logger with rotation
│   ├── validators/              # Zod validation schemas
│   ├── jobs/                    # Scheduled cron background tasks
│   ├── app.js                   # Express application setup
│   └── server.js                # Server bootstrap & graceful shutdown
├── tests/
│   ├── automated.test.js        # Comprehensive node:test suite (26 tests)
│   ├── setup.js                 # Test database initializer
│   └── test-env.js              # Test environment configuration
├── Dockerfile                   # Multi-stage production container image
├── docker-compose.yml           # API + MySQL 8 stack with persistent storage
├── .env.example                 # Environment variable templates
└── package.json
```

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js**: v20.x or higher
- **MySQL Server**: 8.0 or higher
- **Git**

### 2. Installation
```bash
git clone <repo-url>
cd academy-manager-api
npm install
```

### 3. Environment Setup
```bash
cp .env.example .env
```
Fill in the database credentials and strong JWT secrets in `.env`.

### 4. Database Migration
Run pending database migrations to create the schema and `schema_migrations` tracking table:
```bash
npm run migrate
```

### 5. Start Development Server
```bash
npm run dev
```
The server will start at `http://localhost:5000` with interactive API docs at `http://localhost:5000/api/docs`.

---

## 🧪 Automated Testing

Automated tests run on Node's native test runner (`node:test`) and `supertest`, creating and validating against a dedicated test database `academy_manager_test`:

```bash
npm test
```

### Test Coverage Checklist:
- **Authentication**: Signup, login, wrong password, 5-attempt lockout, refresh token rotation, logout.
- **Multi-Tenant Isolation**: Verified across 6 endpoints (students, fees, exams) ensuring Academy A cannot read, update, or delete Academy B's records.
- **Role-Based Access Control**: Verified teacher cannot access fees, parent cannot access staff endpoints, parent cannot access other parents' children.
- **Fee Management Lifecycle**: Invoice generation idempotency, partial payment transition, full payment transition, overpayment rejection, concurrent payment race-condition prevention, payment reversal.
- **Attendance**: Idempotent duplicate-save updates existing row, future dates rejected.
- **Examinations**: Marks above totalMarks rejected, publication blocked with missing marks, dense position ranking with ties.

---

## 📦 Database Backup & Restore

### Automated Backup
Run the backup script (uses `mysqldump` with a UTC+5 timestamp):
```bash
npm run backup
```
The backup file will be saved in `backups/backup_academy_manager_YYYY-MM-DD_HH-mm-ss.sql`.

### Restore Backup
```bash
# Using MySQL CLI
mysql -h localhost -P 3306 -u root -p academy_manager < backups/backup_academy_manager_YYYY-MM-DD_HH-mm-ss.sql

# On Windows PowerShell
Get-Content backups/backup_academy_manager_YYYY-MM-DD_HH-mm-ss.sql | mysql -h localhost -P 3306 -u root -p academy_manager
```

---

## 🌐 Production Deployment Guide

### Production Checklist
1. Set `NODE_ENV=production`.
2. Generate cryptographically strong JWT secrets (minimum 32 characters):
   ```bash
   openssl rand -base64 32
   ```
3. Set `COOKIE_SECURE=true` to enforce HTTPS cookies.
4. Set `CLIENT_URL=https://your-frontend-domain.com`.
5. If the frontend and backend are hosted on different domains (e.g. Next.js on Vercel and API on Railway), configure:
   ```env
   COOKIE_SECURE=true
   COOKIE_SAME_SITE=none
   ```
6. Ensure background cron jobs run on **only one instance** in horizontal scaling:
   ```env
   ENABLE_CRON=true   # On worker / primary instance
   ENABLE_CRON=false  # On replica web instances
   ```
7. Interactive Swagger UI is disabled by default in production. To enable it, set `ENABLE_SWAGGER=true`.

---

### Deploying to Railway / Render (API + MySQL 8)

1. **Deploy MySQL Database**:
   - In Railway or Render, provision a **MySQL 8** database service.
   - Note down `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`.
2. **Deploy API Service**:
   - Connect the repository and select Dockerfile or Node.js runtime.
   - Add environment variables:
     - `NODE_ENV=production`
     - `PORT=5000`
     - `DB_HOST=<railway-mysql-host>`
     - `DB_PORT=<railway-mysql-port>`
     - `DB_USER=<railway-mysql-user>`
     - `DB_PASSWORD=<railway-mysql-password>`
     - `DB_NAME=<railway-mysql-dbname>`
     - `JWT_ACCESS_SECRET=<generated-secret>`
     - `JWT_REFRESH_SECRET=<generated-secret>`
     - `CLIENT_URL=https://your-academy.vercel.app`
     - `COOKIE_SECURE=true`
     - `COOKIE_SAME_SITE=none`
     - `ENABLE_CRON=true`
3. **Execute Migrations**:
   - Open the web terminal or run a deploy command:
     ```bash
     npm run migrate
     ```

---

### Deploying Frontend to Vercel (Next.js)

1. In Vercel, import the `academy-manager` frontend directory.
2. Add the environment variable:
   ```env
   NEXT_PUBLIC_API_URL=https://your-api-service.up.railway.app/api/v1
   ```
3. Ensure the API's `CLIENT_URL` matches your Vercel URL (e.g., `https://your-academy.vercel.app`).
4. Cross-origin credentials (`credentials: 'include'`) with `sameSite: 'none'` and `secure: true` will handle seamless authentication.

---

## 📄 License
Proprietary & Confidential - Tuition Academy Manager (Pakistan). All Rights Reserved.
