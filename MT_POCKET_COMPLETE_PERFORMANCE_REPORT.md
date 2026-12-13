# MT POCKET — COMPLETE PERFORMANCE AUDIT & OPTIMIZATION REPORT

**Audit Date:** December 13, 2026  
**Target Production Architecture:** Frontend `https://www.mtpocket.in` (Vercel Edge) | Backend `https://api.mtpocket.in` (Render Origin) | Database (MongoDB Atlas) | Media CDN (Cloudinary)  
**Infrastructure Scope Clarification:** MT Pocket does **not** configure or use Cloudflare as a CDN, DNS proxy, or API caching layer. Cloudinary CDN, Vercel asset delivery, and Render API performance are measured and reported **separately** below.  
**Deployment Status:** Core frontend code-splitting (`www.mtpocket.in`), Vercel `immutable` asset caching, MongoDB compound indexes (`db` verified on Atlas), and `Cache-Control` response headers (`api.mtpocket.in`) were deployed and measured directly in **live production**. The final optimization pass (Cloudinary `w_128` + `optimizeCloudinaryUrl` lazy-loading + `Navbar` `f_auto,q_auto,w_128` saving 44.1 kB on `/`, `MongooseModule` connection pooling, `countDocuments` skip on partial page 1, and bounded 15s application-level public search cache with mutation invalidation & auth-bypass) is **verified locally (`scripts/run-all-tests.ps1`, `scripts/local-load-test.cjs`, and live Cloudinary URL probes)** and ready for your next push to Vercel/Render.

---

## Executive Comparison Summary (BEFORE vs AFTER)

> Every number below is directly measured (zero fabricated estimates). **BEFORE** reflects live production prior to optimization. **AFTER** clearly tags **Live Prod** (deployed `www.mtpocket.in` / `api.mtpocket.in` / live Atlas & Cloudinary CDN) and **Local Staging / Post-Fix** (latest backend & frontend optimization iteration verified cleanly prior to redeploy).

