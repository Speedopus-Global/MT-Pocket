# Deployment Guide (Vercel, Render, Cloudflare & MongoDB Atlas)

In production, MT Pocket runs across four external infrastructure platforms:
- **Frontend SPA:** Vercel (`https://www.mtpocket.in`)
- **Backend API & Socket.IO Server:** Render (`https://api.mtpocket.in`)
- **DNS, Proxy, TLS & Edge Caching:** Cloudflare
- **Database:** MongoDB Atlas

---

## 1. Vercel — Frontend Deployment (`frontend/`)

1. Import the repository in [Vercel Dashboard](https://vercel.com/) and set **Root Directory** to `frontend`.
2. **Build & Output Settings:**
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. **Environment Variables (Project Settings -> Environment Variables):**
   - `VITE_API_URL=https://api.mtpocket.in/api` *(note: Vite bakes `VITE_*` variables into JS at build time, so changing env vars requires triggering a Redeploy)*
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_APP_ID`
4. **Routing & Asset Cache Headers ([frontend/vercel.json](../frontend/vercel.json)):**
   - Rewrites all routes (`/(.*)`) to `/index.html` so React Router deep links (`/marketplace`, `/dashboard/settings`) never return `404`.
   - Sets `Cache-Control: public, max-age=31536000, immutable` on `/assets/(.*)` content-hashed bundles plus `X-Content-Type-Options: nosniff` and `Referrer-Policy`.
5. **Production Domains & Previews:**
   - Attach `www.mtpocket.in` (and redirect apex `mtpocket.in` -> `www.mtpocket.in` if desired).
   - Add every production domain (and any preview alias used for Phone OTP tests) in **Firebase Authentication -> Authorized domains** and Google Cloud API key HTTP referrers.

---

## 2. Render — Backend Deployment (`backend/`)

1. Create a **Web Service** in [Render Dashboard](https://dashboard.render.com/) connected to your repository.
2. **Service Configuration:**
   - **Root Directory:** `backend`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm run start:prod` (`node dist/main`)
3. **Environment Variables:** Set every required backend key from [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md):
   - `NODE_ENV=production`
   - `PORT=3000` (Render may assign/inject `PORT` automatically; `main.ts` reads `process.env.PORT || 3000`)
   - `FRONTEND_URL=https://www.mtpocket.in` *(must exactly match the browser origin for CORS and `credentials: true` refresh cookies!)*
   - `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
   - `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`, `SUPPORT_EMAIL`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `FIREBASE_SERVICE_ACCOUNT_JSON` (paste the **single-line minified service-account JSON** directly into Render's env var rather than relying on uploading a local file)
4. **Health Checks, Logs & Cold Starts:**
   - **Health Check Path:** `/api` (`GET /api` returns `200 OK` `"Hello World!"`).
   - **Cold Starts:** On Render Free/sleepable instances, idle periods spin down the container—the first request after sleep measured **~43.45 seconds** before warming to normal latency. Upgrading to an always-on Render tier (ideally hosted in Singapore/Mumbai near Indian users) eliminates cold-start timeouts.
   - **Logs:** Inspect startup errors (e.g., `FirebaseAdminService`, `UsersService` index sync, Mongo errors) directly in Render -> **Logs**.

---

## 3. Cloudflare — DNS, TLS & Edge Caching

1. **DNS Records:**
   - Point `api.mtpocket.in` (`CNAME` or `A`/`AAAA`) to your Render custom domain target with **Proxy enabled (orange cloud)** if using Cloudflare edge TLS/DDoS protection.
   - Ensure Resend verification `TXT`/`MX` records stay **DNS Only (grey cloud)** so email authentication passes cleanly.
   - For `www.mtpocket.in` on Vercel, follow Vercel's recommended `CNAME` (`cname.vercel-dns.com`) configuration (typically **DNS Only** if Vercel manages Let's Encrypt certs, or Cloudflare Full (Strict) TLS—`Needs confirmation` in your active Cloudflare zone config).
2. **SSL/TLS Mode:** Set Cloudflare SSL/TLS to **Full (strict)** so traffic between Cloudflare and Render/Vercel origins stays encrypted and redirect loops don't occur.
3. **Safe API Caching Behavior:**
   - By default, Cloudflare treats JSON API endpoints (`api.mtpocket.in/api/*`) as **`cf-cache-status: DYNAMIC` (0% cached)** unless configured otherwise.
   - `LoanRequestsController.search()` now emits:
     - `Cache-Control: public, max-age=15, stale-while-revalidate=30` **only when unauthenticated (`!requesterId`)**
     - `Cache-Control: private, no-store` **when authenticated** (because authenticated search filters out caller-specific blocked users)
   - **Safe Cloudflare Cache Rule (if enabling API caching):** Cache `GET /api/loan-requests/search*` *only when* both `Authorization` header and `mtp_refresh` cookie are absent, respecting Origin `Cache-Control`. **NEVER cache `/api/auth/*`, `/api/users/*`, `/api/chat/*`, `/api/verification/*`, `/api/admin/*`, or any authenticated requests!**

---

## 4. MongoDB Atlas — Production Security

1. **Network Access:** Render egress IPs can change on free/standard plans; allow Render's static outbound IP range (if on a paid Render tier with static outbound IPs) or use `0.0.0.0/0` paired with a high-entropy database user password and TLS-enforced `mongodb+srv://`.
2. **Database User:** Least-privilege DB user (`readWrite` on application DB only).
3. **Bootstrap Roles:** Elevating an account to `reviewer` or `super_admin` intentionally has no API endpoint—update `systemRole` directly on the target document in MongoDB Atlas. Because `JwtAccessStrategy` re-fetches `systemRole` on every request, the permission takes effect immediately.

---

## 5. Safe Deployment & Verification Checklist

1. **Deploy Backward-Compatible Backend First** (e.g., additive DTO/schema changes, index creations) so old frontend bundles don't break during rollout.
2. Check Render logs confirm `"Nest application successfully started"` and `GET https://api.mtpocket.in/api` returns `200`.
3. **Deploy Frontend to Vercel** (wait for build completion and verify updated `VITE_*` vars are present).
4. **Post-Deploy Smoke Checks:**
   - Open `https://www.mtpocket.in` (check Console for JS errors) and `/marketplace` (listings render).
   - Check `/login` and `/register` (test Firebase Phone OTP on `www.mtpocket.in` using a test number or live check).
   - Confirm `POST /api/auth/refresh` / `/api/auth/login/password` sets `mtp_refresh` cookie (`Secure`, `HttpOnly`, `SameSite=Lax`) without CORS errors.
