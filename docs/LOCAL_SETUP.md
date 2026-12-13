# Complete Local Setup Guide

This guide walks a new developer through running MT Pocket locally from a clean checkout using the exact scripts and tools in this repository.

---

## 1. Required Software & Versions

Check your installed tools before starting:

- **Node.js:** v20 LTS or newer recommended (project `@types/node` targets Node `^24.0.0`; tested with Node v26.7.0).
- **npm:** Included with Node.js.
- **Git:** Any recent version.
- **MongoDB Atlas account** (or a local MongoDB instance supporting text + `2dsphere` indexes — MongoDB Atlas M0 free cluster works out of the box).
- **External Service Accounts** (for full end-to-end flows):
  - **Firebase project** (for Phone OTP authentication).
  - **Cloudinary account** (for avatars, product photos, chat media, and KYC uploads; avatars have a base64 fallback only in non-production, while KYC/chat require Cloudinary).
  - **Resend account** (optional locally: set `EMAIL_PROVIDER=stub` in `backend/.env` to print email OTPs and notifications cleanly to the NestJS terminal!).

Verify Node and npm:

```bash
node -v
npm -v
```

---

## 2. Clone & Install Dependencies

MT Pocket is split into two independent Node packages (`backend/` and `frontend/`) with no root workspace manager. Install each directory separately.

```bash
git clone <your-repo-url>
cd "MT Pocket"
```

### Install Backend Dependencies

```bash
cd backend
npm install
cd ..
```

### Install Frontend Dependencies

```bash
cd frontend
npm install
cd ..
```

---

## 3. Configure Environment Variables

Never commit real `.env` files to Git. Copy the provided `.env.example` templates and replace placeholder values.

### Backend (`backend/.env`)

```bash
# On macOS/Linux:
cp backend/.env.example backend/.env

# On Windows PowerShell:
Copy-Item backend/.env.example backend/.env
```

Key local settings for `backend/.env` (see [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md) for every variable):

```env
PORT=3000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

# MongoDB Atlas connection string
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/mtpocket-dev?appName=mtpocket

# Generate two distinct random 32+ character secrets
JWT_ACCESS_SECRET=replace-with-local-dev-access-secret
JWT_REFRESH_SECRET=replace-with-local-dev-refresh-secret

# Dev shortcut: logs Email OTPs to console instead of calling Resend API
EMAIL_PROVIDER=stub
EMAIL_FROM=onboarding@resend.dev
RESEND_API_KEY=re_placeholder_if_testing_live_email
SUPPORT_EMAIL=support@yourdomain.com

# Cloudinary credentials (from Cloudinary Dashboard)
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret

# Firebase Admin SDK JSON (stringified single-line JSON OR path to JSON file)
FIREBASE_SERVICE_ACCOUNT_JSON={"type":"service_account","project_id":"your-project-id",...}
```

> **Important Security Note on `FIREBASE_SERVICE_ACCOUNT_JSON`:** Never commit your downloaded Firebase Admin JSON key file to Git! Store it outside the repo or paste the single-line JSON directly inside `backend/.env` (`backend/.env` is ignored by `.gitignore`).

### Frontend (`frontend/.env`)

```bash
# On macOS/Linux:
cp frontend/.env.example frontend/.env

# On Windows PowerShell:
Copy-Item frontend/.env.example frontend/.env
```

Set `frontend/.env` for local development:

```env
VITE_API_URL=http://localhost:3000/api

VITE_FIREBASE_API_KEY=your-firebase-web-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef123456
```

> **Origin Matching Tip:** Remember CORS in `backend/src/main.ts` allows exact `process.env.FRONTEND_URL`. If you access the browser via `http://127.0.0.1:5173` (e.g. during Firebase testing), update `FRONTEND_URL=http://127.0.0.1:5173` in `backend/.env` and restart the backend, or cookies/CORS requests from `127.0.0.1` will be blocked!

---

## 4. Connect to MongoDB Atlas