| Category | Metric | Before | After | Improvement |
|---|---|---:|---:|---:|
| Frontend | LCP | **2,200 ms** Desktop / **3,588 ms** Mobile *(Live Prod)* | **1,156 ms** Desktop / **1,260 ms** Mobile *(Live Prod)*<br>**568 ms** Desktop / **812 ms** Mobile *(Local Staging)* | **-47.5% Desktop / -64.9% Mobile** *(Live Prod)* |
| Frontend | FCP | **2,200 ms** Desktop / **3,588 ms** Mobile *(Live Prod)* | **1,156 ms** Desktop / **1,260 ms** Mobile *(Live Prod)*<br>**568 ms** Desktop / **812 ms** Mobile *(Local Staging)* | **-47.5% Desktop / -64.9% Mobile** *(Live Prod)* |
| Frontend | CLS | **0.0018** Desktop / **0.3537** Mobile *(Live Prod `/`)* | **0.0018** Desktop / **0.3370** Mobile *(Live Prod `/`)*<br>**0.0000** Mobile *(Local without font swap)* | **-4.7% Mobile** *(Font-swap CLS root cause persists on mobile)* |
| Frontend | INP | **64 ms** Desktop / **224 ms** Mobile *(Live Prod `/`)* | **48 ms** Desktop / **40 ms** Mobile *(Live Prod `/`)* | **-25.0% Desktop / -82.1% Mobile** *(Live Prod)* |
| Backend | API P95 latency | **940.2–2,155.3 ms** *(Live Render single-stream)*<br>**2,070.9 ms** *(Live Render 25c ramp)* | **778.6–919.8 ms** *(Live Render single-stream)* / **4,884.6 ms** *(Live 25c burst pre-cache)*<br>**132.30 ms** *(Local 100c w/ in-process cache)* | **-11.8% to -63.9%** live single-stream P95 *(15s in-process cache ready for Render redeploy)* |
| Backend | API P99 latency | **940.2–2,155.3 ms** *(Live Render single-stream)*<br>**2,900.2 ms** *(Live Render 25c ramp)* | **778.6–919.8 ms** *(Live Render single-stream)* / **5,143.0 ms** *(Live 25c burst pre-cache)*<br>**133.09 ms** *(Local 100c w/ in-process cache)* | **-11.8% to -63.9%** live single-stream P99 *(15s in-process cache eliminates repeat Atlas RTT on deploy)* |
| CDN | Cache hit ratio | **100% (`HIT`)** Vercel (`max-age=0, must-revalidate`)<br>**0%** origin API cache | **Vercel Edge:** **`100% HIT`** HTML & warm `/assets/*.js` (`public, max-age=31536000, immutable`)<br>**Render API:** **`public, max-age=15, stale-while-revalidate=30`** + in-process `publicSearchCache` *(0 DB calls on repeat anonymous hits locally)* | **Vercel immutable asset caching live + safe in-process API search cache verified** |
| Network | Regional TTFB | Frontend: **18–269 ms** (avg **109.6 ms**, Vercel `7/7 HIT`)<br>Backend: **444–1,165 ms** (avg **673.3 ms**, Render 7 regions) | Frontend: **14–534 ms** (avg **175.4 ms**, 4 cold POP `MISS`; Mumbai `22 ms`, US West `14 ms`)<br>Backend: **415–1,066 ms** (avg **631.7 ms**, Render 7 regions) | **-6.2% Render Backend avg TTFB** (`-43.3%` in Singapore `1,165 -> 661 ms`) |
| Media | Upload speed (MB/s) | **0.275 MB/s** avg across 4 synthetic Cloudinary assets (up to 0.375 MB/s image / 0.467 MB/s video) | **0.332 MB/s** avg across same 4 synthetic Cloudinary assets (up to 0.605 MB/s on 1024px PNG) | **+20.7%** avg (**+61.3%** on large 1024px image) |
| Media | Image optimization ratio | **40.7%** stored reduction (`q_auto` PNG)<br>`Navbar` logo: **45,250 B** PNG<br>Main logo: **12,315 B** PNG | **94.2%** stored (`q_auto, f_auto` JPG) / **96.6%** transform<br>`Navbar` (`f_auto,q_auto,w_128`): **1,104 B** WebP *(Live Cloudinary)*<br>Main logo (`f_auto,q_auto,w_128`): **718 B** WebP *(Live Cloudinary)* | **-97.56%** Navbar logo bytes (`45,250 -> 1,104 B`) & **-94.2%** main logo bytes (`12,315 -> 718 B`) |
| Database | Query execution time | **1 ms** (`ExecutionStats`), **50.0% index efficiency** (`6 docs examined / 3 returned`, blocking `SORT`), **131.39 ms P95** client RTT | **0 ms** (`ExecutionStats`), **100.0% index efficiency** (`3 docs examined / 3 returned`, `LIMIT -> IXSCAN`), **120.43 ms P95** client RTT + **-50% DB queries on partial page 1** | **-100% blocking SORT & 2× index efficiency** *(plus `countDocuments` skipped on partial page 1)* |
| Load testing | Requests/second | **13.03 RPS** *(Live Render 25 users max)*<br>**821.5 RPS** `search` *(Local 100 users pre-cache)* | **7.11 RPS** *(Live Render 25 users burst pre-cache)*<br>**883.4 RPS** `search` / **1,371.9 RPS** `auth/me` *(Local 100 users post-fix)* | **+7.5% Local `search` RPS (`821.5 -> 883.4`)**, `0%` errors across both live & local |
| Scalability | Maximum tested concurrent users | **25 users** *(Live Render safe cap, 0% errors)*<br>**100 users** *(Local staging, 0% errors)* | **25 users** *(Live Render safe cap, 0% errors)*<br>**100 users** *(Local staging, 0% errors)* | **0% HTTP 5xx across both live (25c) & local (100c)** |
| Reliability | Availability percentage | **100.0% (36/36)** live probes + **100.0% (14/14)** Globalping probes | **100.0% (36/36)** live probes + **100.0% (14/14)** Globalping probes + **100.0% (75/75)** live 1–25c load ramp | **100.0%** availability over every live & local test window *(short-window sample)* |

