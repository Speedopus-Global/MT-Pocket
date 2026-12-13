# Troubleshooting Guide

Real issues encountered in MT Pocket's codebase and deployment history, paired with verified causes and fixes.

---

## 1. Firebase & Phone OTP Issues

### `Firebase: Error (auth/captcha-check-failed)` or `Hostname match not found`
- **Cause:** The domain serving the React app (`www.mtpocket.in`, `localhost`, `127.0.0.1`, or a Vercel preview domain) is missing from Firebase Console **Authorized domains**.
- **Solution:** Firebase Console -> **Authentication -> Settings -> Authorized domains** -> Add the exact hostname (without `https://` or port). Remember backend domain (`api.mtpocket.in`) does not go here.

### `400 OPERATION_NOT_ALLOWED` or `400 INVALID_APP_CREDENTIAL` on Phone OTP
- **Cause:** Either the **Phone** provider isn't enabled, real phone SMS is restricted by **SMS region policy** / quota, reCAPTCHA validation failed, or your Google Cloud API key (`VITE_FIREBASE_API_KEY`) restricts HTTP referrers and misses `http://localhost:5173/*` / `http://127.0.0.1:5173/*` or **Identity Toolkit API**.
- **Solution:** Check Firebase Console Phone provider + SMS region policy (`+91`), inspect Google Cloud Console -> Credentials -> API key restrictions, and use **Phone numbers for testing** locally (see [FIREBASE_SETUP.md](./FIREBASE_SETUP.md)).

### `localhost` vs `127.0.0.1` Loopback Mismatches
- **Cause:** Opening `http://127.0.0.1:5173` while Firebase or `backend/.env` (`FRONTEND_URL`) only expects `localhost`—or typing a malformed IP like `127.00000.01`.
- **Solution:** Always use the exact standard format `127.0.0.1` (never `127.00000.01`), ensure `FRONTEND_URL` in `backend/.env` matches the exact origin in the browser address bar, and authorize `127.0.0.1` (or switch back to `http://localhost:5173`).

---

## 2. MongoDB & Database Issues

### `MongoServerError: E11000 duplicate key error ... index: email_1 dup key: { email: null }`
- **Cause:** Legacy Mongoose `sparse` unique index `email_1` treats explicit `null` values as duplicate entries when a second phone-only user registers without an email.
- **Solution:** Already mitigated in [user.schema.ts](../backend/src/users/schemas/user.schema.ts) (`partialFilterExpression: { email: { $type: 'string' } }`) and [user.service.ts](../backend/src/users/user.service.ts) (`onModuleInit()` drops legacy sparse indexes, `$unset`s `null` fields, and re-syncs partial unique indexes). Ensure backend restarts cleanly with index write permission on Atlas.

### `$near cannot be used with countDocuments` / Geo Search 500 Errors
- **Cause:** Switching geospatial queries in `LoanRequestsService.search()` from `$geoWithin` to `$near`.
- **Solution:** Keep `$geoWithin: { $centerSphere: [[lng, lat], radiusKm / 6378.1] }` (already implemented in `loan-requests.service.ts`) so `countDocuments()` and `$text` search remain compatible.

### `MongoServerSelectionError` / Timeout on Startup
- **Cause:** Developer IP address or Render outbound IP not allowlisted in MongoDB Atlas Network Access, or wrong `MONGODB_URI` credentials.
- **Solution:** Update Atlas **Network Access**, verify username/password URL-encoding in `MONGODB_URI`, and avoid special unencoded `@`/`:`/`/` inside the DB password.

---

## 3. Auth, JWT & CORS Issues

### `401 Unauthorized` on `POST /api/auth/refresh` on First Load
- **Expected for guests:** `AuthContext` calls `/auth/refresh` on initial page load to check for an existing `mtp_refresh` cookie. If logged out, `401` is normal.
- **Unexpected when logged in:** If `/auth/refresh` returns `401` immediately *after* logging in:
  1. Check `FRONTEND_URL` in `backend/.env` / Render matches the browser origin (`credentials: 'include'` silently drops cookies on origin mismatch).
  2. Check `NODE_ENV=production` is not set during local HTTP `http://localhost` development (`cookieOptions.secure: process.env.NODE_ENV === 'production'` blocks `http://` cookies!).

### CORS Errors Blocking API Calls
- **Cause:** `backend/src/main.ts` configures `origin: process.env.FRONTEND_URL || 'http://localhost:5173'`. A trailing slash (`https://www.mtpocket.in/`) or wrong subdomain breaks exact origin matching.
- **Solution:** Set `FRONTEND_URL` cleanly with **no trailing slash**.

---

## 4. Cloudinary & Resend Failures

### Avatar Upload `500 Failed to upload profile photo` in Production
- **Cause:** Missing/invalid `CLOUDINARY_*` env vars. In `production`, base64 DB fallback is intentionally blocked (`UserController.updateProfile()`).
- **Solution:** Verify `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in Render.

### Email OTPs Not Arriving Locally or in Production
- **Locally:** Verify `EMAIL_PROVIDER=stub` in `backend/.env` and read the 6-digit OTP printed directly in the `npm run start:dev` terminal.
- **In Production:** Check `EMAIL_PROVIDER=resend`, valid `RESEND_API_KEY`, and that `EMAIL_FROM` uses a domain **verified in Resend Dashboard** (unverified domains or `onboarding@resend.dev` cannot send to arbitrary user emails).

---

## 5. Build, Startup, Routing & Port Issues

### `404` Refresh Error on Deployed Frontend Routes (`/dashboard`, `/marketplace`)
- **Cause:** Missing SPA rewrite rule on static host.
- **Solution:** Keep [frontend/vercel.json](../frontend/vercel.json) rewrite `{ "source": "/(.*)", "destination": "/index.html" }`.

### Render `POST /api/auth/phone/verify-firebase` Connection Closed / 43s Delay
- **Cause:** Render container sleep / cold boot (`~43s` observed on free tier) or incomplete redeploy after adding new endpoints.
- **Solution:** Wait for Render deploy status **Live**, verify `GET https://api.mtpocket.in/api` wakes cleanly, and consider an always-on Render tier for production traffic.

### Edit Button Auto-Submitting in Account Settings (`Settings.jsx`)
- **Cause:** React reusing an unkeyed `<button>` DOM node when toggling `type="button"` (`Edit Details`) -> `type="submit"` (`Save Details`) mid-click.
- **Solution:** Keep distinct keys (`key="edit-details-btn"` vs `key="save-details-btn"`) on buttons inside `<form>` components.

### `jest` Hanging on Windows OneDrive Folder
- **Cause:** OneDrive cloud file placeholders inside `node_modules` can stall Jest's haste-map crawler.
- **Solution:** Use `npm run test:fast` (`node --test`) in `backend/` or pin repo folders locally (`Always keep on this device`).