1. Log into [MongoDB Atlas](https://cloud.mongodb.com/) and select (or create) your project/cluster.
2. Go to **Database Access** -> verify or create a database user with `readWrite` permission.
3. Go to **Network Access** -> click **Add IP Address** -> select **Add Current IP Address** for local development.
4. Go to **Database** -> **Connect** -> **Drivers** (Node.js) -> copy your `mongodb+srv://...` URI and paste it into `backend/.env` as `MONGODB_URI` (include a database name path like `/mtpocket-dev` before `?` if desired).
5. On startup, NestJS connects via `MongooseModule.forRoot(process.env.MONGODB_URI)` in `backend/src/app.module.ts`, and `UsersService.onModuleInit()` / `LoanRequestsService.onModuleInit()` automatically synchronize indexes (`2dsphere`, compound, and partial unique indexes).

---

## 5. Start Backend & Frontend Locally

Open **two terminal windows**:

### Terminal 1 — Start Backend (Port `3000`)

```bash
cd backend
npm run start:dev
```

Actual `backend/package.json` script executed: `nest start --watch`.

Look for these log lines confirming healthy startup:
- `MongooseModule dependencies initialized`
- `Firebase Admin initialised successfully` (or a warning if `FIREBASE_SERVICE_ACCOUNT_JSON` is omitted)
- `Nest application successfully started`

### Terminal 2 — Start Frontend (Port `5173`)

```bash
cd frontend
npm run dev
```

Actual `frontend/package.json` script executed: `vite`.

---

## 6. Local URLs & Verification

- **Frontend SPA:** `http://localhost:5173` (or `http://127.0.0.1:5173` if configured)
- **Backend REST API Base:** `http://localhost:3000/api`
- **Socket.IO Chat Namespace:** `http://localhost:3000/chat`

Verify the stack is running cleanly:
1. Open `http://localhost:3000/api` in a browser (or `curl http://localhost:3000/api`): should return `Hello World!` (`AppController.getHello()`).
2. Open `http://localhost:5173/marketplace`: listings load cleanly (`GET /api/loan-requests/search`).
3. Visit `http://localhost:5173/register`, request an Email OTP, and check Terminal 1 logs — with `EMAIL_PROVIDER=stub`, you will see `[EMAIL STUB] ... [EMAIL STUB BODY] ... <6-digit code>`.

*(Note: Unauthenticated visits to `/`, `/marketplace`, or `/login` trigger a silent background `POST /api/auth/refresh` on mount that returns `401` when no refresh cookie exists. That `401` in the browser Network tab is normal for logged-out guests.)*

---

## 7. Running Builds, Linting & Tests

All verified scripts in `backend/package.json` and `frontend/package.json`:

### Backend Commands

```bash
cd backend
npm run build        # Compile TypeScript -> dist/ (nest build)
npm run test:fast    # Fast Node test runner suite (node --test test/run-backend-tests.cjs, if present locally)
npm run test         # Jest unit test suite (jest)
npm run test:e2e     # Jest E2E suite (jest --config ./test/jest-e2e.json)
npm run lint         # ESLint with --fix
```

*(Windows / OneDrive note: In OneDrive-synced folders where `node_modules` contains cloud placeholders, Jest may stall scanning files; `npm run test:fast` or running tests in a non-OneDrive local clone works fast.)*

### Frontend Commands

```bash
cd frontend
npm run build        # Production Vite bundle -> frontend/dist/
npm run preview      # Preview built dist/ locally (vite preview)
npm run lint         # Run oxlint across src/
npm run test         # Node test runner (node --test tests/*.test.mjs, if present locally)
```

> **Note:** In `.gitignore`, `backend/test/run-backend-tests.cjs` and `frontend/tests/` are excluded from production commits so test harnesses stay out of production deployments.

---

## 8. Common Startup Errors & Port Conflicts

| Problem | Cause | Fix |
|---|---|---|
| `EADDRINUSE: address already in use :::3000` | Another process is already listening on port `3000` | Windows PowerShell: `Get-NetTCPConnection -LocalPort 3000 \| Select-Object OwningProcess` then `Stop-Process -Id <PID> -Force`. macOS/Linux: `lsof -ti:3000 \| xargs kill -9`. Or change `PORT=3001` in `backend/.env` and `VITE_API_URL=http://localhost:3001/api` in `frontend/.env`. |
| Vite starts on `5174` instead of `5173` | Port `5173` is already occupied | Stop the stale Vite process or update `FRONTEND_URL=http://localhost:5174` in `backend/.env` and restart the backend so CORS matches. |
| `MongoServerSelectionError` / `MongooseServerSelectionError` | Current IP is not allowlisted in MongoDB Atlas or `MONGODB_URI` is wrong | Add your current IP under Atlas **Network Access** and confirm credentials in `backend/.env`. |
| CORS error when browser loads `127.0.0.1:5173` | `backend/.env` has `FRONTEND_URL=http://localhost:5173` | Origins must match byte-for-byte. Set `FRONTEND_URL=http://127.0.0.1:5173` or open `http://localhost:5173` consistently. |