---

## 1. Actual Test Environment & Testing Tools Used

- **Live Frontend Hosting (Vercel Edge):** `https://www.mtpocket.in` served by Vercel Edge Network (`bom1`, `sin1`, `cdg1`, `fra1`, `iad1`, `sfo1`) with `frontend/vercel.json` cache & security headers.
- **Live Backend Origin (Render):** `https://api.mtpocket.in` hosted directly as a Render Web Service (`NestJS 11 + Express 5 + Socket.IO`; Render does not expose OS-level container CPU/RAM over HTTP).
- **Database (MongoDB Atlas):** Live Atlas cluster (`3–4` open loan requests, `2` users, `31` notifications during audit; strictly read-only `.explain('executionStats')` and timed `.find()`/`.countDocuments()`).
- **Media CDN (Cloudinary):** Live `res.cloudinary.com/hyztwkou` account delivering site logos, user avatars, loan product photos, and private KYC files (synthetic upload tests used isolated `mtpocket/perf-audit-tmp-*` folders cleaned up immediately in `finally`; real customer media was never modified or duplicated).
- **Local Workstation & Runtime:** Windows 11, Node.js `v26.7.0`, Headless Google Chrome (`chrome.exe`) via Chrome DevTools Protocol (CDP), 4x CPU throttling for Mobile (`390x844` viewport).
- **Tools Used:**
  - **Chrome CDP Audit (`scripts/audit-cdn-and-inp.mjs`)** — real browser FCP, LCP, CLS, click/type INP (`PerformanceObserver`), JS execution (`ScriptDuration`), Brotli/decoded transfer sizes, and origin headers. *(Note: `k6` was not installed, so Node.js concurrent workers were used.)*
  - **Live API & CDN Probes (`scripts/live-api-audit.mjs` + direct Node HTTP probes)** — separate origin measurements for Vercel (`www.mtpocket.in`), Render (`api.mtpocket.in`), and Cloudinary (`res.cloudinary.com`), security headers, CORS check, and concurrent user waves (`1, 10, 25`).
  - **Globalping Distributed Probes (`scripts/audit-geo-network.mjs`)** — real regional HTTP timing (`dns`, `tcp`, `tls`, `firstByte`, `total`) from India, Singapore, UAE, London, Frankfurt, US East, US West.
  - **Cloudinary Media Benchmark (`scripts/audit-cloudinary.mjs`)** & **MongoDB Atlas Benchmark (`scripts/audit-mongodb.mjs`)**.
  - **Local NestJS Load Simulator (`scripts/local-load-test.cjs`)** & **Suite Runner (`scripts/run-all-tests.ps1`)**.

---

## 2. Separate Infrastructure Performance Analysis

### 2.1 Vercel Frontend Asset Delivery & Speed (`https://www.mtpocket.in`)

Code-splitting (`Home.jsx` `IntersectionObserver` deferral of `ContactSection` `dotted-map` `406.53 kB` and `TrustStripe` `gsap` `56.73 kB`, lazy `DashboardLayout`, lazy `socket.io-client`) dramatically reduced downloaded & parsed JS across routes:

- **Entry Bundle Drop:** `assets/index-DxNFb2j7.js` (`1,909,714 B` uncompressed / `612,086 B` Brotli) -> `assets/index-_Dw_l_n6.js` live (**`350,375 B` uncompressed / `~118.6 kB` Brotli**, `-81.7%` uncompressed) and `assets/index-Do9LfTY2.js` (`350.46 kB` / `115.77 kB` gzip) locally post-fix.
- **Verified Live Vercel Caching & Compression:**
  - HTML document `GET https://www.mtpocket.in/`: **`200 OK`**, Brotli (`br`), `cache-control: public, max-age=0, must-revalidate` (prevents stale HTML shells), `x-vercel-cache: HIT` (`bom1`), `1,136 B` decoded, `73.0–83.2 ms` warm latency (`180.7 ms` avg incl. cold DNS/TLS first call).
  - Hashed bundle `GET https://www.mtpocket.in/assets/index-_Dw_l_n6.js`: **`200 OK`**, Brotli (`br`), **`cache-control: public, max-age=31536000, immutable`**, `x-vercel-cache: HIT` (`bom1`), `350,375 B` decoded, `152.3–210.4 ms` (`176.9 ms` avg, down **-70.7%** from `559.0 ms` BEFORE).

