# Environment Variables Reference

Every environment variable below was verified directly against `backend/src/` and `frontend/src/`. Placeholder values only—never commit real credentials.

---

## 1. Backend Environment Variables (`backend/.env` & Render)

| Variable | Required | Used In | What It Does & Where to Get It | Safe Placeholder Example |
|---|---|---|---|---|
| `PORT` | Optional (default `3000`) | `main.ts` | Port NestJS HTTP + Socket.IO server listens on. Assigned automatically on Render. | `3000` |
| `NODE_ENV` | Recommended (`development` / `production` / `test`) | `main.ts`, `auth.controller.ts`, `user.controller.ts`, `email.service.ts`, `sms.service.ts` | Enables `Secure` cookie flag & HSTS in `production`; blocks base64 avatar fallback in `production`; forces stub email/SMS in `test`. | `development` |
| `FRONTEND_URL` | Required in prod (fallback `http://localhost:5173`) | `main.ts` | Exact allowed CORS origin (`credentials: true`). Must match browser origin (`https://www.mtpocket.in` in prod; `http://localhost:5173` or `http://127.0.0.1:5173` locally). | `http://localhost:5173` |
| `MONGODB_URI` | **Required** | `app.module.ts` | MongoDB Atlas SRV connection string (Atlas Dashboard -> Connect -> Drivers). | `mongodb+srv://devuser:devpass@cluster0.example.mongodb.net/mtpocket-dev?appName=mtpocket` |
| `JWT_ACCESS_SECRET` | **Required** | `auth.service.ts`, `jwt.access.strategy.ts`, `chat.gateway.ts` | Secret signing `15m` access JWTs (generate a random 32+ char string). | `replace-with-32-char-access-secret` |
| `JWT_REFRESH_SECRET` | **Required** | `auth.service.ts`, `jwt.refresh.strategy.ts` | Separate secret signing `30d` refresh cookie JWTs. | `replace-with-32-char-refresh-secret` |
| `EMAIL_PROVIDER` | Optional (default `'stub'`) | `email.service.ts` | Set to `resend` in production to send real email; keep `stub` locally to log OTPs to console. | `stub` |
| `RESEND_API_KEY` | Required if `EMAIL_PROVIDER=resend` | `email.service.ts` | API key from Resend Dashboard -> API Keys. | `re_placeholder_key_12345` |
| `EMAIL_FROM` | Optional (default `onboarding@resend.dev`) | `email.service.ts` | Sender email from your verified domain in Resend. | `notifications@yourdomain.com` |
| `SUPPORT_EMAIL` | Optional (default `support@mtpocket.com`) | `email.service.ts`, `support.service.ts` | `reply_to` header and admin destination inbox for support tickets. | `support@yourdomain.com` |
| `CLOUDINARY_CLOUD_NAME` | **Required** for uploads | `cloudinary.provider.ts` | Cloudinary account cloud name (Cloudinary Dashboard). | `demo-cloud-name` |
| `CLOUDINARY_API_KEY` | **Required** for uploads | `cloudinary.provider.ts` | Cloudinary API Key. | `123456789012345` |
| `CLOUDINARY_API_SECRET` | **Required** for uploads & KYC signed URLs | `cloudinary.provider.ts` | Cloudinary API Secret. | `replace-with-cloudinary-secret` |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | **Required** for Phone OTP backend verify | `firebase-admin.service.ts` | Full single-line Firebase service account JSON **or** path to local key JSON file (Firebase Console -> Service accounts). | `{"type":"service_account","project_id":"demo",...}` |
| `GOOGLE_APPLICATION_CREDENTIALS` | Optional alternative to `FIREBASE_SERVICE_ACCOUNT_JSON` | `firebase-admin.service.ts` | Local file path to Firebase service account JSON if `FIREBASE_SERVICE_ACCOUNT_JSON` is omitted. | `/secure/path/service-account.json` |
| `SMS_PROVIDER` | Unused by active routes (`stub` if `SmsService` is enabled) | `common/sms/sms.service.ts` | Legacy MSG91 stub toggle (active phone OTP uses Firebase Auth). | `stub` |
| `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`, `MSG91_SENDER_ID` | Unused unless `SmsService` is wired in | `common/sms/sms.service.ts` | Legacy MSG91 credentials (current registration/login uses Firebase Phone Auth instead). | `placeholder` |

> **Discrepancy Note (`backend/.env.example`):** `backend/.env.example` lists `JWT_ACCESS_EXPIRES_IN=15m` and `JWT_REFRESH_EXPIRES_IN=30d` for documentation, but [auth.service.ts](../backend/src/auth/auth.service.ts#L17-L19) currently hardcodes `ACCESS_TOKEN_TTL = '15m'` and `REFRESH_TOKEN_TTL = '30d'` without reading those env vars. Changing TTLs currently requires editing those constants (or wiring `process.env` there).

---

## 2. Frontend Environment Variables (`frontend/.env` & Vercel)

All frontend env vars use Vite's `VITE_` prefix and are baked into the static bundle during `npm run build` (**never store backend secrets or private keys in `VITE_*` variables**).

| Variable | Required | Used In | What It Does & Where to Get It | Safe Placeholder Example |
|---|---|---|---|---|
| `VITE_API_URL` | Recommended (fallback `http://localhost:3000/api`) | `lib/api.js`, `lib/Socket.jsx` | Base REST API URL (including `/api`); `Socket.jsx` strips trailing `/api` automatically for WebSocket `/chat`. | `http://localhost:3000/api` |
| `VITE_FIREBASE_API_KEY` | **Required** for Phone OTP | `lib/firebase.js` | Web API key (Firebase Console -> Project settings -> Your apps). | `AIzaSyExamplePlaceholderKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | **Required** for Phone OTP | `lib/firebase.js` | Firebase auth domain (`<project-id>.firebaseapp.com`). | `your-project-id.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | **Required** for Phone OTP | `lib/firebase.js` | Firebase Project ID. | `your-project-id` |
| `VITE_FIREBASE_APP_ID` | **Required** for Phone OTP | `lib/firebase.js` | Firebase Web App ID. | `1:1234567890:web:abcdef123456` |

> Existing [backend/.env.example](../backend/.env.example) and [frontend/.env.example](../frontend/.env.example) contain clean placeholders ready to copy into local `.env` files.
