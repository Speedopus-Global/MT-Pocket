# Firebase Setup & Phone Authentication Guide

MT Pocket uses **Firebase Authentication exclusively for Phone Number OTP verification** (registration, OTP login, forgot-password reset, and post-login mobile verification in Settings). Email OTP, passwords, JWT issuance, and RBAC live in the NestJS backend (`AuthService`)—NOT Firebase.

---

## 1. How Firebase Integrates with MT Pocket

MT Pocket uses a **client-verify -> server-trust** model:

```mermaid
sequenceDiagram
  autonumber
  participant U as Browser (React)
  participant F as Firebase JS SDK (lib/firebase.js)
  participant R as Google reCAPTCHA (invisible)
  participant FA as Firebase Auth Servers
  participant API as NestJS AuthController
  participant ADM as FirebaseAdminService

  U->>F: sendPhoneOtp(phone)
  F->>R: Render invisible widget in #recaptcha-container
  R-->>F: reCAPTCHA token
  F->>FA: signInWithPhoneNumber(+91XXXXXXXXXX, verifier)
  FA-->>U: SMS OTP delivered (or matched against Test Number)
  U->>F: verifyPhoneOtpAndGetToken(verificationId, code)
  F->>FA: Sign in with PhoneAuthProvider credential
  FA-->>F: Returns signed Firebase ID Token (JWT)
  F-->>U: idToken
  U->>API: POST /api/auth/register/firebase-phone (or login / verify-firebase / reset)
  API->>ADM: auth().verifyIdToken(idToken)
  ADM-->>API: Decoded token with trusted phone_number (E.164)
  API-->>U: MT Pocket JWT Access Token + mtp_refresh HttpOnly cookie
```

Important codebase references:
- Frontend wrapper: [frontend/src/lib/firebase.js](../frontend/src/lib/firebase.js)
- E.164 phone helper (defaults 10-digit numbers to `+91`): [frontend/src/lib/phone.js](../frontend/src/lib/phone.js)
- Backend verifier: [backend/src/common/firebase/firebase-admin.service.ts](../backend/src/common/firebase/firebase-admin.service.ts)
- ReCAPTCHA DOM anchor: `<div id="recaptcha-container"></div>` in [frontend/index.html](../frontend/index.html) (`getRecaptchaVerifier()` also falls back to creating it if absent, and `Register.jsx` / `Settings.jsx` reuse it without duplicate IDs).

---

## 2. Firebase Console Step-by-Step Setup