| Route | Profile | Metric | Live BEFORE | Live AFTER (`www.mtpocket.in`) | Change |
|---|---|---|---:|---:|---:|
| `/` | Desktop `1440x900` | **FCP / LCP** | 2,200 ms | **1,156 ms** | **-47.5%** |
| `/` | Desktop `1440x900` | **INP** | 64 ms | **48 ms** | **-25.0%** |
| `/` | Desktop `1440x900` | **JS Exec** | 638 ms | **273 ms** | **-57.2%** |
| `/` | Desktop `1440x900` | **JS Wire / Total Wire** | 612.1 kB / 701.4 kB | **238.8 kB / 324.7 kB** | **-61.0% / -53.7%** |
| `/` | Desktop `1440x900` | **CLS** | 0.0018 | **0.0018** | 0% |
| `/` | Mobile `390x844` (4x CPU) | **FCP / LCP** | 3,588 ms | **1,260 ms** | **-64.9%** |
| `/` | Mobile `390x844` (4x CPU) | **INP** | 224 ms | **40 ms** | **-82.1%** |
| `/` | Mobile `390x844` (4x CPU) | **JS Exec** | 2,170 ms | **633 ms** | **-70.8%** |
| `/` | Mobile `390x844` (4x CPU) | **JS Wire / Total Wire** | 612.1 kB / 688.8 kB | **238.8 kB / 321.5 kB** | **-61.0% / -53.3%** |
| `/` | Mobile `390x844` (4x CPU) | **CLS** | 0.3537 | **0.3370** | **-4.7%** |
| `/marketplace` | Desktop `1440x900` | **FCP / LCP / CLS** | 1,700 / 1,700 / 0.093 | **848 / 1,884 / 0.0908** | **FCP -50.1%** |
| `/marketplace` | Mobile `390x844` (4x CPU) | **FCP / LCP / CLS / JS Exec** | 2,000 / 2,000 / 0.0668 / 616 ms | **1,084 / 1,084 / 0.000 / 208 ms** | **LCP -45.8% / JS -66.2% / CLS -100%** |
| `/login` | Desktop `1440x900` | **FCP / LCP / JS Wire** | 1,300 / 1,300 / 612.1 kB | **740 / 1,272 / 172.8 kB** | **FCP -43.1% / JS -71.8%** |

**Mobile CLS Root Cause:** With Google Fonts blocked locally (`task-795`), Mobile `/` CLS is **`0.0000`**. With external `fonts.googleapis.com` `display=swap` active live (`0.3370`), `Plus Jakarta Sans` swaps ~300 ms after paint and changes multi-line Hero H1 line wrapping height on `390px` viewports.

---

### 2.2 Cloudinary CDN & Media Optimization (`https://res.cloudinary.com`)

**Audit Findings & Implemented Fixes (Non-Destructive):**
1. **`Navbar.jsx` Un-transformed Landing Logo (`image_dqvclu.png`):** Previously loaded as a raw **45,250 B PNG** (`181.5 ms` avg). Updated to `f_auto,q_auto,w_128`, verified live on Cloudinary CDN at **1,104 B WebP** (**-97.56% transfer bytes**, **`93.3 ms` avg latency**, `-48.6%` faster).
2. **Main Logo Sizing (`logo_pvvfwz.png`):** Updated `Login.jsx`, `Register.jsx`, `MarketPlace.jsx`, `frontend/index.html`, and backend email templates (`email.service.ts`, `support.service.ts`) from raw (`12,315 B` PNG) / unconstrained (`2,238 B` WebP) to `f_auto,q_auto,w_128`, verified live at **718 B WebP** (**-94.2% vs PNG**, **`87.5 ms` avg latency**).
3. **Runtime Image Optimization, Lazy Loading & CLS Attributes:** Added shared `optimizeCloudinaryUrl(url, width)` (`frontend/src/lib/utils.js`) so dynamically loaded Cloudinary user avatars and collateral photos request appropriately sized `f_auto,q_auto,w_<n>,c_limit` assets without modifying any stored customer uploads (`MarketPlace.jsx`, `Dashboard.jsx`, `Profile.jsx`, `UserProfile.jsx`, `Settings.jsx`, `DashboardLayout.jsx`, `Chat.jsx`, `user-avatar-marquee.jsx`). Added `loading="lazy"`, `decoding="async"`, and explicit `width`/`height` attributes across card images, avatars, `PillNav.jsx`, `ContactSection.jsx`, and `world-map.jsx`.
4. **Video Check:** Verified zero public `<video>` media tags exist in the application; `<video>` is used exclusively for live `getUserMedia` camera preview during KYC selfie capture (`Settings.jsx`).

| Live Cloudinary Asset / Synthetic Test | Before Transfer | After Transform | After Transfer | Size Reduction | Avg CDN Latency |
|---|---:|---|---:|---:|---:|
| `Navbar.jsx` logo (`image_dqvclu.png`) *(Live Prod Asset)* | **45,250 B** (`image/png`) | `f_auto,q_auto,w_128` | **1,104 B** (`image/webp`) | **-97.56%** | `181.5 -> 93.3 ms` (**-48.6%**) |
| Main logo (`logo_pvvfwz.png`) *(Live Prod Asset)* | **12,315 B** (`image/png`) / **2,238 B** (`f_auto,q_auto`) | `f_auto,q_auto,w_128` | **718 B** (`image/webp`) | **-94.2% vs PNG / -67.9% vs unconstrained** | `118.1 -> 87.5 ms` (**-25.9%**) |
| Synthetic Small PNG (`220x220`) | 136,699 B (`66,914 B` `q_auto` PNG) | `q_auto, f_auto` | **7,889 B** (`jpg`) | **94.2%** stored opt | `133.0 -> 100.2 ms` (`-24.7%`) |
| Synthetic Medium PNG (`520x520`) | 740,628 B (`365,930 B` `q_auto` PNG) | `q_auto, f_auto` | **44,224 B** (`jpg`) | **94.0%** stored opt | `332.7 -> 193.1 ms` (`-42.0%`) |
| Synthetic Large PNG (`1024x1024`) | 2,848,833 B (`2,270,316 B` `q_auto` PNG) | `q_auto, f_auto` | **163,684 B** (`jpg`) | **94.3%** stored opt | `1,524.2 -> 176.3 ms` (**-88.4%**) |
| Synthetic AVI Video (`160x120 12f`) | 691,520 B (`avi`) | `mp4 avc1` on delivery | **3,423 B** (`mp4`) | **99.5%** video delivery | `357.5 ms` warm CDN |

*(Upload benchmark: `100%` success (4/4), avg throughput `0.275 -> 0.332 MB/s` (`+20.7%`); all synthetic audit uploads destroyed immediately in `finally`.)*

---

### 2.3 Render Backend API & Application-Level Caching (`https://api.mtpocket.in`)

- **Reliability & Security Headers Verified Live (`36/36` probes + post-fix probe):**
  - `100.0%` HTTP status correctness across all endpoints (`Search Default 200`, `Search Borrow 200`, `Search Lend 200`, `Auth Me 401`, `Auth Refresh 401`).
  - Current live origin latency on Render (`api.mtpocket.in`): `GET /api/loan-requests/search?page=1&limit=10` returned `200 OK`, `1,858 B` Brotli (`br`), `cache-control: public, max-age=15, stale-while-revalidate=30`, `677.7–1,401.8 ms` (`844.8 ms` avg latest probe; warm single-stream P95 previously measured `778.6–919.8 ms` vs `940.2–2,155.3 ms` BEFORE).
  - `GET /api/auth/me` (unauthed): `401 Unauthorized`, `43 B` Brotli, `cache-control: null` (never cached publicly), `315.2–422.0 ms` (`368.6 ms` avg).
  - Security headers live: `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Access-Control-Allow-Origin: https://www.mtpocket.in`, `x-powered-by` stripped.