### Step 1: Create or Select a Firebase Project
1. Open [Firebase Console](https://console.firebase.google.com/).
2. Click **Add project** (or select your existing MT Pocket project, e.g., staging vs production).
3. **Important:** Keep separate Firebase projects for local/staging testing vs live production so test accounts and SMS quotas stay isolated.

### Step 2: Enable Phone Sign-In Provider
1. Go to **Build** -> **Authentication** -> **Get started**.
2. Open the **Sign-in method** tab.
3. Click **Phone**, toggle **Enable**, and click **Save**.
   *(Email/Password provider in Firebase does NOT need to be enabled—MT Pocket handles email passwords and email OTPs directly in NestJS + MongoDB.)*

### Step 3: Register a Web App & Collect Client Credentials
1. Click the gear icon (**Project settings**) -> **General** tab.
2. Scroll to **Your apps** -> click the Web icon (`</>`).
3. Register the app (e.g., `mtpocket-web`). Firebase Hosting is optional (Vercel hosts the frontend).
4. Copy the config values into `frontend/.env` (and Vercel Environment Variables):
   - `apiKey` -> `VITE_FIREBASE_API_KEY`
   - `authDomain` -> `VITE_FIREBASE_AUTH_DOMAIN`
   - `projectId` -> `VITE_FIREBASE_PROJECT_ID`
   - `appId` -> `VITE_FIREBASE_APP_ID`

### Step 4: Generate Service Account Credentials for the Backend
1. In Firebase Console -> **Project settings** -> **Service accounts** tab.
2. Click **Generate new private key** -> confirm -> downloads a JSON key file.
3. **NEVER commit this JSON file to Git or paste it into documentation or frontend code.**
4. Configure it in the backend (`backend/.env` locally or Render Environment Variables):
   - **Recommended for Render / Production (`FIREBASE_SERVICE_ACCOUNT_JSON` raw string):** Minify the JSON onto a single line (keep `\n` escapes inside `private_key`) and paste it into `FIREBASE_SERVICE_ACCOUNT_JSON`.
   - **Alternative for local dev (`FIREBASE_SERVICE_ACCOUNT_JSON` path or `GOOGLE_APPLICATION_CREDENTIALS`):** Point to a local file kept strictly outside version control (e.g., `/path/outside/repo/service-account.json`). `FirebaseAdminService` resolves absolute paths, `process.cwd()`-relative paths, repo-root-relative paths, or raw JSON strings automatically.

---

## 3. Authorized Domains & Loopback IP (`localhost` vs `127.0.0.1`)

Go to **Authentication** -> **Settings** -> **Authorized domains**.

### What Belongs in Authorized Domains?
- **Frontend origins ONLY:** `www.mtpocket.in`, `mtpocket.in`, `localhost`, and any custom/preview domain where the React app runs.
- **Backend origin (`api.mtpocket.in`):** Does **NOT** belong in Firebase Authorized domains, because the backend never renders Firebase Auth widgets or reCAPTCHA in a browser—it only verifies Firebase JWTs via `firebase-admin`.

### `localhost` vs `127.0.0.1` Local Investigation
During local development on MT Pocket, `localhost` sometimes fails Phone OTP verification (`OPERATION_NOT_ALLOWED`, `INVALID_APP_CREDENTIAL`, or `auth/captcha-check-failed`), while using the loopback IP succeeds (or vice versa depending on how reCAPTCHA Enterprise / HTTP referrers are configured).

1. **Exact Valid Loopback Format:** Always use **`127.0.0.1`** (standard IPv4 loopback). **Never use `127.00000.01`**—leading zeros in IPv4 octets are malformed/rejected by browsers, URL parsers, and Firebase validation.
2. **Do You Need `127.0.0.1` in Firebase Authorized Domains?**
   - `localhost` is built into Firebase Authorized domains by default.
   - `127.0.0.1` is a **different origin/hostname** from `localhost` to browsers, cookies, CORS, and Firebase reCAPTCHA checks. If you open the app at `http://127.0.0.1:5173`, you must authorize **`127.0.0.1`** in Firebase Authorized domains (no `http://` scheme and no `:5173` port—domain/IP host only). *(`Needs confirmation` in the latest Firebase Console UI whether your specific project tier allows adding raw IPv4 `127.0.0.1` directly in the Authorized domains dialog or requires `localhost`; if Firebase Console rejects raw IPv4 input in that field, serve the frontend on `http://localhost:5173` instead.)*
3. **Check Google Cloud API Key HTTP Referrer Restrictions Too!**
   - Open [Google Cloud Console](https://console.cloud.google.com/) -> **APIs & Services** -> **Credentials** -> select the browser API key matching `VITE_FIREBASE_API_KEY`.
   - Unlike Firebase Authorized domains, Google Cloud API key restrictions match **URL paths with wildcards**. If **Websites (HTTP referrers)** restriction is enabled on that key, missing local entries cause `400 OPERATION_NOT_ALLOWED` or `INVALID_APP_CREDENTIAL` on `identitytoolkit.googleapis.com/v1/accounts:sendVerificationCode`.
   - Allowed referrer patterns you must include when HTTP restrictions are enabled:
     - `http://localhost:5173/*`
     - `http://127.0.0.1:5173/*` (if using loopback IP)
     - `https://www.mtpocket.in/*` and `https://mtpocket.in/*` (or your Vercel domain)
   - Under **API restrictions** for that key (if restricted), ensure **Identity Toolkit API** (and **reCAPTCHA Enterprise API**, if enabled) are permitted.
4. **Keep CORS Aligned:** If browsing at `http://127.0.0.1:5173`, set `FRONTEND_URL=http://127.0.0.1:5173` in `backend/.env`; if browsing at `http://localhost:5173`, set `FRONTEND_URL=http://localhost:5173`.
5. **Vercel Preview Deployments (`*.vercel.app`):** Firebase Authorized domains does **not** support wildcard subdomains (`*.vercel.app`). If you test Phone OTP on a Vercel Preview deployment URL, you must either temporarily add that exact preview hostname (or configure a fixed staging alias like `staging.mtpocket.in` and add it permanently).

---

## 4. Testing Phone OTP Safely: Test Numbers vs Real Numbers

### Prefer Firebase Test Phone Numbers in Development
**Never burn real SMS quota or fail against reCAPTCHA challenges during automated/local tests.** Use Firebase's built-in test numbers:

1. Firebase Console -> **Authentication** -> **Sign-in method** -> expand **Phone** -> expand **Phone numbers for testing**.
2. Add a fake E.164 number and 6-digit code, for example:
   - Phone number: `+91 99999 00001` (fake test number)
   - Verification code: `123456`
3. Click **Add** and **Save**.
4. In MT Pocket (`/register`, `/login`, or `/dashboard/settings`), enter `+919999900001` (or `9999900001`, which `formatToE164()` turns into `+919999900001`) and submit `123456`.

### Test Phone Numbers vs Real Phone Numbers

| Aspect | Firebase Test Phone Numbers | Real Phone Numbers |
|---|---|---|
| **SMS Delivery** | No real SMS sent; Firebase returns a synthetic session immediately | Real SMS dispatched via Firebase Identity Platform carriers |
| **Quota & Billing** | Free, does not consume daily SMS Spark/Blaze quota | Subject to Firebase Spark daily SMS limit (and Blaze billing beyond free tier; Indian SMS may require Blaze billing plan depending on Firebase quota) |
| **reCAPTCHA Behavior** | Still initializes `RecaptchaVerifier`, handles verification cleanly without flagging automated local tests | Sensitive to exact Authorized Domain, HTTP referrer rules, and reCAPTCHA Enterprise / v2 bot scoring (`INVALID_APP_CREDENTIAL` if misconfigured) |
| **Real Backend Verification** | **Works identically!** Produces a real signed Firebase ID token accepted by `FirebaseAdminService.verifyIdToken()` | Produces a real signed Firebase ID token accepted by `FirebaseAdminService.verifyIdToken()` |
| **Limitations** | Up to 10 test numbers per project; fixed static OTP (`123456`)—never use real personal phone numbers as test numbers because test bypass skips real SMS! | Requires valid carrier number, regional SMS permission enabled in Firebase **SMS region policy**, and strict domain matching |

---

## 5. Backend Endpoints Consuming Firebase ID Tokens

Every Phone OTP endpoint accepts `{ firebaseIdToken }` (`FirebasePhoneTokenDto` or `FirebasePhoneResetPasswordDto`), calls `firebaseAdmin.verifyIdToken(firebaseIdToken)`, and extracts `decoded.phone_number`:

| Flow | Endpoint | Purpose |
|---|---|---|
| **Registration Step 1** | `POST /api/auth/register/firebase-phone` | Verifies Firebase phone token, creates/updates uncompleted user with `phoneVerified: true`, checks duplicate account |
| **Registration Step 2** | `POST /api/auth/register/complete` | Sets password, `fullName`, `role`, legal consent hashes; verifies `phoneVerified === true` (prevents OTP bypass) |
| **Phone OTP Login** | `POST /api/auth/login/firebase-phone` | Verifies Firebase token -> finds user -> checks `accountStatus === 'active'` -> issues JWT + `mtp_refresh` cookie |
| **Forgot Password** | `POST /api/auth/forgot-password/firebase-phone-reset` | Verifies Firebase token -> hashes new password -> clears `refreshTokenHash` (revokes old sessions) |
| **Post-Login Verification** | `POST /api/auth/phone/verify-firebase` (`JwtAccessGuard`) | Verifies Firebase token -> checks no OTHER user holds that number -> marks `phone` + `phoneVerified: true` |

---

## 6. Common Firebase Errors & Fixes

| Error | Cause & Fix |
|---|---|
| `Firebase: Error (auth/captcha-check-failed)` or `Hostname match not found` | The browser's current hostname (`www.mtpocket.in`, `localhost`, `127.0.0.1`, or preview URL) is missing from **Authentication -> Settings -> Authorized domains**. Add the exact hostname (without `https://` or port). |
| `400 OPERATION_NOT_ALLOWED` on `accounts:sendVerificationCode` | Either **Phone** sign-in provider isn't enabled in Firebase Console, **SMS Region Policy** blocks the country code (e.g., `+91` disabled), or the API key lacks **Identity Toolkit API** access in Google Cloud Console. |
| `400 INVALID_APP_CREDENTIAL` on real phone numbers (while test numbers work) | reCAPTCHA token validation failed (mismatch between Firebase Authorized domains / reCAPTCHA Enterprise site key / Google Cloud API key HTTP referrers). Inspect Google Cloud Console -> Credentials -> `VITE_FIREBASE_API_KEY` referrers and ensure **Identity Toolkit API** is allowed. |
| `auth/invalid-phone-number` | Phone was not normalized to E.164 or has wrong digit count. `formatToE164()` auto-prefixes 10 digits with `+91`; international numbers must include `+` and country code. |
| `auth/too-many-requests` | Too many OTP requests from the same IP/phone in a short window. Wait before retrying or switch to Firebase Test Phone Numbers for dev testing. |
| `Firebase Admin SDK is not initialised` (HTTP 500 from backend) | `FIREBASE_SERVICE_ACCOUNT_JSON` (or `GOOGLE_APPLICATION_CREDENTIALS`) is missing or malformed in `backend/.env` / Render env vars. |
| Duplicate `verify-firebase` error | Another user already holds that phone number (`findByPhone` check or partial unique `phone_1` index collision). |