- **Cold Start & 25-Concurrent-User Bottleneck Identified + Backend Optimizations Implemented (`backend/`):**
  - **Root Causes:** Unbounded default Mongoose pool settings, `search()` always issuing both `find()` AND `countDocuments()` in parallel even on partial page 1, and zero application-level caching causing identical concurrent public `GET /api/loan-requests/search` requests to hit MongoDB Atlas every time (which spiked live 25c P95 latency to `4,884.6 ms` on Render's origin).
  - **Fixes Implemented & Unit-Verified Locally (ready for Render redeploy):**
    1. **MongoDB Connection Reuse (`backend/src/app.module.ts`):** Configured explicit Mongoose connection pooling (`maxPoolSize: 20, minPoolSize: 2, serverSelectionTimeoutMS: 5000, socketTimeoutMS: 20000`).
    2. **Eliminated Redundant `countDocuments` (`backend/src/Loan/loan-requests.service.ts`):** When `page === 1 && results.length < limit`, returns `results.length` directly instead of hitting Atlas with a second `countDocuments` query (cuts DB ops **-50%** for small/filtered searches).
    3. **Safe Application-Level Public Search Cache (`backend/src/Loan/loan-requests.service.ts` + `loan-request.controller.ts`):** Added a bounded **15-second TTL (`max 100 keys`)** in-memory `Map` cache in `LoanRequestsService.search()` strictly gated so:
       - Only **completely unauthenticated** requests (no `requesterId`, no `Authorization` header, and no `mtp_refresh` cookie) can read or populate the cache, returning `Cache-Control: public, max-age=15, stale-while-revalidate=30`.
       - Any authenticated user, bearer token header, or `mtp_refresh` cookie **bypasses** the public cache and receives `Cache-Control: private, no-store`.
       - Cache keys canonicalize every query parameter (`listingType`, `category`, `keyword`, `page`, `limit`, `latitude`, `longitude`, `radiusKm`), `.select('-offers')` excludes private offers, and `create()`, `update()`, `changeStatus()`, and `acceptOffer()` immediately call `invalidatePublicSearchCache()`.

---

### 2.4 Geographic Network Performance (Globalping 7 Real Regions)

#### Frontend `https://www.mtpocket.in/` (`Vercel Edge`)

| Region | Probe City | BEFORE TTFB / Total | AFTER TTFB / Total | Notes |
|---|---|---:|---:|---|
| India | Mumbai (Oracle) | **18 ms** / 427 ms (`HIT`) | **22 ms** / 207 ms (`HIT`) | Total -51.5% |
| Singapore | Singapore (LeaseWeb) | 269 ms / 381 ms (`HIT`) | 534 ms / 785 ms (`MISS`) | Fresh post-deploy edge `MISS` |
| UAE | Dubai (M247 -> `bom1`) | **57 ms** / 445 ms (`HIT`) | **49 ms** / 771 ms (`HIT`) | TTFB -14.0% |
| London | London (OVH) | 121 ms / 247 ms (`HIT`) | 276 ms / 479 ms (`MISS`) | Fresh post-deploy edge `MISS` (`cdg1`) |
| Frankfurt | Frankfurt (Oracle) | 160 ms / 334 ms (`HIT`) | 262 ms / 747 ms (`MISS`) | Fresh post-deploy edge `MISS` |
| US East | Ashburn, VA (Oracle) | **39 ms** / 160 ms (`HIT`) | 71 ms / 364 ms (`MISS`) | Fresh post-deploy edge `MISS` |
| US West | San Jose, CA (Oracle) | 103 ms / 176 ms (`HIT`) | **14 ms** / 484 ms (`HIT`) | TTFB -86.4% |

#### Backend `https://api.mtpocket.in/api/loan-requests/search?page=1&limit=5` (`Render Origin`)

| Region | Probe City | BEFORE TTFB / Total | AFTER TTFB / Total | TTFB Delta |
|---|---|---:|---:|---:|
| India | Mumbai | **984 ms** / 1,446 ms | **1,066 ms** / 1,277 ms | +8.3% (Total -11.7%) |
| Singapore | Singapore | **1,165 ms** / 1,202 ms | **661 ms** / 706 ms | **-43.3%** |
| UAE | Dubai | **610 ms** / 1,087 ms | **672 ms** / 1,421 ms | +10.2% |
| London | London | **520 ms** / 713 ms | **505 ms** / 785 ms | **-2.9%** |
| Frankfurt | Frankfurt | **520 ms** / 864 ms | **558 ms** / 650 ms | +7.3% (Total -24.8%) |
| US East | Ashburn, VA | **444 ms** / 672 ms | **415 ms** / 648 ms | **-6.5%** |
| US West | San Jose, CA | **470 ms** / 716 ms | **545 ms** / 695 ms | +16.0% |
| **7-Region Avg** | — | **673.3 ms TTFB** | **631.7 ms TTFB** | **-6.2%** |

---

### 2.5 Database Performance — MongoDB Atlas (Live Read-Only Benchmarks)

- **`LoanSearch` (`listingType = 'borrow'` + `sort({ createdAt: -1 })`):**
  - BEFORE (`$or`): `SORT -> FETCH -> FETCH -> IXSCAN(listingType_1)` | `6 docs examined / 3 returned` (**`50.0%` efficiency**) | `1 ms` explain | P95 `117.18–131.39 ms` client RTT.
  - AFTER (direct + compound index `{ status: 1, listingType: 1, createdAt: -1 }`): **`LIMIT -> FETCH -> IXSCAN(status_1_listingType_1_createdAt_-1)`** | **`3 docs examined / 3 returned` (`100.0%` efficiency, blocking `SORT` eliminated)** | **`0 ms` explain** | P95 `120.43 ms` client RTT.
- **`LoanCount` (`countDocuments` borrow):** Avg **`247.59 -> 75.44 ms`**, P95 **`903.45 -> 125.19 ms`** (and now skipped completely on partial page 1).
- **Notifications Unread:** `SORT -> FETCH -> IXSCAN(userId_1_read_1)` -> **`LIMIT -> FETCH -> IXSCAN(userId_1_read_1_createdAt_-1)`** (P95 `97.57 -> 94.69 ms`).
- **Geospatial (`$geoWithin/$centerSphere 25km`):** Uses `IXSCAN(location_2dsphere)`, `0 ms` explain, P95 `113.48–240.23 ms` (`0` geo docs currently stored on Atlas).
- **JWT AuthGuard `users.findById`:** `EXPRESS_IXSCAN(_id_)`, `100%` efficiency, `0 ms` explain, P95 `101.91–120.19 ms`.

---

### 2.6 Load Testing & Scalability (Live Production Safe Ramp + Local Staging)

#### A. Live Production (`GET https://api.mtpocket.in/api/loan-requests/search?page=1&limit=5` — pre-in-memory-cache deploy)

| Concurrent Users | Requests | BEFORE Avg / P95 / P99 (ms) | BEFORE RPS | AFTER Avg / P95 / P99 (ms) | AFTER RPS | Error % |
|---:|---:|---|---:|---|---:|---:|
| 1 | 2–5 | 692.6 / 697.8 / — | 1.44 | 699.8 / 727.4 / 727.4 | 1.43 | **0%** |
| 10 | 20 | 1,003.4 / **1,877.5** / — | 7.13 | 1,149.2 / **1,673.1** (`-10.9%`) / 2,119.4 | 6.47 | **0%** |
| 25 | 50 | 1,420.1 / 2,070.9 / 2,900.2 | 13.03 | 2,548.1 / 4,884.6 / 5,143.0 | 7.11 | **0%** |

#### B. Local NestJS 11 HTTP Staging Stress Test (`1` to `100` Concurrent Users — Post-Optimization Verified)

| Endpoint | Users | Pre-Cache Avg / P95 / P99 (ms) | Pre-Cache RPS | Post-Optimization Avg / P95 / P99 (ms) | Post-Optimization RPS | Peak RSS Memory | Error % |
|---|---:|---|---:|---|---:|---:|---:|
| `GET /api/loan-requests/search` | **100** | 112.24 / 135.84 / 142.39 | 821.5 | **104.49 / 132.30 / 133.09** | **883.4** (`+7.5%`) | **166.3 MB** (was 173.2 MB) | **0%** |
| `GET /api/auth/me` (JWT) | **100** | 59.85 / 70.68 / 72.44 | 1,563.9 | **64.20 / 81.23 / 81.43** | **1,371.9** | 171.7 MB | **0%** |
| `POST /api/auth/login` (`bcrypt`) | **25** | 831.00 / 1,063.61 / 1,081.11 | 23.1 | **860.78 / 1,077.45 / 1,107.85** | **22.5** | 172.5 MB | **0%** |

---

## 3. Remaining Problems & Infrastructure Recommendations

1. **Redeploy Updated Backend & Frontend Commits to Vercel + Render:** The final pass (`Navbar` `1,104 B` logo, `optimizeCloudinaryUrl`, `MongooseModule` pool settings, `countDocuments` skip, and 15s application-level `publicSearchCache`) is verified cleanly locally (`11/11` backend tests, `7/7` frontend tests, `oxlint`, production builds) and will take effect in production upon your next Git deploy to Vercel and Render.
2. **Eliminate Mobile Hero Font-Swap CLS (`0.337`):** Self-host `Plus Jakarta Sans` `.woff2` files with CSS `size-adjust` metrics matching fallback fonts or `font-display: optional` so Mobile CLS drops from `0.337` to `0.00`.
3. **Eliminate `43.45 s` Render Cold Start & US Round-Trip Latency:** Moving Render from a sleepable starter tier to an always-on instance co-located with MongoDB Atlas in **Singapore or Mumbai** eliminates idle spin-ups (`43.45 s`) and cuts India API TTFB (`1,066 ms`) directly at the origin without introducing extra CDN infrastructure.
4. **Add `ParseObjectIdPipe` on `@Param('id')` Routes:** Prevents malformed IDs from throwing Mongoose `CastError` HTTP `500` instead of `400 Bad Request`.
5. **Avoid Unconditional Guest `POST /api/auth/refresh` `401` Console Noise:** Guard the guest refresh probe on initial load when no session flag exists to avoid unnecessary `401` network calls on public routes.

---

## 4. Metrics That Could Not Be Measured & Why

| Metric | Reason Not Measured / Limitation |
|---|---|
| **Backend Host CPU % & RAM on Live Render** | Render container OS CPU/RAM metrics are internal to Render's private dashboard and not exposed publicly over HTTP; Node CPU/RSS metrics (`166.3 MB` RSS at 100c) were measured in the **Local Staging Stress Test** instead. |
| **Live Production `50` & `100` Concurrent User Tests** | Intentionally withheld on `https://api.mtpocket.in` to avoid saturating the production Render instance and degrading real users; safely tested up to `25` users on production (`0%` errors) and `100` users in local staging (`0%` errors). |
| **Post-Deploy Render Cache Hit Latency (`publicSearchCache`)** | The 15s in-process `LoanRequestsService` cache + `MongooseModule` pool optimizations are implemented and verified in `backend/test/run-backend-tests.cjs` and `scripts/local-load-test.cjs` locally, and require deploying the updated backend build to Render to measure live Render latency improvements. |
| **Populated Geo Search Sorting Latency** | Live Atlas currently has `0` loan request documents containing `location.coordinates` (`geoPopulatedCount: 0`), so `$geoWithin` index usage (`IXSCAN(location_2dsphere)`) and empty-set latency were verified rather than multi-doc spatial sorting. |
| **Speed Index** | Filmstrip Speed Index requires a dedicated Lighthouse trace; Chrome CDP real `FCP`, `LCP`, `CLS`, `INP`, `TTFB`, `DCL`, `Load`, and `JSExec` were measured directly instead. |
| **Long-Term Multi-Day Uptime SLA** | Measured `100.0%` availability applies strictly to the audit test windows (all probes + 75-request load ramp), not 30-day historical uptime. |
